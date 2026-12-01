import { env, SELF } from "cloudflare:test";
import { beforeEach, describe, expect, it } from "vitest";

type RegisteredAccount = {
  userId: string;
  cookie: string;
};

async function registerAccount(username: string): Promise<RegisteredAccount> {
  const response = await SELF.fetch("https://example.com/api/auth/register", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      username,
      password: "a sufficiently long test password",
    }),
  });

  expect(response.status).toBe(200);
  const body = await response.json() as { user: { id: string } };
  const setCookie = response.headers.get("Set-Cookie");
  expect(setCookie).toBeTruthy();

  return {
    userId: body.user.id,
    cookie: setCookie!.split(";")[0],
  };
}

async function notificationRequest(
  path: string,
  cookie: string,
  method = "GET",
  body?: unknown,
): Promise<Response> {
  return SELF.fetch(`https://example.com${path}`, {
    method,
    headers: {
      Cookie: cookie,
      ...(body === undefined ? {} : { "Content-Type": "application/json" }),
    },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });
}

describe("Notification settings API", () => {
  beforeEach(async () => {
    await env.luma_db.prepare("DELETE FROM users").run();
  });

  it("returns the persisted defaults for a new account", async () => {
    const account = await registerAccount("settings_default");

    const response = await notificationRequest(
      "/api/notifications/settings",
      account.cookie,
    );

    expect(response.status).toBe(200);
    await expect(response.json()).resolves.toEqual({
      enabled: false,
      time: "21:30",
      timezone: "Europe/Madrid",
    });
    expect(response.headers.get("Cache-Control")).toBe("no-store");
  });

  it("updates and persists the enabled state, local time and timezone", async () => {
    const account = await registerAccount("settings_update");
    const settings = {
      enabled: true,
      time: "23:59",
      timezone: "America/New_York",
    };

    const update = await notificationRequest(
      "/api/notifications/settings",
      account.cookie,
      "PUT",
      settings,
    );
    expect(update.status).toBe(200);
    await expect(update.json()).resolves.toEqual(settings);

    const readBack = await notificationRequest(
      "/api/notifications/settings",
      account.cookie,
    );
    expect(readBack.status).toBe(200);
    await expect(readBack.json()).resolves.toEqual(settings);
  });

  it.each(["24:00", "12:60", "7:30", "not-a-time"])(
    "rejects an invalid notification time (%s) without changing settings",
    async (time) => {
      const account = await registerAccount("settings_bad_time");
      const before = await notificationRequest(
        "/api/notifications/settings",
        account.cookie,
      );
      const original = await before.json();

      const response = await notificationRequest(
        "/api/notifications/settings",
        account.cookie,
        "PUT",
        { enabled: true, time, timezone: "Europe/Madrid" },
      );

      expect(response.status).toBe(400);
      expect(await response.json()).toMatchObject({ error: expect.any(String) });
      const after = await notificationRequest(
        "/api/notifications/settings",
        account.cookie,
      );
      await expect(after.json()).resolves.toEqual(original);
    },
  );

  it("rejects an unknown timezone without persisting the update", async () => {
    const account = await registerAccount("settings_bad_zone");

    const response = await notificationRequest(
      "/api/notifications/settings",
      account.cookie,
      "PUT",
      { enabled: true, time: "08:30", timezone: "Mars/Olympus" },
    );

    expect(response.status).toBe(400);
    const persisted = await notificationRequest(
      "/api/notifications/settings",
      account.cookie,
    );
    await expect(persisted.json()).resolves.toEqual({
      enabled: false,
      time: "21:30",
      timezone: "Europe/Madrid",
    });
  });

  it("rejects non-JSON and unsupported methods", async () => {
    const account = await registerAccount("settings_methods");

    const invalidBody = await SELF.fetch(
      "https://example.com/api/notifications/settings",
      {
        method: "PUT",
        headers: { Cookie: account.cookie, "Content-Type": "text/plain" },
        body: "enabled=true",
      },
    );
    expect(invalidBody.status).toBe(400);

    const unsupported = await notificationRequest(
      "/api/notifications/settings",
      account.cookie,
      "POST",
    );
    expect(unsupported.status).toBe(405);
    expect(unsupported.headers.get("Allow")).toBe("GET, PUT");
  });
});

