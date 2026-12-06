import { env, SELF } from "cloudflare:test";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { buildPushPayload } from "@block65/webcrypto-web-push";
import { sendDueReminders } from "../src/modules/notifications/notifications.service";

const vapid = {
  VAPID_PUBLIC_KEY: "test-public-key",
  VAPID_PRIVATE_KEY: "test-private-key",
  VAPID_SUBJECT: "mailto:test@example.com",
};

const scheduledAt = new Date("2026-01-15T12:05:00.000Z");

type DeliveryDependencies = {
  buildPushPayload: typeof buildPushPayload;
  fetch: typeof fetch;
};

function makeDependencies(
  fetchImplementation: () => Promise<Response> = async () => new Response(null, { status: 201 }),
): DeliveryDependencies {
  const buildPushPayload = vi.fn(async () => ({
    method: "POST" as const,
    headers: new Headers(),
    body: "",
  })) as unknown as typeof buildPushPayload;
  const fetchMock = vi.fn(fetchImplementation) as unknown as typeof fetch;

  return { buildPushPayload, fetch: fetchMock };
}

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
    await env.luma_db.prepare("DELETE FROM users").run();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("does nothing when VAPID credentials are incomplete", async () => {
    const userId = await createSubscribedUser("12:00");
    const dependencies = makeDependencies();
    const error = vi.spyOn(console, "error").mockImplementation(() => undefined);

    await sendDueReminders(env.luma_db, { VAPID_PUBLIC_KEY: vapid.VAPID_PUBLIC_KEY }, scheduledAt, dependencies);

    expect(dependencies.fetch).not.toHaveBeenCalled();
    expect(await countRows("notification_delivery_attempts", userId)).toBe(0);
    expect(error).toHaveBeenCalledWith("[notifications] vapid_configuration_missing");
  });

  it("continues processing other users when one user's stored timezone is invalid", async () => {
    const invalidUserId = await createSubscribedUser("12:00");
    const validUserId = await createSubscribedUser("12:00");
    await env.luma_db.prepare(
      "UPDATE user_settings SET timezone = 'Invalid/Timezone' WHERE user_id = ?"
    ).bind(invalidUserId).run();
    const dependencies = makeDependencies();
    const error = vi.spyOn(console, "error").mockImplementation(() => undefined);

    await sendDueReminders(env.luma_db, vapid, scheduledAt, dependencies);

    expect(dependencies.fetch).toHaveBeenCalledOnce();
    expect(await countRows("notification_deliveries", invalidUserId)).toBe(0);
    expect(await countRows("notification_deliveries", validUserId)).toBe(1);
    expect(error).toHaveBeenCalledWith(
      "[notifications] user_processing_failed",
      expect.stringContaining('"reason":"RangeError"'),
    );
  });

  it("records a network error and schedules a retry when fetch rejects", async () => {
    const userId = await createSubscribedUser("12:00");
    const dependencies = makeDependencies(async () => { throw new Error("network unavailable"); });
    const error = vi.spyOn(console, "error").mockImplementation(() => undefined);

    await sendDueReminders(env.luma_db, vapid, scheduledAt, dependencies);

    const attempt = await env.luma_db.prepare(
      "SELECT status, last_error, next_attempt_at FROM notification_delivery_attempts WHERE user_id = ? AND local_date = '2026-01-15'"
    ).bind(userId).first<{ status: string; last_error: string; next_attempt_at: string }>();
    expect(attempt?.status).toBe("pending");
    expect(attempt?.last_error).toBe("network_error");
    expect(Date.parse(attempt!.next_attempt_at)).toBe(Date.parse(scheduledAt.toISOString()) + 5 * 60 * 1000);
    expect(await countRows("notification_deliveries", userId)).toBe(0);
    expect(error).toHaveBeenCalled();
  });

  it("reclaims an abandoned processing claim after five minutes", async () => {
    const userId = await createSubscribedUser("12:00");
    await env.luma_db.prepare(
      "INSERT INTO notification_delivery_attempts (user_id, local_date, status, attempted_at, next_attempt_at, last_error) VALUES (?, '2026-01-15', 'processing', ?, ?, NULL)"
    ).bind(userId, "2026-01-15T11:59:00.000Z", "2026-01-15T11:59:00.000Z").run();
    const dependencies = makeDependencies();

    await sendDueReminders(env.luma_db, vapid, scheduledAt, dependencies);

    expect(dependencies.fetch).toHaveBeenCalledOnce();
    expect(await countRows("notification_deliveries", userId)).toBe(1);
  });

  it("delivers if one endpoint is expired but another endpoint succeeds", async () => {
    const userId = await createSubscribedUser("12:00");
    const now = new Date().toISOString();
    await env.luma_db.prepare(
      "INSERT INTO push_subscriptions (id, user_id, endpoint, p256dh, auth, expiration_time, created_at, updated_at) VALUES (?, ?, ?, ?, ?, NULL, ?, ?)"
    ).bind(
      crypto.randomUUID(), userId, `https://fcm.googleapis.com/fcm/send/${userId}-second`,
      "test-p256dh-second", "test-auth-second", now, now,
    ).run();
    const fetchMock = vi.fn()
      .mockResolvedValueOnce(new Response(null, { status: 410 }))
      .mockResolvedValueOnce(new Response(null, { status: 201 }));
    const dependencies = makeDependencies(fetchMock);

    await sendDueReminders(env.luma_db, vapid, scheduledAt, dependencies);

    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(await countRows("notification_deliveries", userId)).toBe(1);
    expect(await countRows("notification_delivery_attempts", userId)).toBe(1);
    const remaining = await env.luma_db.prepare(
      "SELECT COUNT(*) AS total FROM push_subscriptions WHERE user_id = ?"
    ).bind(userId).first<{ total: number }>();
    expect(remaining?.total).toBe(1);
    const attempt = await env.luma_db.prepare(
      "SELECT status, last_error FROM notification_delivery_attempts WHERE user_id = ? AND local_date = '2026-01-15'"
    ).bind(userId).first<{ status: string; last_error: string | null }>();
    expect(attempt).toEqual({ status: "sent", last_error: null });
  });

  it("delivers a reminder when the cron runs after the configured minute", async () => {
    const userId = await createSubscribedUser("12:00");
    const dependencies = makeDependencies();

    await sendDueReminders(env.luma_db, vapid, scheduledAt, dependencies);

    expect(dependencies.fetch).toHaveBeenCalledTimes(1);
    expect(await countRows("notification_deliveries", userId)).toBe(1);

    const attempt = await env.luma_db.prepare(
      "SELECT status FROM notification_delivery_attempts WHERE user_id = ? AND local_date = '2026-01-15'"
    ).bind(userId).first<{ status: string }>();
    expect(attempt?.status).toBe("sent");
  });

  it("uses a one-hour TTL for push delivery", async () => {
    const dependencies = makeDependencies();
    await createSubscribedUser("12:00");

    await sendDueReminders(env.luma_db, vapid, scheduledAt, dependencies);

    expect(dependencies.buildPushPayload).toHaveBeenCalledWith(
      expect.objectContaining({
        options: { ttl: 3600, urgency: "normal" },
      }),
      expect.anything(),
      expect.anything(),
    );
  });

  it("claims a due reminder only once across overlapping cron invocations", async () => {
    const userId = await createSubscribedUser("12:00");
    const dependencies = makeDependencies();

    await Promise.all([
      sendDueReminders(env.luma_db, vapid, scheduledAt, dependencies),
      sendDueReminders(env.luma_db, vapid, scheduledAt, dependencies),
    ]);

    expect(dependencies.fetch).toHaveBeenCalledTimes(1);
    expect(await countRows("notification_deliveries", userId)).toBe(1);
  });

  it("does not deliver before the user's configured local time", async () => {
    const userId = await createSubscribedUser("12:06");
    const dependencies = makeDependencies();

    await sendDueReminders(env.luma_db, vapid, scheduledAt, dependencies);

    expect(dependencies.fetch).not.toHaveBeenCalled();
    expect(await countRows("notification_deliveries", userId)).toBe(0);
    expect(await countRows("notification_delivery_attempts", userId)).toBe(0);
  });

  it("does not send the same user's reminder twice on the same local day", async () => {
    const userId = await createSubscribedUser("12:00");
    const dependencies = makeDependencies();

    await sendDueReminders(env.luma_db, vapid, scheduledAt, dependencies);
    await sendDueReminders(env.luma_db, vapid, new Date("2026-01-15T12:06:00.000Z"), dependencies);

    expect(dependencies.fetch).toHaveBeenCalledTimes(1);
    expect(await countRows("notification_deliveries", userId)).toBe(1);
  });

  it("retries a temporary push-service failure after the retry interval", async () => {
    const userId = await createSubscribedUser("12:00");
    const fetchMock = vi.fn()
      .mockResolvedValueOnce(new Response(null, { status: 503 }))
      .mockResolvedValueOnce(new Response(null, { status: 201 }));
    const dependencies = makeDependencies(fetchMock);

    await sendDueReminders(env.luma_db, vapid, scheduledAt, dependencies);

    const pending = await env.luma_db.prepare(
      "SELECT status, last_error FROM notification_delivery_attempts WHERE user_id = ? AND local_date = '2026-01-15'"
    ).bind(userId).first<{ status: string; last_error: string | null }>();
    expect(pending).toMatchObject({ status: "pending", last_error: "http_503" });
    expect(await countRows("notification_deliveries", userId)).toBe(0);

    await sendDueReminders(env.luma_db, vapid, new Date("2026-01-15T12:11:00.000Z"), dependencies);

    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(await countRows("notification_deliveries", userId)).toBe(1);
  });

  it("removes expired subscriptions and leaves the reminder retryable", async () => {
    const userId = await createSubscribedUser("12:00");
    const dependencies = makeDependencies(async () => new Response(null, { status: 410 }));

    await sendDueReminders(env.luma_db, vapid, scheduledAt, dependencies);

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
