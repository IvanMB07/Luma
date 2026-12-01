import { env, SELF } from "cloudflare:test";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { buildPushPayload } from "@block65/webcrypto-web-push";

import { sendTestNotification } from "../src/modules/notifications/notifications.service";

const vapid = {
  VAPID_PUBLIC_KEY: "test-public-key",
  VAPID_PRIVATE_KEY: "test-private-key",
  VAPID_SUBJECT: "mailto:test@example.com",
};

async function registerAccount(): Promise<string> {
  const response = await SELF.fetch("https://example.com/api/auth/register", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      username: `test_push_${crypto.randomUUID().slice(0, 8)}`,
      password: "a sufficiently long test password",
    }),
  });
  expect(response.status).toBe(200);
  const body = await response.json() as { user: { id: string } };
  return body.user.id;
}

async function addSubscription(userId: string, suffix = "one"): Promise<string> {
  const endpoint = `https://fcm.googleapis.com/fcm/send/${userId}-${suffix}`;
  const now = new Date().toISOString();
  await env.luma_db.prepare(
    "INSERT INTO push_subscriptions (id, user_id, endpoint, p256dh, auth, expiration_time, created_at, updated_at) VALUES (?, ?, ?, ?, ?, NULL, ?, ?)",
  ).bind(crypto.randomUUID(), userId, endpoint, "test-p256dh", "test-auth", now, now).run();
  return endpoint;
}

async function subscriptionCount(userId: string): Promise<number> {
  const result = await env.luma_db.prepare(
    "SELECT COUNT(*) AS total FROM push_subscriptions WHERE user_id = ?",
  ).bind(userId).first<{ total: number }>();
  return result?.total ?? 0;
}

const buildPushPayloadMock = vi.fn() as unknown as typeof buildPushPayload;

describe("Test push notification delivery", () => {
  beforeEach(async () => {
    await env.luma_db.prepare("DELETE FROM users").run();
    buildPushPayloadMock.mockReset().mockResolvedValue({
      method: "POST",
      headers: new Headers(),
      body: "test-payload",
    });
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it("reports missing VAPID configuration without attempting delivery", async () => {
    const userId = await registerAccount();

    const result = await sendTestNotification(env.luma_db, {
      VAPID_PUBLIC_KEY: vapid.VAPID_PUBLIC_KEY,
    }, userId, { buildPushPayload: buildPushPayloadMock });

    expect(result).toMatchObject({ status: 503, error: expect.any(String) });
    expect(buildPushPayloadMock).not.toHaveBeenCalled();
  });

  it("reports when the account has no subscribed devices", async () => {
    const userId = await registerAccount();

    const result = await sendTestNotification(env.luma_db, vapid, userId, {
      buildPushPayload: buildPushPayloadMock,
    });

    expect(result).toMatchObject({ status: 409, error: expect.any(String) });
    expect(buildPushPayloadMock).not.toHaveBeenCalled();
  });

  it("sends a test payload and returns the successful delivery count", async () => {
    const userId = await registerAccount();
    const endpoint = await addSubscription(userId);
    const fetchMock = vi.fn().mockResolvedValue(new Response(null, { status: 201 }));
    vi.stubGlobal("fetch", fetchMock);

    const result = await sendTestNotification(env.luma_db, vapid, userId, {
      buildPushPayload: buildPushPayloadMock,
      fetch: fetchMock,
    });

    expect(result).toEqual({ sent: 1, failed: 0 });
    expect(buildPushPayloadMock).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.stringContaining("Notificación de prueba"),
        options: { ttl: 3600, urgency: "normal" },
      }),
      expect.objectContaining({ endpoint }),
      expect.objectContaining({
        subject: vapid.VAPID_SUBJECT,
        publicKey: vapid.VAPID_PUBLIC_KEY,
        privateKey: vapid.VAPID_PRIVATE_KEY,
      }),
    );
    expect(fetchMock).toHaveBeenCalledOnce();
    expect(await subscriptionCount(userId)).toBe(1);
  });

  it("removes an expired endpoint and reports failure when no device accepts the test", async () => {
    const userId = await registerAccount();
    await addSubscription(userId);
    const fetchMock = vi.fn().mockResolvedValue(new Response(null, { status: 410 }));
    const result = await sendTestNotification(env.luma_db, vapid, userId, {
      buildPushPayload: buildPushPayloadMock,
      fetch: fetchMock,
    });

    expect(result).toMatchObject({ status: 502, error: expect.any(String) });
    expect(await subscriptionCount(userId)).toBe(0);
  });

  it("counts unsuccessful HTTP responses and network exceptions as failed deliveries", async () => {
    const userId = await registerAccount();
    await addSubscription(userId, "http-error");
    await addSubscription(userId, "network-error");
    const fetchMock = vi.fn()
      .mockResolvedValueOnce(new Response(null, { status: 503 }))
      .mockRejectedValueOnce(new Error("network unavailable"));
    const result = await sendTestNotification(env.luma_db, vapid, userId, {
      buildPushPayload: buildPushPayloadMock,
      fetch: fetchMock,
    });

    expect(result).toMatchObject({ status: 502, error: expect.any(String) });
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(await subscriptionCount(userId)).toBe(2);
  });

  it("returns partial success when at least one device accepts the test", async () => {
    const userId = await registerAccount();
    await addSubscription(userId, "success");
    await addSubscription(userId, "failure");
    const fetchMock = vi.fn()
      .mockResolvedValueOnce(new Response(null, { status: 201 }))
      .mockResolvedValueOnce(new Response(null, { status: 503 }));
    const result = await sendTestNotification(env.luma_db, vapid, userId, {
      buildPushPayload: buildPushPayloadMock,
      fetch: fetchMock,
    });

    expect(result).toEqual({ sent: 1, failed: 1 });
    expect(await subscriptionCount(userId)).toBe(2);
  });
});
