// Fails the build if anything that looks like an Anthropic API key (or a
// VITE_-exposed secret) is in the source or the built bundle. Fields is
// bring-your-own-key: no key should ever ship with the site.
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";

const ROOTS = ["src", "dist", "index.html", "vite.config.ts"];
const PATTERNS = [
  { name: "Anthropic API key", re: /sk-ant-[A-Za-z0-9_-]{20,}/ },
  { name: "VITE_-exposed secret", re: /VITE_[A-Z0-9_]*(KEY|SECRET|TOKEN)/ },
];

function* walk(path) {
  let st;
  try { st = statSync(path); } catch { return; }
  if (st.isDirectory()) {
    for (const entry of readdirSync(path)) yield* walk(join(path, entry));
  } else if (st.size < 50 * 1024 * 1024) {
    yield path;
  }
}

const hits = [];
for (const root of ROOTS) {
  for (const file of walk(root)) {
    const text = readFileSync(file, "latin1");
    for (const { name, re } of PATTERNS) {
      if (re.test(text)) hits.push(`${file}: ${name}`);
    }
  }
}

// Any .env file next to the project is a red flag for a static BYOK site.
for (const f of readdirSync(".")) {
  if (/^\.env/.test(f)) hits.push(`${f}: .env file present (not needed by Fields; Vite may expose VITE_ vars)`);
}

if (hits.length) {
  console.error("✗ Possible secrets found. Refusing to continue:\n  " + hits.join("\n  "));
  process.exit(1);
}
console.log("✓ No API keys found in source or build output.");
