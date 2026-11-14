import { getSessionUser } from "../auth/auth.service";
import {
  getNotificationSettings,
  removePushSubscription,
  savePushSubscription,
  sendTestNotification,
  updateNotificationSettings,
  type NotificationEnv,
} from "./notifications.service";

function json(body: unknown, status = 200, headers?: HeadersInit): Response {
  return Response.json(body, { status, headers: { "Cache-Control": "no-store", ...headers } });
}

async function readJson(request: Request): Promise<Record<string, unknown> | null> {
  if (!request.headers.get("Content-Type")?.toLowerCase().includes("application/json")) return null;
  try {
    const body: unknown = await request.json();
    return body && typeof body === "object" && !Array.isArray(body) ? body as Record<string, unknown> : null;
  } catch {
    return null;
  }
}

export async function handleNotificationRequest(
  request: Request,
  database: D1Database,
  env: NotificationEnv,
): Promise<Response> {
  const url = new URL(request.url);
  const session = await getSessionUser(database, request, url);
  if (!session) return json({ error: "No hay una sesión activa." }, 401);

  if (url.pathname === "/api/notifications/test") {
    if (request.method !== "POST") {
      return json({ error: "Method not allowed" }, 405, { Allow: "POST" });
    }
    const result = await sendTestNotification(database, env, session.user.id);
    if ("error" in result) {
      return json({ error: result.error }, result.status, session.responseHeaders);
    }
    return json({
      message: "Notificación de prueba enviada.",
      sent: result.sent,
      failed: result.failed,
    }, 200, session.responseHeaders);
  }

  if (url.pathname === "/api/notifications/settings") {
    if (request.method === "GET") {
      return json(await getNotificationSettings(database, session.user.id), 200, session.responseHeaders);
    }
    if (request.method === "PUT") {
      const body = await readJson(request);
      if (!body) return json({ error: "Se requiere un cuerpo JSON válido." }, 400, session.responseHeaders);
      const result = await updateNotificationSettings(database, session.user.id, body);
      if ("error" in result) return json({ error: result.error }, 400, session.responseHeaders);
      return json(result, 200, session.responseHeaders);
    }
    return json({ error: "Method not allowed" }, 405, { Allow: "GET, PUT" });
  }

  if (url.pathname === "/api/notifications/public-key") {
    if (request.method !== "GET") return json({ error: "Method not allowed" }, 405, { Allow: "GET" });
    if (!env.VAPID_PUBLIC_KEY) return json({ error: "Las notificaciones todavía no están configuradas en el servidor." }, 503, session.responseHeaders);
    return json({ publicKey: env.VAPID_PUBLIC_KEY }, 200, session.responseHeaders);
  }

  if (url.pathname === "/api/notifications/subscriptions") {
    if (request.method === "POST") {
      const body = await readJson(request);
      if (!body) return json({ error: "Se requiere un cuerpo JSON válido." }, 400, session.responseHeaders);
      const result = await savePushSubscription(database, session.user.id, body);
      if ("error" in result) return json({ error: result.error }, 400, session.responseHeaders);
      return json(result, 201, session.responseHeaders);
    }
    if (request.method === "DELETE") {
      const body = await readJson(request);
      if (!body) return json({ error: "Se requiere un cuerpo JSON válido." }, 400, session.responseHeaders);
      await removePushSubscription(database, session.user.id, body.endpoint);
      return json({ removed: true }, 200, session.responseHeaders);
    }
    return json({ error: "Method not allowed" }, 405, { Allow: "POST, DELETE" });
  }

  return json({ error: "Not found" }, 404);
}