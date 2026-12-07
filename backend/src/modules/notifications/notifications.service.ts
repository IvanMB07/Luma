import { buildPushPayload, type PushSubscription, type VapidKeys } from "@block65/webcrypto-web-push";

export interface NotificationSettings {
  enabled: boolean;
  time: string | null;
  timezone: string;
}

export interface NotificationEnv {
  VAPID_PUBLIC_KEY?: string;
  VAPID_PRIVATE_KEY?: string;
  VAPID_SUBJECT?: string;
}

interface StoredSubscription {
  id: string;
  endpoint: string;
  p256dh: string;
  auth: string;
  expiration_time: number | null;
}

function validTime(value: unknown): value is string {
  return typeof value === "string" && /^([01]\d|2[0-3]):[0-5]\d$/.test(value);
}

function validTimezone(value: unknown): value is string {
  if (typeof value !== "string" || value.length > 80) return false;
  try {
    new Intl.DateTimeFormat("en", { timeZone: value }).format();
    return true;
  } catch {
    return false;
  }
}

export async function getNotificationSettings(database: D1Database, userId: string): Promise<NotificationSettings> {
  const row = await database.prepare(
    "SELECT notifications_enabled, notification_time, timezone FROM user_settings WHERE user_id = ?"
  ).bind(userId).first<{ notifications_enabled: number; notification_time: string | null; timezone: string }>();
  return {
    enabled: row?.notifications_enabled === 1,
    time: row?.notification_time ?? "21:30",
    timezone: row?.timezone ?? "Europe/Madrid",
  };
}

export async function updateNotificationSettings(
  database: D1Database,
  userId: string,
  input: Record<string, unknown>,
): Promise<{ error: string } | NotificationSettings> {
  const enabled = input.enabled;
  const time = input.time;
  const timezone = input.timezone;
  if (typeof enabled !== "boolean") return { error: "El estado de los recordatorios no es válido." };
  if (!validTime(time)) return { error: "La hora debe tener el formato HH:mm." };
  if (!validTimezone(timezone)) return { error: "La zona horaria no es válida." };

  const now = new Date().toISOString();
  await database.prepare(
    "UPDATE user_settings SET notifications_enabled = ?, notification_time = ?, timezone = ?, updated_at = ? WHERE user_id = ?"
  ).bind(enabled ? 1 : 0, time, timezone, now, userId).run();

  return { enabled, time, timezone };
}

export async function savePushSubscription(
  database: D1Database,
  userId: string,
  input: unknown,
): Promise<{ error: string } | { saved: true }> {
  if (!input || typeof input !== "object") return { error: "La suscripción no es válida." };
  const value = input as Record<string, unknown>;
  const keys = value.keys && typeof value.keys === "object" ? value.keys as Record<string, unknown> : {};
  const endpoint = value.endpoint;
  const p256dh = keys.p256dh;
  const auth = keys.auth;
  const expirationTime = value.expirationTime;
  let endpointUrl: URL | null = null;
  try { if (typeof endpoint === "string") endpointUrl = new URL(endpoint); } catch { endpointUrl = null; }
  const host = endpointUrl?.hostname.toLowerCase() ?? "";
  const trustedPushHost = host === "web.push.apple.com" ||
    host === "fcm.googleapis.com" ||
    host === "updates.push.services.mozilla.com" ||
    host.endsWith(".notify.windows.com");
  if (!endpointUrl || endpointUrl.protocol !== "https:" || endpointUrl.username || endpointUrl.password ||
      !trustedPushHost || endpointUrl.port && endpointUrl.port !== "443" ||
      typeof endpoint !== "string" || endpoint.length > 2048 ||
      typeof p256dh !== "string" || p256dh.length > 256 ||
      typeof auth !== "string" || auth.length > 128 ||
      (expirationTime !== null && expirationTime !== undefined && typeof expirationTime !== "number")) {
    return { error: "Los datos de la suscripción no tienen un formato válido." };
  }

  const now = new Date().toISOString();
  await database.prepare(
    `INSERT INTO push_subscriptions (id, user_id, endpoint, p256dh, auth, expiration_time, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)
     ON CONFLICT(endpoint) DO UPDATE SET p256dh = excluded.p256dh,
       auth = excluded.auth, expiration_time = excluded.expiration_time, updated_at = excluded.updated_at
     WHERE push_subscriptions.user_id = excluded.user_id`
  ).bind(crypto.randomUUID(), userId, endpoint, p256dh, auth, expirationTime ?? null, now, now).run();
  return { saved: true };
}

