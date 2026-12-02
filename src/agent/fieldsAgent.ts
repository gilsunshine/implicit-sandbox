import Anthropic from "@anthropic-ai/sdk";
import { getApiKey } from "./apiKeyStore";
import { checkAgentCode } from "./codeGuard";
import { SYSTEM_PROMPT } from "./systemPrompt";
import { executePythonCode, lintPythonCode } from "../utils/pyodideRunner";

export const AGENT_MODELS = [
  { id: "claude-opus-5-5", label: "Claude Opus 5.5" },
  { id: "claude-sonnet-5-5", label: "Claude Sonnet 5.5 (cheaper)" },
] as const;
export type AgentModelId = (typeof AGENT_MODELS)[number]["id"];

/** Hard cap on model calls per request so a confused loop can't run up the user's bill. */
const MAX_MODEL_CALLS = 8;
/** Resolution for agent test runs: fast, and enough to tell if a surface exists. */
const TEST_RESOLUTION = 32;
const MAX_CODE_CHARS = 20_000;

export interface Proposal {
  code: string;
  summary: string;
}

export interface AgentCallbacks {
  onText: (delta: string) => void;
  onStatus: (status: string) => void;
  onProposal: (proposal: Proposal) => void;
}

const TOOLS: Anthropic.Beta.BetaTool[] = [
  {
    name: "test_code",
    description:
      "Run a complete Fields program at low resolution without touching the user's editor. " +
      "Returns lint/runtime errors, or statistics about the resulting field so you can check a surface exists.",
    eager_input_streaming: true,
    input_schema: {
      type: "object",
      properties: {
        code: { type: "string", description: "The complete Python program, defining scalar_field(x, y, z)." },
      },
      required: ["code"],
    },
  },
  {
    name: "propose_code",
    description:
      "Show the user a complete replacement for their editor contents. Call once, after test_code succeeds. " +
      "The user decides whether to apply it.",
    eager_input_streaming: true,
    input_schema: {
      type: "object",
      properties: {
        code: { type: "string", description: "The complete Python program." },
        summary: { type: "string", description: "One or two sentences describing the change." },
      },
      required: ["code", "summary"],
    },
  },
];

/** Manual validation: with eager input streaming the API does not validate tool inputs. */
function readCodeInput(input: unknown, needSummary: boolean): { code: string; summary: string } | string {
  if (typeof input !== "object" || input === null) return "Tool input must be an object.";
  const { code, summary } = input as Record<string, unknown>;
  if (typeof code !== "string" || code.trim() === "") return "Missing or empty 'code' string.";
  if (code.length > MAX_CODE_CHARS) return `Code is too long (max ${MAX_CODE_CHARS} characters).`;
  if (needSummary && typeof summary !== "string") return "Missing 'summary' string.";
  return { code, summary: typeof summary === "string" ? summary : "" };
}

async function runTest(code: string): Promise<{ ok: boolean; text: string }> {
  const problems = await checkAgentCode(code);
  if (problems.length) return { ok: false, text: "Rejected by safety check:\n" + problems.join("\n") };

  const lint = await lintPythonCode(code);
  if (lint.length) {
    return { ok: false, text: "Lint errors:\n" + lint.map((e) => `line ${e.line + 1}: ${e.message}`).join("\n") };
  }

  try {
    const data = await executePythonCode(code, TEST_RESOLUTION);
    let min = Infinity, max = -Infinity, inside = 0, nan = 0;
    for (let i = 0; i < data.length; i++) {
      const v = data[i];
      if (Number.isNaN(v)) { nan++; continue; }
      if (v < min) min = v;
      if (v > max) max = v;
      if (v < 0) inside++;
    }
    const insidePct = ((inside / data.length) * 100).toFixed(1);
    const crosses = min < 0 && max > 0;
    return {
      ok: true,
      text:
        `Ran at ${TEST_RESOLUTION}^3. min=${min.toFixed(3)} max=${max.toFixed(3)} ` +
        `inside(<0)=${insidePct}% NaN=${nan}. ` +
        (crosses ? "Field crosses zero: a surface exists." : "WARNING: field does not cross zero, so no surface will render."),
    };
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    // Keep only the tail of the traceback: the user's frame and the error.
    return { ok: false, text: "Runtime error:\n" + msg.split("\n").slice(-8).join("\n") };
  }
}

export class FieldsAgent {
  private messages: Anthropic.Beta.BetaMessageParam[] = [];
  /**
   * When a turn ends on propose_code, its tool_results are held back and sent
   * with the user's next message, so the model learns whether it was applied.
   */
  private pendingResults: Anthropic.Beta.BetaToolResultBlockParam[] = [];
  private proposalResult: Anthropic.Beta.BetaToolResultBlockParam | null = null;
  private abort: AbortController | null = null;

  reset() {
    this.stop();
    this.messages = [];
    this.pendingResults = [];
    this.proposalResult = null;
  }

  stop() {
    this.abort?.abort();
    this.abort = null;
  }

  /** Record what the user did with the last proposal; the model hears about it next turn. */
  resolveProposal(applied: boolean) {
    if (this.proposalResult) {
      this.proposalResult.content = applied
        ? "The user applied this code to the editor."
        : "The user discarded this proposal; their editor is unchanged.";
    }
  }