describe("Push subscription API", () => {
  beforeEach(async () => {
    await env.luma_db.prepare("DELETE FROM users").run();
  });

  it("stores a valid HTTPS subscription and allows the owner to remove it", async () => {
    const account = await registerAccount("subscription_owner");
    const endpoint = `https://fcm.googleapis.com/fcm/send/${crypto.randomUUID()}`;
    const subscription = {
      endpoint,
      expirationTime: null,
      keys: { p256dh: "test-public-key", auth: "test-auth-secret" },
    };

    const save = await notificationRequest(
      "/api/notifications/subscriptions",
      account.cookie,
      "POST",
      subscription,
    );
    expect(save.status).toBe(201);
    await expect(save.json()).resolves.toEqual({ saved: true });

    const stored = await env.luma_db.prepare(
      "SELECT endpoint, p256dh, auth FROM push_subscriptions WHERE user_id = ?",
    ).bind(account.userId).first<{
      endpoint: string;
      p256dh: string;
      auth: string;
    }>();
    expect(stored).toEqual({
      endpoint,
      p256dh: "test-public-key",
      auth: "test-auth-secret",
    });

    const remove = await notificationRequest(
      "/api/notifications/subscriptions",
      account.cookie,
      "DELETE",
      { endpoint },
    );
    expect(remove.status).toBe(200);
    await expect(remove.json()).resolves.toEqual({ removed: true });

    const remaining = await env.luma_db.prepare(
      "SELECT COUNT(*) AS total FROM push_subscriptions WHERE user_id = ?",
    ).bind(account.userId).first<{ total: number }>();
    expect(remaining?.total).toBe(0);
  });

  it.each([
    "http://fcm.googleapis.com/fcm/send/insecure",
    "https://untrusted.example/push",
    "https://fcm.googleapis.com.evil.example/push",
  ])("rejects an untrusted or insecure push endpoint: %s", async (endpoint) => {
    const account = await registerAccount("subscription_invalid");
    const response = await notificationRequest(
      "/api/notifications/subscriptions",
      account.cookie,
      "POST",
      {
        endpoint,
        keys: { p256dh: "test-public-key", auth: "test-auth-secret" },
      },
    );

    expect(response.status).toBe(400);
    await expect(response.json()).resolves.toMatchObject({
      error: expect.any(String),
    });
  });

  it("does not allow one account to remove another account's subscription", async () => {
    const owner = await registerAccount("subscription_real_owner");
    const other = await registerAccount("subscription_other_user");
    const endpoint = `https://fcm.googleapis.com/fcm/send/${crypto.randomUUID()}`;
    const now = new Date().toISOString();

    await env.luma_db.prepare(
      `INSERT INTO push_subscriptions
       (id, user_id, endpoint, p256dh, auth, expiration_time, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, NULL, ?, ?)`,
    ).bind(
      crypto.randomUUID(),
      owner.userId,
      endpoint,
      "test-public-key",
      "test-auth-secret",
      now,
      now,
    ).run();

    const response = await notificationRequest(
      "/api/notifications/subscriptions",
      other.cookie,
      "DELETE",
      { endpoint },
    );
    expect(response.status).toBe(200);

    const stillOwned = await env.luma_db.prepare(
      "SELECT user_id FROM push_subscriptions WHERE endpoint = ?",
    ).bind(endpoint).first<{ user_id: string }>();
    expect(stillOwned?.user_id).toBe(owner.userId);
  });

  it("rejects malformed subscription payloads", async () => {
    const account = await registerAccount("subscription_malformed");

    const response = await notificationRequest(
      "/api/notifications/subscriptions",
      account.cookie,
      "POST",
      { endpoint: "https://fcm.googleapis.com/fcm/send/missing-keys" },
    );

    expect(response.status).toBe(400);
  });
});
