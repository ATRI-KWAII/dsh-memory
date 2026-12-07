/**
 * Build the browser half of the memory plugin.
 *
 * `src/client/index.ts` writes the loader protocol itself:
 *
 *   window.__ModuleLoader__.load({ id, factory })
 *
 * so the artifact is one classic script — bundle it as an IIFE and ship it.
 * React stays external: the factory receives the page's module table as its
 * `require` argument, so React comes from the host page, never from this bundle.
 * (A top-level value import of `react` would emit `require("react")` outside the
 * factory and fail at load time; use `import type` only.)
 */

import { build } from 'esbuild'

/** Host-provided modules; requiring anything else would not resolve in the page. */
const EXTERNAL = ['react', 'react-dom', 'react-dom/client', 'react/jsx-runtime']

await build({
  entryPoints: ['src/client/index.ts'],
  outfile: 'lib/client.js',
  bundle: true,
  format: 'iife',
  platform: 'browser',
  target: 'es2022',
  external: EXTERNAL,
  legalComments: 'none',
  logLevel: 'info',
})
