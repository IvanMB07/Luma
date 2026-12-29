import { env, SELF } from "cloudflare:test";
import { beforeEach, describe, expect, it } from "vitest";

async function register(username = "auth_edge", password = "a sufficiently long password"): Promise<Response> {
  return SELF.fetch("https://example.com/api/auth/register", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ username, password }),
  });
}

describe("Authentication API edge cases", () => {
  beforeEach(async () => {
    await env.luma_db.prepare("DELETE FROM users").run();
  });

  it("rejects malformed, non-object and non-JSON request bodies", async () => {
    const malformed = await SELF.fetch("https://example.com/api/auth/register", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: "{invalid",
    });
    const arrayBody = await SELF.fetch("https://example.com/api/auth/register", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: "[]",
    });
    const wrongContentType = await SELF.fetch("https://example.com/api/auth/login", {
      method: "POST",
      headers: { "Content-Type": "text/plain" },
      body: "username=auth_edge",
    });

    for (const response of [malformed, arrayBody, wrongContentType]) {
      expect(response.status).toBe(400);
      await expect(response.json()).resolves.toEqual({
        error: "Se requiere un cuerpo JSON válido.",
      });
    }

    const users = await env.luma_db.prepare(
      "SELECT COUNT(*) AS total FROM users",
    ).first<{ total: number }>();
    expect(users?.total).toBe(0);
  });

  it.each([
    ["", "a sufficiently long password"],
    ["ab", "a sufficiently long password"],
    ["a".repeat(33), "a sufficiently long password"],
    ["invalid username!", "a sufficiently long password"],
    ["valid_user", "short"],
    ["valid_user", "p".repeat(129)],
  ])("rejects invalid registration input without creating an account", async (username, password) => {
    const response = await register(username, password);

    expect(response.status).toBe(400);
    await expect(response.json()).resolves.toMatchObject({ error: expect.any(String) });

    const users = await env.luma_db.prepare(
      "SELECT COUNT(*) AS total FROM users",
    ).first<{ total: number }>();
    expect(users?.total).toBe(0);
  });

  it("trims usernames and returns a secure cookie without exposing credentials", async () => {
    const response = await register("  auth_edge  ");

    expect(response.status).toBe(200);
    const cookie = response.headers.get("Set-Cookie") ?? "";
    expect(cookie).toContain("luma_session=");
    expect(cookie).toContain("HttpOnly");
    expect(cookie).toContain("SameSite=Lax");
    expect(cookie).toContain("Secure");

    const body = await response.json() as { user: Record<string, unknown> };
    expect(body.user).toMatchObject({ username: "auth_edge" });
    expect(body.user).not.toHaveProperty("password");
    expect(body.user).not.toHaveProperty("password_hash");
    expect(body.user).not.toHaveProperty("password_salt");
  });

  it("rejects expired sessions even when the browser still sends the cookie", async () => {
    const registration = await register();
    expect(registration.status).toBe(200);
    const cookie = registration.headers.get("Set-Cookie")!.split(";")[0];

    await env.luma_db.prepare(
      "UPDATE user_sessions SET expires_at = ?",
    ).bind("2000-01-01T00:00:00.000Z").run();

    const response = await SELF.fetch("https://example.com/api/auth/me", {
      headers: { Cookie: cookie },
    });

    expect(response.status).toBe(401);
    await expect(response.json()).resolves.toEqual({
      error: "No hay una sesión activa.",
    });
  });

  it("clears the session cookie when logout is called without an active session", async () => {
    const response = await SELF.fetch("https://example.com/api/auth/logout", {
      method: "POST",
    });

    expect(response.status).toBe(200);
    expect(response.headers.get("Set-Cookie")).toContain("luma_session=");
    expect(response.headers.get("Set-Cookie")).toContain("Max-Age=0");
    await expect(response.json()).resolves.toEqual({ message: "Sesión cerrada." });
  });

  describe("password change", () => {
    const oldPassword = "a sufficiently long password";
    const newPassword = "a new sufficiently long password";

    async function registerAndGetCookie(): Promise<string> {
      const response = await register("password_user", oldPassword);
      expect(response.status).toBe(200);
      return response.headers.get("Set-Cookie")!.split(";")[0];
    }

    function changePassword(cookie: string | null, body: unknown): Promise<Response> {
      const headers: Record<string, string> = { "Content-Type": "application/json" };
      if (cookie) headers.Cookie = cookie;
      return SELF.fetch("https://example.com/api/auth/password", {
        method: "POST",
        headers,
        body: JSON.stringify(body),
      });
    }

    it("changes the password for an authenticated user and revokes other sessions", async () => {
      const cookie = await registerAndGetCookie();
      const secondLogin = await SELF.fetch("https://example.com/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ username: "password_user", password: oldPassword }),
      });
      const otherCookie = secondLogin.headers.get("Set-Cookie")!.split(";")[0];

      const response = await changePassword(cookie, { currentPassword: oldPassword, newPassword });

      expect(response.status).toBe(200);
      await expect(response.json()).resolves.toEqual({ message: "Contraseña actualizada." });
      expect(response.headers.get("Cache-Control")).toBe("no-store");

      const currentSession = await SELF.fetch("https://example.com/api/auth/me", {
        headers: { Cookie: cookie },
      });
      expect(currentSession.status).toBe(200);

      const revokedSession = await SELF.fetch("https://example.com/api/auth/me", {
        headers: { Cookie: otherCookie },
      });
      expect(revokedSession.status).toBe(401);

      const oldLogin = await SELF.fetch("https://example.com/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ username: "password_user", password: oldPassword }),
      });
      expect(oldLogin.status).toBe(401);

      const newLogin = await SELF.fetch("https://example.com/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ username: "password_user", password: newPassword }),
      });
      expect(newLogin.status).toBe(200);
    });

    it("rejects an incorrect current password with a clear error", async () => {
      const cookie = await registerAndGetCookie();

      const response = await changePassword(cookie, {
        currentPassword: "wrong current password",
        newPassword,
      });

      expect(response.status).toBe(400);
      await expect(response.json()).resolves.toEqual({
        error: "La contraseña actual no es correcta.",
      });
    });

    it("rejects a new password shorter than the registration minimum", async () => {
      const cookie = await registerAndGetCookie();

      const response = await changePassword(cookie, {
        currentPassword: oldPassword,
        newPassword: "too-short",
      });

      expect(response.status).toBe(400);
      await expect(response.json()).resolves.toEqual({
        error: "La contraseña nueva debe tener entre 12 y 128 caracteres.",
      });
    });

    it("requires an active session", async () => {
      const response = await changePassword(null, {
        currentPassword: oldPassword,
        newPassword,
      });

      expect(response.status).toBe(401);
      await expect(response.json()).resolves.toEqual({
        error: "No hay una sesión activa.",
      });
    });
  });

  it("returns explicit allowed methods for each authentication endpoint", async () => {
    const cases = [
      ["/api/auth/register", "GET", "POST"],
      ["/api/auth/login", "GET", "POST"],
      ["/api/auth/me", "POST", "GET"],
      ["/api/auth/password", "GET", "POST"],
      ["/api/auth/logout", "GET", "POST"],
    ] as const;

    for (const [path, method, allowed] of cases) {
      const response = await SELF.fetch(`https://example.com${path}`, { method });
      expect(response.status).toBe(405);
      expect(response.headers.get("Allow")).toBe(allowed);
    }
  });
});
