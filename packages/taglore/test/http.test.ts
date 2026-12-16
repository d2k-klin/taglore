import { afterEach, expect, it, vi } from "vitest";
import { httpProvider } from "../src/providers/http.js";

afterEach(() => vi.unstubAllGlobals());

it.each([
  ["openai", "https://api.openai.com/v1/responses", { output: [{ type: "reasoning" }, { content: [{ type: "output_text", text: "{}" }] }] }],
  ["anthropic", "https://api.anthropic.com/v1/messages", { content: [{ type: "text", text: "{}" }] }],
  ["ollama", "http://127.0.0.1:11434/api/chat", { message: { content: "{}" } }],
] as const)("sends only %s credentials to its endpoint", async (name, url, answer) => {
  const request = vi.fn(async (_url: string, _init: RequestInit) => Response.json(answer));
  vi.stubGlobal("fetch", request);
  expect(await httpProvider(name, "model", "secret").generate("notes")).toEqual({ text: "{}", model: "model" });
  const [target, init] = request.mock.calls[0]!;
  expect(target).toBe(url);
  expect(init.body).toContain("notes");
  const headers = new Headers(init.headers);
  expect(headers.get("authorization")).toBe(name === "openai" ? "Bearer secret" : null);
  expect(headers.get("x-api-key")).toBe(name === "anthropic" ? "secret" : null);
});

it("keeps response payloads out of error logs", async () => {
  vi.stubGlobal("fetch", async () => new Response("sensitive prompt", { status: 429 }));
  await expect(httpProvider("openai", "model", "test").generate("notes")).rejects.toThrow(/^openai returned HTTP 429$/);
  expect(() => httpProvider("ollama")).toThrow("model");
});