export async function removePushSubscription(database: D1Database, userId: string, endpoint: unknown): Promise<void> {
  if (typeof endpoint !== "string" || endpoint.length > 2048) return;
  await database.prepare("DELETE FROM push_subscriptions WHERE user_id = ? AND endpoint = ?")
    .bind(userId, endpoint).run();
}

function getLocalParts(date: Date, timezone: string): { date: string; time: string } {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: timezone, year: "numeric", month: "2-digit", day: "2-digit",
    hour: "2-digit", minute: "2-digit", hourCycle: "h23",
  }).formatToParts(date);
  const values = Object.fromEntries(parts.map(part => [part.type, part.value]));
  return { date: `${values.year}-${values.month}-${values.day}`, time: `${values.hour}:${values.minute}` };
}


export async function sendTestNotification(
  database: D1Database,
  env: NotificationEnv,
  userId: string,
  dependencies: {
    buildPushPayload?: typeof buildPushPayload;
    fetch?: typeof fetch;
  } = {},
): Promise<{ sent: number; failed: number } | { error: string; status: number }> {
  const createPayload = dependencies.buildPushPayload ?? buildPushPayload;
  const sendPush = dependencies.fetch ?? fetch;
  if (!env.VAPID_PUBLIC_KEY || !env.VAPID_PRIVATE_KEY || !env.VAPID_SUBJECT) {
    return { error: "Las notificaciones no están configuradas en el servidor.", status: 503 };
  }

  const subscriptions = await database.prepare(
    "SELECT id, endpoint, p256dh, auth, expiration_time FROM push_subscriptions WHERE user_id = ?"
  ).bind(userId).all<StoredSubscription>();

  const storedSubscriptions = subscriptions.results ?? [];
  if (storedSubscriptions.length === 0) {
    return { error: "No hay ningún dispositivo suscrito a las notificaciones.", status: 409 };
  }

  const vapid: VapidKeys = {
    subject: env.VAPID_SUBJECT,
    publicKey: env.VAPID_PUBLIC_KEY,
    privateKey: env.VAPID_PRIVATE_KEY,
  };

  let sent = 0;
  let failed = 0;

  for (const stored of storedSubscriptions) {
    const subscription: PushSubscription = {
      endpoint: stored.endpoint,
      expirationTime: stored.expiration_time,
      keys: { p256dh: stored.p256dh, auth: stored.auth },
    };

    try {
      const payload = await createPayload({
        data: JSON.stringify({
          title: "Notificación de prueba",
          body: "Las notificaciones de Luma están funcionando correctamente.",
          url: "/",
        }),
        options: { ttl: 3600, urgency: "normal" },
      }, subscription, vapid);

      const response = await sendPush(stored.endpoint, payload);
      if (response.status === 404 || response.status === 410) {
        await database.prepare("DELETE FROM push_subscriptions WHERE id = ?").bind(stored.id).run();
        failed++;
      } else if (response.ok) {
        sent++;
      } else {
        failed++;
      }
    } catch {
      failed++;
    }
  }

  if (sent === 0) {
    return { error: "No se pudo entregar la notificación a ningún dispositivo.", status: 502 };
  }

  return { sent, failed };
}

