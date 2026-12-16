import type { AiProvider } from "./types.js";

export type HttpProvider = "openai" | "anthropic" | "ollama";

const endpoints = {
  openai: "https://api.openai.com/v1/responses",
  anthropic: "https://api.anthropic.com/v1/messages",
  ollama: "http://127.0.0.1:11434/api/chat",
};

type Block = { type: string; text?: string };
type Answer = {
  output?: { content?: Block[] }[];
  content?: Block[];
  message?: { content?: string };
};

export function httpProvider(name: HttpProvider, model?: string, key?: string): AiProvider {
  if (!model?.trim()) throw Error(name + " requires an explicit model");
  return {
    name,
    async generate(prompt) {
      const headers: Record<string, string> = { "Content-Type": "application/json" };
      const messages = [{ role: "user", content: prompt }];
      let body: object;
      if (name === "openai") {
        const token = key ?? process.env.OPENAI_API_KEY;
        if (!token) throw Error("Set OPENAI_API_KEY or openai-api-key");
        headers.Authorization = "Bearer " + token;
        body = { model, input: prompt, store: false };
      } else if (name === "anthropic") {
        const token = key ?? process.env.ANTHROPIC_API_KEY;
        if (!token) throw Error("Set ANTHROPIC_API_KEY or anthropic-api-key");
        headers["x-api-key"] = token;
        headers["anthropic-version"] = "2023-06-01";
        body = { model, messages, max_tokens: 8192 };
      } else {
        body = { model, messages, stream: false, format: "json" };
      }
      const res = await fetch(endpoints[name], {
        method: "POST", headers, body: JSON.stringify(body), redirect: "error", signal: AbortSignal.timeout(300000),
      });
      if (!res.ok) throw Error(name + " returned HTTP " + res.status);
      const data = await res.json() as Answer;
      const text = name === "ollama" ? data.message?.content :
        name === "anthropic" ? data.content?.filter(b => b.type === "text").map(b => b.text).join("") :
        data.output?.flatMap(o => o.content ?? []).filter(b => b.type === "output_text").map(b => b.text).join("");
      if (!text?.trim()) throw Error(name + " returned no text");
      return { text, model: model! };
    },
  };
}
