import { env, SELF } from "cloudflare:test";
import { beforeEach, describe, expect, it } from "vitest";

async function authenticatedCookie(username = "emotion_user"): Promise<string> {
  const response = await SELF.fetch("https://example.com/api/auth/register", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ username, password: "a sufficiently long password" }),
  });
  expect(response.status).toBe(200);
  return response.headers.get("Set-Cookie")!.split(";")[0];
}

describe("Custom emotions API", () => {
  beforeEach(async () => {
    await env.luma_db.prepare("DELETE FROM users").run();
  });

  it("requires an authenticated session", async () => {
    const response = await SELF.fetch("https://example.com/api/settings/custom-emotions");
    expect(response.status).toBe(401);
  });

  it("returns an empty list for a new account", async () => {
    const cookie = await authenticatedCookie();
    const response = await SELF.fetch("https://example.com/api/settings/custom-emotions", {
      headers: { Cookie: cookie },
    });

    expect(response.status).toBe(200);
    await expect(response.json()).resolves.toEqual({ customEmotions: [] });
  });

  it("persists normalized emotions per account and removes case-insensitive duplicates", async () => {
    const cookie = await authenticatedCookie();
    const response = await SELF.fetch("https://example.com/api/settings/custom-emotions", {
      method: "PUT",
      headers: { Cookie: cookie, "Content-Type": "application/json" },
      body: JSON.stringify({ customEmotions: [" Pereza ", "Satisfacción", "pereza", "Sereno"] }),
    });

    expect(response.status).toBe(200);
    await expect(response.json()).resolves.toEqual({
      customEmotions: ["Pereza", "Satisfacción", "Sereno"],
    });

    const read = await SELF.fetch("https://example.com/api/settings/custom-emotions", {
      headers: { Cookie: cookie },
    });
    await expect(read.json()).resolves.toEqual({
      customEmotions: ["Pereza", "Satisfacción", "Sereno"],
    });
  });

  it.each([
    null,
    "Pereza",
    Array.from({ length: 21 }, (_, index) => `Emoción ${index}`),
    [" ".repeat(2)],
    ["e".repeat(41)],
    [42],
  ])("rejects invalid custom emotion payloads", async (customEmotions) => {
    const cookie = await authenticatedCookie();
    const response = await SELF.fetch("https://example.com/api/settings/custom-emotions", {
      method: "PUT",
      headers: { Cookie: cookie, "Content-Type": "application/json" },
      body: JSON.stringify({ customEmotions }),
    });

    expect(response.status).toBe(400);
  });


  it("allows clearing the custom emotions list", async () => {
    const cookie = await authenticatedCookie();
    await SELF.fetch("https://example.com/api/settings/custom-emotions", {
      method: "PUT",
      headers: { Cookie: cookie, "Content-Type": "application/json" },
      body: JSON.stringify({ customEmotions: ["Pereza", "Satisfacción"] }),
    });

    const response = await SELF.fetch("https://example.com/api/settings/custom-emotions", {
      method: "PUT",
      headers: { Cookie: cookie, "Content-Type": "application/json" },
      body: JSON.stringify({ customEmotions: [] }),
    });

    expect(response.status).toBe(200);
    await expect(response.json()).resolves.toEqual({ customEmotions: [] });
  });

  it("does not allow one account to read another account's custom emotions", async () => {
    const firstCookie = await authenticatedCookie("emotion_first");
    const secondCookie = await authenticatedCookie("emotion_second");

    await SELF.fetch("https://example.com/api/settings/custom-emotions", {
      method: "PUT",
      headers: { Cookie: firstCookie, "Content-Type": "application/json" },
      body: JSON.stringify({ customEmotions: ["Pereza"] }),
    });

    const response = await SELF.fetch("https://example.com/api/settings/custom-emotions", {
      headers: { Cookie: secondCookie },
    });
    await expect(response.json()).resolves.toEqual({ customEmotions: [] });
  });

  it("rejects unsupported methods", async () => {
    const cookie = await authenticatedCookie();
    const response = await SELF.fetch("https://example.com/api/settings/custom-emotions", {
      method: "POST",
      headers: { Cookie: cookie },
    });

    expect(response.status).toBe(405);
    expect(response.headers.get("Allow")).toBe("GET, PUT");
  });
});
