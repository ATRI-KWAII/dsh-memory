/**
 * Ambient types for the DSH Web Client bundle loader.
 *
 * A client plugin artifact is plain JS loaded by the page; the loader hands the
 * factory a `require` bound to the browser-side module table (react, react-dom,
 * react/jsx-runtime, ...). Keep this file free of imports beyond `export {}`.
 */

export {}

/** Modules the page's module table can serve, typed as the npm packages. */
interface DshModuleTable {
  react: typeof import('react')
  'react-dom': typeof import('react-dom')
  'react-dom/client': typeof import('react-dom/client')
  'react/jsx-runtime': typeof import('react/jsx-runtime')
}

/**
 * `require` inside the loader factory. Known ids give the real module type, so
 * `require('react').createElement` is fully typed; unknown ids still compile
 * but come back as `unknown` (only valid for host extensions).
 */
interface DshRequire {
  <K extends keyof DshModuleTable>(id: K): DshModuleTable[K]
  (id: string): unknown
}

declare global {
  interface Window {
    __ModuleLoader__: {
      load(module: {
        id: string
        factory(require: DshRequire): unknown
      }): void
    }
  }
}