  async send(userText: string, currentCode: string, model: AgentModelId, cb: AgentCallbacks): Promise<void> {
    const apiKey = getApiKey();
    if (!apiKey) throw new Error("Add your Anthropic API key first.");

    // A fresh client per request, held only in this closure.
    const client = new Anthropic({
      apiKey,
      // The key is the visitor's own and is sent only to api.anthropic.com.
      dangerouslyAllowBrowser: true,
      maxRetries: 2,
      logLevel: "off",
    });

    const userContent: Anthropic.Beta.BetaContentBlockParam[] = [...this.pendingResults];
    this.pendingResults = [];
    this.proposalResult = null;
    userContent.push({
      type: "text",
      text: `<current_editor_code>\n${currentCode}\n</current_editor_code>\n\n${userText}`,
    });
    this.messages.push({ role: "user", content: userContent });

    this.abort = new AbortController();
    const signal = this.abort.signal;
    let jsonRetries = 0;

    try {
      for (let call = 0; call < MAX_MODEL_CALLS; call++) {
        cb.onStatus(call === 0 ? "Thinking…" : "Continuing…");
        const stream = client.beta.messages.stream(
          {
            model,
            max_tokens: 32000,
            system: [{ type: "text", text: SYSTEM_PROMPT, cache_control: { type: "ephemeral" } }],
            tools: TOOLS,
            messages: this.messages,
            output_config: { effort: "medium" },
            // Retry policy declines on another model server-side instead of failing.
            betas: ["server-side-fallback-2026-07-01"],
            fallbacks: "default",
          },
          { signal },
        );
        stream.on("text", (delta) => cb.onText(delta));

        let message: Anthropic.Beta.BetaMessage;
        try {
          message = await stream.finalMessage();
          jsonRetries = 0;
        } catch (err) {
          if (signal.aborted || err instanceof Anthropic.APIError || jsonRetries++ >= 2) throw err;
          continue; // unparseable tool input or dropped connection: re-issue the turn
        }

        if (message.stop_reason === "refusal") {
          this.messages.push({ role: "assistant", content: message.content });
          cb.onText("\n\n(The model declined this request.)");
          return;
        }

        const toolUses = message.content.filter(
          (b): b is Anthropic.Beta.BetaToolUseBlock => b.type === "tool_use",
        );

        if (message.stop_reason === "max_tokens" && toolUses.length) {
          throw new Error("The response was cut off before finishing. Try a smaller request.");
        }

        if (toolUses.length === 0) {
          this.messages.push({ role: "assistant", content: message.content });
          return;
        }

        // Run tools, then append assistant turn + results together so an abort
        // mid-tool never leaves a dangling tool_use in the history.
        const results: Anthropic.Beta.BetaToolResultBlockParam[] = [];
        let proposal: { result: Anthropic.Beta.BetaToolResultBlockParam; data: Proposal } | null = null;

        for (const tu of toolUses) {
          if (tu.name === "test_code") {
            const input = readCodeInput(tu.input, false);
            if (typeof input === "string") {
              results.push({ type: "tool_result", tool_use_id: tu.id, is_error: true, content: input });
              continue;
            }
            cb.onStatus("Testing code in Pyodide…");
            const r = await runTest(input.code);
            results.push({ type: "tool_result", tool_use_id: tu.id, is_error: !r.ok, content: r.text });
          } else if (tu.name === "propose_code" && !proposal) {
            const input = readCodeInput(tu.input, true);
            if (typeof input === "string") {
              results.push({ type: "tool_result", tool_use_id: tu.id, is_error: true, content: input });
              continue;
            }
            const problems = await checkAgentCode(input.code);
            if (problems.length) {
              results.push({
                type: "tool_result", tool_use_id: tu.id, is_error: true,
                content: "Rejected by safety check:\n" + problems.join("\n"),
              });
              continue;
            }
            const result: Anthropic.Beta.BetaToolResultBlockParam = {
              type: "tool_result", tool_use_id: tu.id, content: "Proposal shown to the user.",
            };
            proposal = { result, data: { code: input.code, summary: input.summary } };
          } else {
            results.push({ type: "tool_result", tool_use_id: tu.id, is_error: true, content: `Unknown or repeated tool '${tu.name}'.` });
          }
          if (signal.aborted) throw new DOMException("Aborted", "AbortError");
        }

        this.messages.push({ role: "assistant", content: message.content });

        if (proposal) {
          // End the turn here instead of paying for another model call; the
          // results go out with the user's next message.
          this.pendingResults = [...results, proposal.result];
          this.proposalResult = proposal.result;
          cb.onProposal(proposal.data);
          return;
        }

        this.messages.push({ role: "user", content: results });
      }
      cb.onText(`\n\n(Stopped after ${MAX_MODEL_CALLS} steps to limit cost. Ask again to continue.)`);
    } catch (err) {
      // Roll back to a valid history: drop anything after the last complete turn.
      this.trimDanglingToolUse();
      throw err;
    } finally {
      this.abort = null;
    }
  }

  private trimDanglingToolUse() {
    const last = this.messages[this.messages.length - 1];
    if (last?.role === "assistant" && Array.isArray(last.content) && last.content.some((b) => b.type === "tool_use")) {
      this.messages.pop();
    }
  }
}

export function describeAgentError(err: unknown): string {
  if (err instanceof DOMException && err.name === "AbortError") return "Stopped.";
  if (err instanceof Anthropic.APIUserAbortError) return "Stopped.";
  if (err instanceof Anthropic.AuthenticationError) return "Your API key was rejected. Check it and try again.";
  if (err instanceof Anthropic.PermissionDeniedError) return "Your API key doesn't have access to this model.";
  if (err instanceof Anthropic.RateLimitError) return "Rate limited by the API. Wait a moment and try again.";
  if (err instanceof Anthropic.BadRequestError) return `Request rejected: ${err.message}`;
  if (err instanceof Anthropic.APIConnectionError) return "Couldn't reach api.anthropic.com. Check your connection.";
  if (err instanceof Anthropic.APIError) return `API error ${err.status ?? ""}: ${err.message}`;
  return err instanceof Error ? err.message : String(err);
}
