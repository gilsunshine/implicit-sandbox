/**
 * Bring-your-own-key storage for the Fields agent.
 *
 * SECURITY MODEL
 * - Fields is a static site with no backend. There is no "owner" key anywhere:
 *   not in the source, not in the build, not in env vars. Every request to the
 *   Anthropic API is made directly from the visitor's browser with the key
 *   *they* typed in, and is billed to *their* account.
 * - The key lives only in this module-scoped variable. It is never written to
 *   localStorage, sessionStorage, cookies, IndexedDB, the URL, or `window`,
 *   so it disappears when the tab is closed or reloaded.
 * - Because it is not on `globalThis`, Python code running in Pyodide cannot
 *   reach it via `import js` (which only exposes the JS global scope).
 * - The production Content-Security-Policy (see vite.config.ts) only allows
 *   network connections to api.anthropic.com and the Pyodide/PyPI CDNs, so
 *   even injected code has nowhere to send it.
 *
 * Never add a default key, a VITE_* env var for a key, or a "remember me"
 * option that persists the key without revisiting this model.
 */

let apiKey: string | null = null;
const listeners = new Set<(hasKey: boolean) => void>();

const KEY_PATTERN = /^sk-ant-[A-Za-z0-9_-]{20,}$/;

export function isPlausibleApiKey(value: string): boolean {
  return KEY_PATTERN.test(value.trim());
}

export function setApiKey(value: string): void {
  const trimmed = value.trim();
  if (!isPlausibleApiKey(trimmed)) {
    throw new Error("That doesn't look like an Anthropic API key (expected it to start with sk-ant-).");
  }
  apiKey = trimmed;
  listeners.forEach((fn) => fn(true));
}

export function clearApiKey(): void {
  apiKey = null;
  listeners.forEach((fn) => fn(false));
}

export function hasApiKey(): boolean {
  return apiKey !== null;
}

/** Internal: only the agent client should call this. */
export function getApiKey(): string | null {
  return apiKey;
}

export function onApiKeyChange(fn: (hasKey: boolean) => void): () => void {
  listeners.add(fn);
  return () => listeners.delete(fn);
}