export async function sendDueReminders(
  database: D1Database,
  env: NotificationEnv,
  now: Date = new Date(),
  dependencies: {
    buildPushPayload?: typeof buildPushPayload;
    fetch?: typeof fetch;
  } = {},
): Promise<void> {
  const createPayload = dependencies.buildPushPayload ?? buildPushPayload;
  const sendPush = dependencies.fetch ?? fetch;

  if (!env.VAPID_PUBLIC_KEY || !env.VAPID_PRIVATE_KEY || !env.VAPID_SUBJECT) {
    console.error("[notifications] vapid_configuration_missing");
    return;
  }

  const settings = await database.prepare(
    `SELECT user_settings.user_id, user_settings.notification_time, user_settings.timezone
     FROM user_settings
     WHERE user_settings.notifications_enabled = 1
       AND user_settings.notification_time IS NOT NULL
       AND EXISTS (SELECT 1 FROM push_subscriptions WHERE push_subscriptions.user_id = user_settings.user_id)`
  ).all<{ user_id: string; notification_time: string; timezone: string }>();

  const vapid: VapidKeys = {
    subject: env.VAPID_SUBJECT,
    publicKey: env.VAPID_PUBLIC_KEY,
    privateKey: env.VAPID_PRIVATE_KEY,
  };
  const nowIso = now.toISOString();
  const staleClaimBefore = new Date(now.getTime() - 5 * 60 * 1000).toISOString();
  const retryAfter = new Date(now.getTime() + 5 * 60 * 1000).toISOString();

  let dueUsers = 0;
  let sentUsers = 0;
  let failedUsers = 0;
  let removedSubscriptions = 0;

  for (const user of settings.results ?? []) {
    try {
      const local = getLocalParts(now, user.timezone);

    // Process a reminder any time after its scheduled minute, but only on that local day.
    // The local-date key prevents yesterday's reminder from being delivered the next morning.
    if (local.time < user.notification_time) continue;
    dueUsers++;

    const alreadySent = await database.prepare(
      "SELECT 1 AS present FROM notification_deliveries WHERE user_id = ? AND local_date = ?"
    ).bind(user.user_id, local.date).first();
    if (alreadySent) continue;

    // The unique user/date key is an atomic claim shared by overlapping Cron invocations.
    // Failed attempts are retried after five minutes; abandoned claims can be reclaimed after five minutes.
    const claim = await database.prepare(
      `INSERT INTO notification_delivery_attempts
         (user_id, local_date, status, attempted_at, next_attempt_at, last_error)
       VALUES (?, ?, 'processing', ?, ?, NULL)
       ON CONFLICT(user_id, local_date) DO UPDATE SET
         status = 'processing',
         attempted_at = excluded.attempted_at,
         next_attempt_at = excluded.next_attempt_at,
         last_error = NULL
       WHERE (notification_delivery_attempts.status = 'pending'
              AND notification_delivery_attempts.next_attempt_at <= ?)
          OR (notification_delivery_attempts.status = 'processing'
              AND notification_delivery_attempts.attempted_at <= ?)`
    ).bind(user.user_id, local.date, nowIso, nowIso, nowIso, staleClaimBefore).run();

    if ((claim.meta?.changes ?? 0) === 0) continue;

    const subscriptions = await database.prepare(
      "SELECT id, endpoint, p256dh, auth, expiration_time FROM push_subscriptions WHERE user_id = ?"
    ).bind(user.user_id).all<StoredSubscription>();

    let delivered = false;
    let lastError = "no_subscriptions";

    for (const stored of subscriptions.results ?? []) {
      const subscription: PushSubscription = {
        endpoint: stored.endpoint,
        expirationTime: stored.expiration_time,
        keys: { p256dh: stored.p256dh, auth: stored.auth },
      };

      try {
        const payload = await createPayload({
          data: JSON.stringify({
            title: "Un momento para ti",
            body: "Si te apetece, dedica unos minutos a tu día en Luma.",
            url: "/review",
          }),
          options: { ttl: 3600, urgency: "normal" },
        }, subscription, vapid);

        const response = await sendPush(stored.endpoint, payload);
        if (response.status === 404 || response.status === 410) {
          await database.prepare("DELETE FROM push_subscriptions WHERE id = ?").bind(stored.id).run();
          removedSubscriptions++;
          lastError = "subscription_gone";
        } else if (response.ok) {
          delivered = true;
        } else {
          lastError = `http_${response.status}`;
        }
      } catch {
        lastError = "network_error";
      }
    }

    if (delivered) {
      await database.prepare(
        "INSERT OR IGNORE INTO notification_deliveries (id, user_id, local_date, delivered_at) VALUES (?, ?, ?, ?)"
      ).bind(crypto.randomUUID(), user.user_id, local.date, nowIso).run();
      await database.prepare(
        "UPDATE notification_delivery_attempts SET status = 'sent', attempted_at = ?, next_attempt_at = ?, last_error = NULL WHERE user_id = ? AND local_date = ?"
      ).bind(nowIso, nowIso, user.user_id, local.date).run();
      sentUsers++;
    } else {
      await database.prepare(
        "UPDATE notification_delivery_attempts SET status = 'pending', attempted_at = ?, next_attempt_at = ?, last_error = ? WHERE user_id = ? AND local_date = ?"
      ).bind(nowIso, retryAfter, lastError, user.user_id, local.date).run();
      failedUsers++;
      console.error("[notifications] delivery_failed", JSON.stringify({
        localDate: local.date,
        reason: lastError,
      }));
    }
    } catch (error) {
      failedUsers++;
      console.error("[notifications] user_processing_failed", JSON.stringify({
        userId: user.user_id.slice(0, 8),
        reason: error instanceof Error ? error.name : "unknown_error",
      }));
    }
  }

  console.info("[notifications] scheduled_run", JSON.stringify({
    checkedUsers: settings.results?.length ?? 0,
    dueUsers,
    sentUsers,
    failedUsers,
    removedSubscriptions,
  }));
}
