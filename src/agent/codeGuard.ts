import { initPyodide } from "../utils/pyodideRunner";

/**
 * Static safety check for Python written by the agent, run BEFORE the code is
 * executed in Pyodide (for testing) or placed in the editor.
 *
 * Fields code only needs numpy + math and the built-in SDF library, so we
 * allowlist imports and reject the usual sandbox-escape primitives:
 *  - `import js` / `pyodide` / `micropip` etc. (bridge to the browser + network)
 *  - eval/exec/compile/open/__import__/getattr/... (dynamic escapes)
 *  - any dunder name or attribute (e.g. `().__class__.__subclasses__()`)
 *  - `while` loops (Pyodide runs on the main thread; a hang freezes the tab)
 *  - numpy file I/O helpers
 *
 * This is defense-in-depth, not the only protection: the API key is not
 * reachable from Python, and the production CSP blocks unknown hosts.
 */

const GUARD_SOURCE = `
import ast

ALLOWED_MODULES = {"numpy", "math"}
BANNED_NAMES = {
    "eval", "exec", "compile", "open", "__import__", "globals", "locals",
    "vars", "getattr", "setattr", "delattr", "input", "breakpoint", "help",
    "memoryview", "type", "object", "super", "exit", "quit", "dir",
}
BANNED_ATTRS = {
    "load", "save", "savez", "savez_compressed", "fromfile", "tofile",
    "loadtxt", "savetxt", "genfromtxt", "memmap", "ctypeslib", "DataSource",
    "f_globals", "f_locals", "gi_frame", "cr_frame", "tb_frame",
}

def check(src):
    problems = []
    try:
        tree = ast.parse(src)
    except SyntaxError as e:
        return [f"SyntaxError line {e.lineno}: {e.msg}"]

    has_scalar_field = False
    for node in ast.walk(tree):
        line = getattr(node, "lineno", "?")
        if isinstance(node, ast.Import):
            for alias in node.names:
                if alias.name.split(".")[0] not in ALLOWED_MODULES:
                    problems.append(f"line {line}: import of '{alias.name}' is not allowed (only numpy and math)")
        elif isinstance(node, ast.ImportFrom):
            mod = (node.module or "").split(".")[0]
            if node.level or mod not in ALLOWED_MODULES:
                problems.append(f"line {line}: import from '{node.module}' is not allowed (only numpy and math)")
        elif isinstance(node, ast.Name):
            if node.id in BANNED_NAMES:
                problems.append(f"line {line}: use of '{node.id}' is not allowed")
            elif node.id.startswith("__"):
                problems.append(f"line {line}: dunder names are not allowed ('{node.id}')")
        elif isinstance(node, ast.Attribute):
            if node.attr.startswith("__") or node.attr.startswith("_"):
                problems.append(f"line {line}: private/dunder attribute access is not allowed ('.{node.attr}')")
            elif node.attr in BANNED_ATTRS:
                problems.append(f"line {line}: '.{node.attr}' is not allowed")
        elif isinstance(node, (ast.While, ast.AsyncFunctionDef, ast.Await, ast.Global, ast.Nonlocal)):
            problems.append(f"line {line}: '{type(node).__name__}' statements are not allowed")
        elif isinstance(node, ast.FunctionDef) and node.name == "scalar_field":
            has_scalar_field = True

    if not has_scalar_field:
        problems.append("code must define scalar_field(x, y, z)")
    return problems

result = check(source)
`;

export async function checkAgentCode(code: string): Promise<string[]> {
  const pyodide = await initPyodide();
  // Fresh, isolated namespace: the code is passed as data (never spliced into
  // Python source), and the guard can't be influenced by the user's globals.
  const ns = pyodide.globals.get("dict")();
  try {
    ns.set("source", code);
    pyodide.runPython(GUARD_SOURCE, { globals: ns });
    const result = ns.get("result");
    const problems: string[] = result.toJs();
    result.destroy?.();
    return problems;
  } finally {
    ns.destroy();
  }
}
