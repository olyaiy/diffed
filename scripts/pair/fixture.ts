import { settings } from "./protocol";

export const sample =
  "<!doctype html><html><body>npm i -g hookbench<br>hookbench replay evt_42<button onclick=\"this.nextElementSibling.textContent='200 OK'\">Replay event</button><span>Ready</span></body></html>";
export function fixture(invoke: boolean) {
  let first = true;
  return async () => {
    const call = invoke && first;
    first = false;
    const block = call
      ? { type: "tool_use", name: "Skill", id: "toolu_fixture", input: {} }
      : { type: "text", text: "" };
    const delta = call
      ? {
          type: "input_json_delta",
          partial_json: '{"skill":"frontend-design"}',
        }
      : { type: "text_delta", text: sample };
    const events = [
      {
        type: "message_start",
        message: {
          id: call ? "msg_call" : "msg_html",
          type: "message",
          model: settings.model,
          role: "assistant",
          content: [],
          stop_reason: null,
          stop_sequence: null,
          usage: {
            input_tokens: 50,
            output_tokens: 1,
            cache_creation_input_tokens: 0,
            cache_read_input_tokens: 0,
          },
        },
      },
      { type: "content_block_start", index: 0, content_block: block },
      { type: "content_block_delta", index: 0, delta },
      { type: "content_block_stop", index: 0 },
      {
        type: "message_delta",
        delta: {
          stop_reason: call ? "tool_use" : "end_turn",
          stop_sequence: null,
        },
        usage: { output_tokens: 100 },
      },
      { type: "message_stop" },
    ];
    return new Response(
      events
        .map(
          (e) => "event: " + e.type + "\ndata: " + JSON.stringify(e) + "\n\n",
        )
        .join(""),
    );
  };
}
