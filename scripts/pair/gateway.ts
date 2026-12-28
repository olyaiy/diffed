import { createServer } from "node:http";
import { randomUUID } from "node:crypto";
import { once } from "node:events";
import { settings, type Attempt } from "./protocol";

export type Transport = (
  body: string,
  signal: AbortSignal,
) => Promise<Response>;
export function anthropic(key: string): Transport {
  return async (body, signal) => {
    const post = (path: string, payload: string) =>
      fetch("https://api.anthropic.com/v1/messages" + path, {
        method: "POST",
        signal,
        redirect: "error",
        body: payload,
        headers: {
          "content-type": "application/json",
          "anthropic-version": "2023-06-01",
          "x-api-key": key,
        },
      });
    const { model, messages, system, tools } = JSON.parse(body);
    const count = await post(
      "/count_tokens",
      JSON.stringify({ model, messages, system, tools }),
    );
    if (!count.ok) throw Error("count failed");
    const { input_tokens: n } = await count.json();
    if (!Number.isSafeInteger(n) || n < 1 || n > settings.maxInput)
      throw Error("input limit");
    return post("", body);
  };
}

// Only this parent holds the real credential. Never relay arbitrary paths, headers or server tools.
export async function gateway(
  send: Transport,
  signal: AbortSignal,
  a: Attempt,
) {
  const token = randomUUID();
  let calls = 0;
  const server = createServer(async (req, res) => {
    try {
      if (
        req.method !== "POST" ||
        req.url?.split("?")[0] !== "/v1/messages" ||
        req.headers["x-api-key"] !== token ||
        signal.aborted ||
        ++calls > settings.maxCalls
      )
        throw Error();
      let body = "";
      for await (const chunk of req.setEncoding("utf8")) {
        body += chunk;
        if (body.length > 150000) throw Error();
      }
      const input = JSON.parse(body);
      // The CLI lists two internal commands at init even with bundled Skills off.
      // Verify the model-facing request independently, including expansion after Skill.
      const expanded = body.includes(
        "Approach this as the design lead at a design studio",
      );
      if (
        expanded !== (a.arm === "treatment" && calls === 2) ||
        !body.includes(a.prompt) ||
        input.tools?.length !== 1 ||
        body.includes("plugin-authoring") ||
        body.includes("doctor:") ||
        body.includes("frontend-design") !== (a.arm === "treatment")
      ) {
        a.issues.push("wire-mismatch");
        throw Error();
      }
      a.requests = calls;
      if (
        input.model !== settings.model ||
        !input.stream ||
        input.tools?.some(
          (t: { type?: string; name: string }) => t.type || t.name !== "Skill",
        )
      )
        throw Error();
      const payload = JSON.stringify({
        model: settings.model,
        messages: input.messages,
        system: input.system,
        tools: input.tools,
        stream: true,
        max_tokens: settings.maxOutput,
      });
      if (signal.aborted) throw Error();
      const upstream = await send(payload, signal);
      if (!upstream.ok || !upstream.body) throw Error();
      res.writeHead(200, { "content-type": "text/event-stream" });
      for await (const chunk of upstream.body as unknown as AsyncIterable<Uint8Array>)
        res.write(chunk);
      res.end();
    } catch {
      if (!res.headersSent) res.writeHead(400);
      res.end();
    }
  });
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  const address = server.address();
  if (!address || typeof address === "string") throw Error();
  return {
    token,
    port: address.port,
    close() {
      server.close();
      server.closeAllConnections();
    },
  };
}
