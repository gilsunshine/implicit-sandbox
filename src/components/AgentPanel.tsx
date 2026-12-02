import { useEffect, useRef, useState } from "react";
import { clearApiKey, hasApiKey, onApiKeyChange, setApiKey } from "../agent/apiKeyStore";
import { AGENT_MODELS, AgentModelId, FieldsAgent, Proposal, describeAgentError } from "../agent/fieldsAgent";
import "../styling/AgentPanel.css";

interface AgentPanelProps {
  getCode: () => string;
  applyCode: (code: string) => void;
  onClose: () => void;
}

interface Turn {
  role: "user" | "assistant" | "error";
  text: string;
}

const AgentPanel = ({ getCode, applyCode, onClose }: AgentPanelProps) => {
  const agentRef = useRef(new FieldsAgent());
  const [keyPresent, setKeyPresent] = useState(hasApiKey());
  const [keyDraft, setKeyDraft] = useState("");
  const [keyError, setKeyError] = useState<string | null>(null);
  const [model, setModel] = useState<AgentModelId>(AGENT_MODELS[0].id);
  const [prompt, setPrompt] = useState("");
  const [turns, setTurns] = useState<Turn[]>([]);
  const [status, setStatus] = useState<string | null>(null);
  const [proposal, setProposal] = useState<Proposal | null>(null);
  const transcriptRef = useRef<HTMLDivElement>(null);

  useEffect(() => onApiKeyChange(setKeyPresent), []);
  useEffect(() => () => agentRef.current.stop(), []);
  useEffect(() => {
    transcriptRef.current?.scrollTo({ top: transcriptRef.current.scrollHeight });
  }, [turns, proposal, status]);

  const busy = status !== null;

  const submitKey = (e: React.FormEvent) => {
    e.preventDefault();
    try {
      setApiKey(keyDraft);
      setKeyError(null);
    } catch (err) {
      setKeyError((err as Error).message);
    } finally {
      // Don't leave the key sitting in React state any longer than needed.
      setKeyDraft("");
    }
  };

  const forgetKey = () => {
    agentRef.current.reset();
    clearApiKey();
    setTurns([]);
    setProposal(null);
  };

  const send = async () => {
    const text = prompt.trim();
    if (!text || busy) return;
    if (proposal) {
      agentRef.current.resolveProposal(false);
      setProposal(null);
    }
    setPrompt("");
    setTurns((t) => [...t, { role: "user", text }, { role: "assistant", text: "" }]);

    const appendText = (delta: string) =>
      setTurns((t) => {
        const last = t[t.length - 1];
        return [...t.slice(0, -1), { ...last, text: last.text + delta }];
      });

    try {
      await agentRef.current.send(text, getCode(), model, {
        onText: appendText,
        onStatus: setStatus,
        onProposal: setProposal,
      });
    } catch (err) {
      setTurns((t) => [...t, { role: "error", text: describeAgentError(err) }]);
    } finally {
      setStatus(null);
      setTurns((t) => t.filter((turn) => !(turn.role === "assistant" && turn.text === "")));
    }
  };

  const decide = (apply: boolean) => {
    if (!proposal) return;
    agentRef.current.resolveProposal(apply);
    if (apply) applyCode(proposal.code);
    setTurns((t) => [...t, { role: "assistant", text: apply ? "✓ Applied to editor (⌘/Ctrl+Z to undo)." : "Discarded." }]);
    setProposal(null);
  };

  return (
    <div className="agent-panel">
      <div className="agent-header">
        <span className="agent-title">Agent</span>
        <button className="agent-close" onClick={onClose} aria-label="Close agent panel">×</button>
      </div>

      {!keyPresent ? (
        <form className="agent-key-form" onSubmit={submitKey}>
          <label htmlFor="agent-key">Anthropic API key</label>
          <input
            id="agent-key"
            type="password"
            autoComplete="off"
            spellCheck={false}
            placeholder="sk-ant-…"
            value={keyDraft}
            onChange={(e) => setKeyDraft(e.target.value)}
          />
          {keyError && <div className="agent-key-error">{keyError}</div>}
          <button type="submit" disabled={!keyDraft.trim()}>Use key</button>
          <p className="agent-note">
            Your key stays in this tab's memory and is sent only to api.anthropic.com. It is never saved, and it's
            forgotten when you reload. Usage is billed to your own Anthropic account.
          </p>
        </form>
      ) : (
        <>
          <div className="agent-toolbar">
            <select value={model} onChange={(e) => setModel(e.target.value as AgentModelId)} disabled={busy}>
              {AGENT_MODELS.map((m) => <option key={m.id} value={m.id}>{m.label}</option>)}
            </select>
            <button onClick={() => { agentRef.current.reset(); setTurns([]); setProposal(null); }} disabled={busy}>
              New chat
            </button>
            <button onClick={forgetKey}>Forget key</button>
          </div>

          <div className="agent-transcript" ref={transcriptRef}>
            {turns.length === 0 && (
              <p className="agent-empty">
                Describe a shape or a change. e.g. "a twisted torus with a gyroid infill" or "make the box hollow".
                The agent tests its code before proposing it, and nothing changes until you click Apply.
              </p>
            )}
            {turns.map((t, i) => (
              <div key={i} className={`agent-turn agent-${t.role}`}>{t.text}</div>
            ))}
            {proposal && (
              <div className="agent-proposal">
                <div className="agent-proposal-summary">{proposal.summary || "Proposed code"}</div>
                <pre>{proposal.code}</pre>
                <div className="agent-proposal-actions">
                  <button className="agent-apply" onClick={() => decide(true)}>Apply & evaluate</button>
                  <button onClick={() => decide(false)}>Discard</button>
                </div>
              </div>
            )}
            {status && <div className="agent-status">{status}</div>}
          </div>

          <div className="agent-input">
            <textarea
              value={prompt}
              placeholder="Ask the agent…"
              rows={3}
              onChange={(e) => setPrompt(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); send(); }
              }}
            />
            {busy ? (
              <button onClick={() => agentRef.current.stop()}>Stop</button>
            ) : (
              <button className="agent-send" onClick={send} disabled={!prompt.trim()}>Send</button>
            )}
          </div>
        </>
      )}
    </div>
  );
};

export default AgentPanel;
