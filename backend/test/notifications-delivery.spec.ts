import { env, SELF } from "cloudflare:test";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@block65/webcrypto-web-push", () => ({
  buildPushPayload: vi.fn(async () => ({
    method: "POST",
    headers: new Headers(),
    body: "",
  })),
}));

import { buildPushPayload } from "@block65/webcrypto-web-push";
import { sendDueReminders } from "../src/modules/notifications/notifications.service";

const vapid = {
  VAPID_PUBLIC_KEY: "test-public-key",
  VAPID_PRIVATE_KEY: "test-private-key",
  VAPID_SUBJECT: "mailto:test@example.com",
};

const scheduledAt = new Date("2026-01-15T12:05:00.000Z");

async function createSubscribedUser(notificationTime = "12:00"): Promise<string> {
  const registration = await SELF.fetch("https://example.com/api/auth/register", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      username: `push_${crypto.randomUUID().slice(0, 8)}`,
      password: "a sufficiently long test password",
    }),
  });
  expect(registration.status).toBe(200);
  const registered = await registration.json() as { user: { id: string } };
  const userId = registered.user.id;
  const now = new Date().toISOString();

  await env.luma_db.prepare(
    "UPDATE user_settings SET timezone = 'UTC', notifications_enabled = 1, notification_time = ?, updated_at = ? WHERE user_id = ?"
  ).bind(notificationTime, now, userId).run();

  await env.luma_db.prepare(
    "INSERT INTO push_subscriptions (id, user_id, endpoint, p256dh, auth, expiration_time, created_at, updated_at) VALUES (?, ?, ?, ?, ?, NULL, ?, ?)"
  ).bind(
    crypto.randomUUID(),
    userId,
    `https://fcm.googleapis.com/fcm/send/${userId}`,
    "test-p256dh",
    "test-auth",
    now,
    now,
  ).run();

  return userId;
}

async function countRows(table: "notification_deliveries" | "notification_delivery_attempts", userId: string): Promise<number> {
  const row = await env.luma_db.prepare(
    `SELECT COUNT(*) AS total FROM ${table} WHERE user_id = ?`
  ).bind(userId).first<{ total: number }>();
  return row?.total ?? 0;
}

describe("Scheduled push reminder delivery", () => {
  beforeEach(async () => {
    vi.clearAllMocks();
    await env.luma_db.prepare("DELETE FROM users").run();
    vi.stubGlobal("fetch", vi.fn(async () => new Response(null, { status: 201 })));
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("delivers a reminder when the cron runs after the configured minute", async () => {
    const userId = await createSubscribedUser("12:00");
    const fetchMock = vi.mocked(fetch);

    await sendDueReminders(env.luma_db, vapid, scheduledAt);

    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(await countRows("notification_deliveries", userId)).toBe(1);

    const attempt = await env.luma_db.prepare(
      "SELECT status FROM notification_delivery_attempts WHERE user_id = ? AND local_date = '2026-01-15'"
    ).bind(userId).first<{ status: string }>();
    expect(attempt?.status).toBe("sent");
  });

  it("uses a one-hour TTL for push delivery", async () => {
    await createSubscribedUser("12:00");

    await sendDueReminders(env.luma_db, vapid, scheduledAt);

    expect(vi.mocked(buildPushPayload)).toHaveBeenCalledWith(
      expect.objectContaining({
        options: { ttl: 3600, urgency: "normal" },
      }),
      expect.anything(),
      expect.anything(),
    );
  });

  it("claims a due reminder only once across overlapping cron invocations", async () => {
    const userId = await createSubscribedUser("12:00");
    const fetchMock = vi.mocked(fetch);

    await Promise.all([
      sendDueReminders(env.luma_db, vapid, scheduledAt),
      sendDueReminders(env.luma_db, vapid, scheduledAt),
    ]);

    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(await countRows("notification_deliveries", userId)).toBe(1);
  });

  it("does not deliver before the user's configured local time", async () => {
    const userId = await createSubscribedUser("12:06");
    const fetchMock = vi.mocked(fetch);

    await sendDueReminders(env.luma_db, vapid, scheduledAt);

    expect(fetchMock).not.toHaveBeenCalled();
    expect(await countRows("notification_deliveries", userId)).toBe(0);
    expect(await countRows("notification_delivery_attempts", userId)).toBe(0);
  });

  it("does not send the same user's reminder twice on the same local day", async () => {
    const userId = await createSubscribedUser("12:00");
    const fetchMock = vi.mocked(fetch);

    await sendDueReminders(env.luma_db, vapid, scheduledAt);
    await sendDueReminders(env.luma_db, vapid, new Date("2026-01-15T12:06:00.000Z"));

    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(await countRows("notification_deliveries", userId)).toBe(1);
  });

  it("retries a temporary push-service failure after the retry interval", async () => {
    const userId = await createSubscribedUser("12:00");
    const fetchMock = vi.fn()
      .mockResolvedValueOnce(new Response(null, { status: 503 }))
      .mockResolvedValueOnce(new Response(null, { status: 201 }));
    vi.stubGlobal("fetch", fetchMock);

    await sendDueReminders(env.luma_db, vapid, scheduledAt);

    const pending = await env.luma_db.prepare(
      "SELECT status, last_error FROM notification_delivery_attempts WHERE user_id = ? AND local_date = '2026-01-15'"
    ).bind(userId).first<{ status: string; last_error: string | null }>();
    expect(pending).toMatchObject({ status: "pending", last_error: "http_503" });
    expect(await countRows("notification_deliveries", userId)).toBe(0);

    await sendDueReminders(env.luma_db, vapid, new Date("2026-01-15T12:11:00.000Z"));

    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(await countRows("notification_deliveries", userId)).toBe(1);
  });

  it("removes expired subscriptions and leaves the reminder retryable", async () => {
    const userId = await createSubscribedUser("12:00");
    vi.stubGlobal("fetch", vi.fn(async () => new Response(null, { status: 410 })));

    await sendDueReminders(env.luma_db, vapid, scheduledAt);

    const subscriptionCount = await env.luma_db.prepare(
      "SELECT COUNT(*) AS total FROM push_subscriptions WHERE user_id = ?"
    ).bind(userId).first<{ total: number }>();
    const attempt = await env.luma_db.prepare(
      "SELECT status, last_error FROM notification_delivery_attempts WHERE user_id = ? AND local_date = '2026-01-15'"
    ).bind(userId).first<{ status: string; last_error: string | null }>();

    expect(subscriptionCount?.total).toBe(0);
    expect(attempt).toMatchObject({ status: "pending", last_error: "subscription_gone" });
    expect(await countRows("notification_deliveries", userId)).toBe(0);
  });
});
