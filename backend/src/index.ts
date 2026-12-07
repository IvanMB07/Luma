
import { handleAnalysisRequest } from "./modules/analysis/analysis.controller";
import { handleAuthRequest } from "./modules/auth/auth.controller";
import { handleNotificationRequest } from "./modules/notifications/notifications.controller";
import { sendDueReminders } from "./modules/notifications/notifications.service";
import { getHealthResponse } from "./modules/health/health.controller";

function jsonError(message: string, status: number, headers?: HeadersInit): Response {
  return Response.json(
    { error: message },
    { status, headers: { "Cache-Control": "no-store", ...headers } },
  );
}

export default {
  async fetch(request, env, context): Promise<Response> {
    const url = new URL(request.url);

    if (url.pathname === "/api/health") {
      if (request.method !== "GET") {
        return jsonError("Method not allowed", 405, { Allow: "GET" });
      }
      return getHealthResponse(env.luma_db);
    }

    if (url.pathname.startsWith("/api/auth/")) {
      try {
        return await handleAuthRequest(request, env.luma_db);
      } catch (error) {
        console.error(
          "Authentication request failed:",
          error instanceof Error ? error.stack ?? error.message : String(error),
        );

        return jsonError("Internal server error", 500);
      }
    }

    if (url.pathname.startsWith("/api/notifications/")) {
      try {
        return await handleNotificationRequest(request, env.luma_db, env);
      } catch {
        return jsonError("Internal server error", 500);
      }
    }

    if (
      url.pathname === "/api/reviews" ||
      url.pathname.startsWith("/api/reviews/") ||
      url.pathname === "/api/settings/custom-emotions" ||
      url.pathname.startsWith("/api/analyses/")
    ) {
      try {
        return await handleAnalysisRequest(request, env.luma_db, env.AI, context);
      } catch {
        return jsonError("Internal server error", 500);
      }
    }

    if (url.pathname.startsWith("/api/")) {
      return jsonError("Not found", 404);
    }

    return env.ASSETS.fetch(request);
  },

  async scheduled(controller, env): Promise<void> {
    try {
      await sendDueReminders(env.luma_db, env);
    } catch (error) {
      console.error("[notifications] scheduled_run_failed", JSON.stringify({
        scheduledTime: new Date(controller.scheduledTime).toISOString(),
        reason: error instanceof Error ? error.name : "unknown_error",
      }));
      throw error;
    }
  },
} satisfies ExportedHandler<Env>;
