export const libraryStyle = `
.mydsh-memory-library {
  --memory-line: color-mix(in srgb, currentColor 17%, transparent);
  --memory-soft: color-mix(in srgb, currentColor 5%, transparent);
  --memory-active: color-mix(in srgb, currentColor 12%, transparent);
  container-type: inline-size;
  padding-block: 8px;
  min-width: 0;
  display: grid;
  gap: 16px;
}
.mydsh-memory-library h2, .mydsh-memory-library h3, .mydsh-memory-library p { margin: 0; }
.mydsh-memory-library h2 { font-size: 1.5em; line-height: 1.25; }
.mydsh-memory-library h3 { font-size: 1em; }
.mydsh-memory-library .memory-secondary { opacity: .78; }
.mydsh-memory-library .memory-toolbar {
  display: flex; flex-wrap: wrap; justify-content: space-between; align-items: center; gap: 8px;
}
.mydsh-memory-library .memory-filters { display: flex; flex-wrap: wrap; gap: 4px; }
.mydsh-memory-library .memory-filters button {
  background: transparent; border: 1px solid transparent; border-radius: 6px;
  color: inherit; font: inherit; padding: 5px 8px; cursor: pointer;
}
.mydsh-memory-library .memory-filters button[aria-pressed=true] {
  background: var(--memory-active); border-color: var(--memory-line);
}
.mydsh-memory-library .memory-search {
  min-width: 0; width: min(100%, 14em); padding: 6px 9px; border-radius: 6px;
  border: 1px solid var(--memory-line); background: var(--memory-soft); color: inherit; font: inherit;
}
.mydsh-memory-library .memory-panels {
  display: grid; grid-template-columns: minmax(0, 5fr) minmax(0, 6fr);
  border: 1px solid var(--memory-line); border-radius: 8px;
}
.mydsh-memory-library .memory-results {
  min-width: 0; max-height: 26em; overflow: auto; border-inline-end: 1px solid var(--memory-line);
}
.mydsh-memory-library .memory-result-count { padding: 7px 12px; font-size: .85em; }
.mydsh-memory-library .memory-result {
  width: 100%; min-width: 0; display: block; padding: 9px 12px;
  text-align: start; font: inherit; color: inherit; cursor: pointer;
  border: 0; border-top: 1px solid var(--memory-line); background: transparent;
}
.mydsh-memory-library .memory-filters button:hover,
.mydsh-memory-library .memory-result:hover { background: var(--memory-soft); }
.mydsh-memory-library .memory-result[aria-current=true] {
  background: var(--memory-active); box-shadow: inset 3px 0 color-mix(in srgb, currentColor 55%, transparent);
}
.mydsh-memory-library .memory-result:focus-visible { outline: 2px solid currentColor; outline-offset: -3px; }
.mydsh-memory-library .memory-result-text {
  display: block; overflow: hidden; white-space: nowrap; text-overflow: ellipsis;
}
.mydsh-memory-library .memory-result small { display: block; margin-top: 2px; }
.mydsh-memory-library .memory-detail { min-width: 0; min-height: 14em; padding: 13px 15px; overflow-wrap: anywhere; }
.mydsh-memory-library .memory-detail h3 { margin-bottom: 8px; }
.mydsh-memory-library .memory-evidence {
  margin-top: 14px; border-top: 1px solid var(--memory-line); padding-top: 10px;
}
.mydsh-memory-library .memory-modal {
  box-sizing: border-box; width: min(34em, calc(100% - 28px)); color: CanvasText; background: Canvas;
  border: 1px solid var(--memory-line); border-radius: 8px; padding: 16px; overflow-wrap: anywhere;
}
.mydsh-memory-library .memory-modal::backdrop { background: rgb(0 0 0 / .55); }
.mydsh-memory-library .memory-setting {
  padding: 12px 14px; border: 1px solid var(--memory-line); border-radius: 8px; display: grid; gap: 8px;
}
.mydsh-memory-library .memory-setting label { display: flex; justify-content: space-between; align-items: start; gap: 12px; cursor: pointer; }
.mydsh-memory-library .memory-setting label span { display: grid; gap: 4px; }
.mydsh-memory-library .memory-setting input {
  appearance: none; box-sizing: border-box; flex: none; cursor: pointer; margin: 0;
  width: 38px; height: 22px; padding: 2px; border: 1px solid currentColor;
  border-radius: 11px; color: inherit; background: var(--memory-soft);
}
.mydsh-memory-library .memory-setting input::before {
  content: ""; display: block; width: 16px; height: 16px; border-radius: 50%;
  background: currentColor; opacity: .72;
}
.mydsh-memory-library .memory-setting input:checked { background: var(--memory-active); }
.mydsh-memory-library .memory-setting input:checked::before { transform: translateX(16px); opacity: 1; }
.mydsh-memory-library button:disabled, .mydsh-memory-library input:disabled { cursor: default; opacity: .6; }
@container (max-width: 525px) {
  .mydsh-memory-library .memory-panels { grid-template-columns: minmax(0, 1fr); }
  .mydsh-memory-library .memory-results { max-height: 15em; border-inline-end: 0; border-bottom: 1px solid var(--memory-line); }
  .mydsh-memory-library .memory-detail { min-height: 0; }
  .mydsh-memory-library .memory-search { width: 100%; }
}
`
