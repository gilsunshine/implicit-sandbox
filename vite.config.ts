import { defineConfig, type Plugin } from 'vite'
import react from '@vitejs/plugin-react'

/**
 * Content-Security-Policy for the production build (GitHub Pages can't set
 * headers, so it goes in a <meta> tag). Its main job is protecting the
 * visitor's API key: the page may only open connections to Anthropic's API and
 * the CDNs Pyodide needs, so even injected or agent-written code has nowhere
 * to send a key. Not applied in `vite dev`, whose HMR needs inline scripts.
 *
 * If you add a new external service, add its origin here deliberately.
 */
const CSP = [
  "default-src 'self'",
  // Pyodide is loaded from jsDelivr and compiles WebAssembly.
  "script-src 'self' 'wasm-unsafe-eval' https://cdn.jsdelivr.net",
  // Anthropic API (agent), Pyodide packages, and PyPI (micropip installs pyflakes).
  "connect-src 'self' https://api.anthropic.com https://cdn.jsdelivr.net https://pypi.org https://files.pythonhosted.org",
  // React inline styles and CodeMirror's injected <style> tags.
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob:",
  "font-src 'self' data:",
  "worker-src 'self' blob:",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'none'",
].join('; ')

function contentSecurityPolicy(): Plugin {
  return {
    name: 'fields-csp',
    apply: 'build',
    transformIndexHtml: () => [
      { tag: 'meta', attrs: { 'http-equiv': 'Content-Security-Policy', content: CSP }, injectTo: 'head-prepend' },
      { tag: 'meta', attrs: { name: 'referrer', content: 'no-referrer' }, injectTo: 'head-prepend' },
    ],
  }
}

// https://vite.dev/config/
export default defineConfig({
  base: '/implicit-sandbox/',
  plugins: [react(), contentSecurityPolicy()],
})
