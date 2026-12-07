"use strict";
(() => {
  // src/client/library-style.ts
  var libraryStyle = `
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
`;

  // src/client/index.ts
  var summaryUnavailable = "\u6682\u65F6\u65E0\u6CD5\u8BFB\u53D6\u8BB0\u5FC6\u6458\u8981\u3002";
  var libraryFilters = ["\u5168\u90E8", "\u4E2A\u4EBA\u80CC\u666F", "\u534F\u4F5C\u504F\u597D", "\u672C\u673A\u73AF\u5883"];
  function libraryRows(summary) {
    return summary.sections.flatMap((section) => {
      if (section.title === "\u672C\u673A\u73AF\u5883") {
        return [{ id: "environment", category: "\u672C\u673A\u73AF\u5883", text: "\u672C\u673A\u5F00\u53D1\u5DE5\u5177", environment: section.text }];
      }
      return section.entries.map((entry) => ({
        id: "memory:" + entry.key,
        category: section.title,
        text: entry.text,
        entry
      }));
    });
  }
  function filterRows(rows, category, query) {
    const needle = query.trim().toLowerCase();
    return rows.filter((row) => {
      if (category !== "\u5168\u90E8" && row.category !== category) return false;
      return !needle || [row.category, row.text, "environment" in row ? row.environment : ""].some((text) => text.toLowerCase().includes(needle));
    });
  }
  var StaleMemoryError = class extends Error {
  };
  async function requestMemory(enabled, signal) {
    const response = await fetch(new URL("api/mydsh-memory/settings", document.baseURI), {
      cache: "no-store",
      signal,
      ...enabled === void 0 ? {} : {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ enabled })
      }
    });
    if (!response.ok) throw new Error("\u8BFB\u53D6\u6216\u4FDD\u5B58\u8BB0\u5FC6\u8BBE\u7F6E\u5931\u8D25\u3002");
    return response.json();
  }
  async function requestManagementSummary(signal, edit) {
    const response = await fetch(new URL("api/mydsh-memory/summary", document.baseURI), {
      cache: "no-store",
      signal,
      ...edit && { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(edit) }
    }).catch(() => {
      throw new Error(summaryUnavailable);
    });
    if (response.status === 404 && !edit) {
      throw new Error("\u5F53\u524D DSH \u540E\u53F0\u5C1A\u672A\u52A0\u8F7D\u8BB0\u5FC6\u6458\u8981\u529F\u80FD\u3002\u8BF7\u4ECE\u7CFB\u7EDF\u6258\u76D8\u9000\u51FA DSH\uFF0C\u518D\u91CD\u65B0\u6253\u5F00\u3002");
    }
    if (edit && (response.status === 409 || response.status === 404)) {
      throw new StaleMemoryError("\u8BB0\u5FC6\u5DF2\u66F4\u65B0\u3002\u8BF7\u91CD\u65B0\u52A0\u8F7D\u540E\u6838\u5BF9\u8FD9\u6761\u8BB0\u5FC6\uFF0C\u518D\u63D0\u4EA4\u64CD\u4F5C\u3002");
    }
    if (!response.ok) {
      const body = await response.json().catch(() => null);
      throw new Error(typeof body?.error === "string" ? body.error : summaryUnavailable);
    }
    return response.json().catch(() => {
      throw new Error(summaryUnavailable);
    });
  }
  async function requestMemorySources(key, signal) {
    const url = new URL("api/mydsh-memory/summary/sources", document.baseURI);
    url.searchParams.set("key", key);
    const response = await fetch(url, { cache: "no-store", signal });
    if (!response.ok) throw new Error("\u6682\u65F6\u65E0\u6CD5\u67E5\u770B\u6765\u6E90\u3002");
    return response.json();
  }
  window.__ModuleLoader__.load({
    id: "@mydsh/memory",
    // must equal package.json "name"
    factory(require2) {
      const React = require2("react");
      const h = React.createElement;
      const actionStyle = {
        padding: "6px 14px",
        borderRadius: 8,
        cursor: "pointer",
        color: "inherit",
        border: "1px solid color-mix(in srgb, currentColor 18%, transparent)",
        background: "color-mix(in srgb, currentColor 7%, transparent)"
      };
      function MemoryIcon({ size = 18 }) {
        return h(
          "svg",
          {
            width: size,
            height: size,
            viewBox: "0 0 24 24",
            fill: "none",
            stroke: "currentColor",
            strokeWidth: 1.8,
            strokeLinecap: "round",
            strokeLinejoin: "round",
            "aria-hidden": true,
            focusable: false
          },
          h("path", { d: "M12 6a3 3 0 0 0-5.7-1.3A3.5 3.5 0 0 0 3.6 9a3.9 3.9 0 0 0 .1 6.2 3.5 3.5 0 0 0 3.4 3.4A2.7 2.7 0 0 0 12 17" }),
          h("path", { d: "M12 6a3 3 0 0 1 5.7-1.3A3.5 3.5 0 0 1 20.4 9a3.9 3.9 0 0 1-.1 6.2 3.5 3.5 0 0 1-3.4 3.4A2.7 2.7 0 0 1 12 17" }),
          h("path", { d: "M12 6v11M7.1 8a2.4 2.4 0 0 1 1.6 2.2m6.6 0A2.4 2.4 0 0 1 16.9 8M7 14.7a2.5 2.5 0 0 0 1.6-1.5m6.8 0a2.5 2.5 0 0 0 1.6 1.5" })
        );
      }
      function SourceDetails({ entryKey }) {
        const [evidence, setEvidence] = React.useState(null);
        const [error, setError] = React.useState(false);
        React.useEffect(() => {
          const controller = new AbortController();
          requestMemorySources(entryKey, controller.signal).then(
            (result) => {
              if (!controller.signal.aborted) setEvidence(result);
            },
            () => {
              if (!controller.signal.aborted) setError(true);
            }
          );
          return () => controller.abort();
        }, [entryKey]);
        if (error) return h("p", { role: "alert" }, "\u6682\u65F6\u65E0\u6CD5\u67E5\u770B\u6765\u6E90\u3002");
        if (!evidence) return h("p", { role: "status" }, "\u6B63\u5728\u8BFB\u53D6\u6765\u6E90\u2026");
        if (evidence.manual) return h("p", null, "\u8FD9\u6761\u5185\u5BB9\u6765\u81EA\u4F60\u7684\u624B\u52A8\u66F4\u6B63\u3002");
        if (!evidence.sources.length) return h("p", null, "\u8FD9\u6761\u8BB0\u5FC6\u6CA1\u6709\u53EF\u7528\u7684\u6765\u6E90\u8BB0\u5F55\u3002");
        return h(
          "ul",
          { style: { paddingLeft: 20, marginBlock: 8 } },
          evidence.sources.map(({ id, seq, excerpt, timestamp }, index) => h(
            "li",
            { key: id + ":" + seq + ":" + index },
            h(
              "small",
              { style: { opacity: 0.8 } },
              "\u4F1A\u8BDD " + id + " \xB7 \u6D88\u606F #" + seq + (timestamp ? " \xB7 " + new Date(timestamp).toLocaleString() : "")
            ),
            excerpt ? h("blockquote", { style: { margin: "4px 0 12px", whiteSpace: "pre-wrap", overflowWrap: "anywhere" } }, excerpt) : h("p", { style: { margin: "4px 0 12px" } }, "\u8BE5\u4F1A\u8BDD\u6216\u6D88\u606F\u5DF2\u4E0D\u53EF\u7528\u3002")
          ))
        );
      }
      function EntryManagement({ entry, revision, saving, onSaved, onSaving, onReload }) {
        const [mode, setMode] = React.useState(null);
        const [draft, setDraft] = React.useState("");
        const [draftRevision, setDraftRevision] = React.useState(revision);
        const [error, setError] = React.useState(null);
        const dialog = React.useRef(null);
        React.useEffect(() => {
          const modal = dialog.current;
          if (!mode || !modal) return;
          modal.showModal();
          return () => modal.close();
        }, [mode]);
        function open(next) {
          setError(null);
          setDraft(entry.text);
          setDraftRevision(revision);
          setMode(next);
        }
        function cancel() {
          if (error instanceof StaleMemoryError) {
            onReload();
            return;
          }
          open(null);
        }
        async function save(action) {
          onSaving(true);
          setError(null);
          try {
            const item = { key: entry.key, revision: draftRevision };
            const updated = await requestManagementSummary(void 0, action === "correct" ? { ...item, action, text: draft } : { ...item, action });
            onSaved(updated, action);
            setMode(null);
          } catch (failure) {
            setError(failure instanceof Error ? failure : new Error("\u4FDD\u5B58\u5931\u8D25\uFF0C\u8BF7\u91CD\u8BD5\u3002"));
          } finally {
            onSaving(false);
          }
        }
        const stale = error instanceof StaleMemoryError;
        const button = (label, onClick, disabled = saving) => h("button", { type: "button", style: actionStyle, disabled, onClick }, label);
        return h(
          React.Fragment,
          null,
          h("p", null, entry.text, entry.manual ? h("small", { className: "memory-secondary" }, " \xB7 \u624B\u52A8\u66F4\u6B63") : null),
          h(
            "section",
            { className: "memory-evidence", "aria-label": "\u6765\u6E90" },
            h("h3", null, "\u6765\u6E90"),
            entry.manual ? h("p", null, "\u8FD9\u6761\u5185\u5BB9\u6765\u81EA\u4F60\u7684\u624B\u52A8\u66F4\u6B63\u3002") : h(SourceDetails, { key: revision, entryKey: entry.key })
          ),
          h(
            "div",
            { style: { display: "flex", flexWrap: "wrap", gap: 8, marginBlock: "12px 8px" } },
            h("button", {
              type: "button",
              style: actionStyle,
              disabled: saving,
              "aria-expanded": mode === "correct",
              onClick: () => open("correct")
            }, "\u66F4\u6B63"),
            h("button", {
              type: "button",
              style: actionStyle,
              disabled: saving,
              "aria-expanded": mode === "forget",
              onClick: () => open("forget")
            }, "\u5FD8\u8BB0\u6B64\u6761")
          ),
          mode ? h(
            "dialog",
            {
              ref: dialog,
              className: "memory-modal",
              "aria-labelledby": "mydsh-memory-modal-title",
              onCancel: (event) => {
                event.preventDefault();
                if (!saving) cancel();
              }
            },
            h("h3", { id: "mydsh-memory-modal-title" }, mode === "correct" ? "\u66F4\u6B63\u8BB0\u5FC6" : "\u5FD8\u8BB0\u8FD9\u6761\u8BB0\u5FC6\uFF1F"),
            mode === "correct" ? h(
              "form",
              {
                style: { display: "grid", gap: 8, marginTop: 8 },
                onSubmit: (event) => {
                  event.preventDefault();
                  void save("correct");
                }
              },
              h(
                "label",
                null,
                "\u66F4\u6B63\u540E\u7684\u5185\u5BB9",
                h("textarea", {
                  value: draft,
                  rows: 3,
                  maxLength: 350,
                  autoFocus: true,
                  required: true,
                  disabled: saving,
                  style: {
                    display: "block",
                    width: "100%",
                    boxSizing: "border-box",
                    marginTop: 4,
                    padding: 6,
                    font: "inherit",
                    color: "inherit",
                    background: "transparent",
                    border: "1px solid var(--memory-line)",
                    borderRadius: 6
                  },
                  onChange: (event) => setDraft(event.target.value)
                })
              ),
              h(
                "div",
                { style: { display: "flex", gap: 8 } },
                h("button", { type: "submit", style: actionStyle, disabled: saving || stale || !draft.trim() || draft.trim() === entry.text }, "\u4FDD\u5B58\u66F4\u6B63"),
                button("\u53D6\u6D88", cancel)
              )
            ) : h(
              "div",
              null,
              h("p", { style: { marginBottom: 8 } }, entry.text),
              h("p", null, "\u5FD8\u8BB0\u540E\uFF0C\u65B0\u7684\u4F1A\u8BDD\u4F1A\u505C\u6B62\u4F7F\u7528\u8FD9\u6761\u8BB0\u5FC6\u3002\u539F\u4F1A\u8BDD\u8BB0\u5F55\u4ECD\u53EF\u67E5\u770B\u3002"),
              h(
                "div",
                { style: { display: "flex", gap: 8, marginTop: 8 } },
                h("button", { type: "button", style: actionStyle, disabled: saving, autoFocus: true, onClick: cancel }, "\u53D6\u6D88"),
                button("\u786E\u8BA4\u5FD8\u8BB0", () => {
                  void save("forget");
                }, saving || stale)
              )
            ),
            error ? h("p", { role: "alert" }, error.message) : null,
            stale ? button("\u91CD\u65B0\u52A0\u8F7D", onReload) : null
          ) : null
        );
      }
      function MemoryLibrary({ updatedAt }) {
        const [summary, setSummary] = React.useState(null);
        const [error, setError] = React.useState("");
        const [notice, setNotice] = React.useState("");
        const [attempt, setAttempt] = React.useState(0);
        const [filter, setFilter] = React.useState("\u5168\u90E8");
        const [query, setQuery] = React.useState("");
        const [selectedId, setSelectedId] = React.useState();
        const [saving, setSaving] = React.useState(false);
        const request = React.useRef();
        const search = React.useRef(null);
        React.useEffect(() => {
          const controller = new AbortController();
          request.current = controller;
          requestManagementSummary(controller.signal).then(
            (result) => {
              if (!controller.signal.aborted) {
                setSummary(result);
                setError("");
              }
            },
            (failure) => {
              if (!controller.signal.aborted) {
                setError(failure instanceof Error ? failure.message : summaryUnavailable);
              }
            }
          );
          return () => controller.abort();
        }, [attempt, updatedAt]);
        function reload() {
          setError("");
          setSummary(null);
          setAttempt((previous) => previous + 1);
          window.requestAnimationFrame(() => search.current?.focus({ preventScroll: true }));
        }
        const rows = summary ? libraryRows(summary) : [];
        const needle = query.trim().toLowerCase();
        const matches = filterRows(rows, filter, needle);
        const selected = matches.find((row) => row.id === selectedId) ?? matches[0];
        function filterResults(category, text) {
          const remaining = filterRows(rows, category, text);
          setSelectedId((remaining.find((row) => row.id === selected?.id) ?? remaining[0])?.id);
          setFilter(category);
          setQuery(text);
        }
        function saved(updated, action) {
          request.current?.abort();
          setSummary(updated);
          setAttempt((previous) => previous + 1);
          setError("");
          setNotice(action === "correct" ? "\u5DF2\u66F4\u6B63\u8FD9\u6761\u8BB0\u5FC6\u3002" : "\u5DF2\u5FD8\u8BB0\u8FD9\u6761\u8BB0\u5FC6\u3002");
          window.requestAnimationFrame(() => search.current?.focus({ preventScroll: true }));
        }
        return h(
          React.Fragment,
          null,
          h(
            "header",
            null,
            h("h2", null, "\u8BB0\u5FC6\u5217\u8868"),
            h("p", { className: "memory-secondary", style: { marginTop: 4 } }, "\u6309\u7C7B\u522B\u6D4F\u89C8\uFF0C\u6216\u641C\u7D22\u9700\u8981\u6838\u5BF9\u7684\u4E00\u6761\u8BB0\u5FC6\u3002")
          ),
          h(
            "div",
            { className: "memory-toolbar" },
            h(
              "div",
              { className: "memory-filters", role: "group", "aria-label": "\u8BB0\u5FC6\u5206\u7C7B" },
              libraryFilters.map((category) => h("button", {
                key: category,
                type: "button",
                "aria-pressed": filter === category,
                disabled: saving,
                onClick: () => filterResults(category, query)
              }, category))
            ),
            h("input", {
              ref: search,
              className: "memory-search",
              type: "search",
              "aria-label": "\u641C\u7D22\u8BB0\u5FC6",
              placeholder: "\u641C\u7D22\u8BB0\u5FC6\u2026",
              value: query,
              readOnly: saving,
              onChange: (event) => filterResults(filter, event.currentTarget.value)
            })
          ),
          notice ? h("p", { role: "status" }, notice) : null,
          error ? h(
            "div",
            { role: "alert" },
            h("p", null, error),
            h("button", { type: "button", style: actionStyle, onClick: reload, disabled: saving }, "\u91CD\u8BD5")
          ) : null,
          !summary ? !error ? h("p", { role: "status" }, "\u6B63\u5728\u8BFB\u53D6\u8BB0\u5FC6\u2026") : null : h(
            "div",
            { className: "memory-panels" },
            h(
              "section",
              { className: "memory-results", "aria-label": "\u641C\u7D22\u7ED3\u679C" },
              h(
                "p",
                { className: "memory-result-count memory-secondary", "aria-live": "polite" },
                matches.length ? matches.length + " \u4E2A\u7ED3\u679C" : needle ? "\u6CA1\u6709\u5339\u914D\u7684\u8BB0\u5FC6\u3002" : "\u6B64\u5206\u7C7B\u4E0B\u6682\u65E0\u8BB0\u5FC6\u3002"
              ),
              matches.map((row) => h(
                "button",
                {
                  key: row.id,
                  type: "button",
                  className: "memory-result",
                  "aria-current": selected?.id === row.id,
                  disabled: saving,
                  onClick: () => setSelectedId(row.id)
                },
                h("span", { className: "memory-result-text" }, row.text),
                h(
                  "small",
                  { className: "memory-secondary" },
                  row.category,
                  "entry" in row && row.entry.manual ? " \xB7 \u624B\u52A8\u66F4\u6B63" : ""
                )
              ))
            ),
            h(
              "section",
              { className: "memory-detail", "aria-label": "\u5F53\u524D\u6761\u76EE" },
              selected ? h(
                React.Fragment,
                null,
                h("h3", null, selected.category),
                "entry" in selected ? h(EntryManagement, {
                  key: selected.id + ":" + attempt,
                  entry: selected.entry,
                  revision: summary.revision,
                  saving,
                  onSaved: saved,
                  onSaving: setSaving,
                  onReload: reload
                }) : h(
                  "ul",
                  { style: { margin: 0, paddingInlineStart: 20 } },
                  selected.environment.split("\n").filter(Boolean).map((line, index) => h("li", { key: index, style: { marginBottom: 6 } }, line))
                )
              ) : h("p", { className: "memory-secondary" }, needle ? "\u8BD5\u8BD5\u5176\u4ED6\u5173\u952E\u8BCD\u6216\u5206\u7C7B\u3002" : "\u6682\u65E0\u6761\u76EE\u53EF\u67E5\u770B\u3002")
            )
          )
        );
      }
      function MemoryPage() {
        const [snapshot, setSnapshot] = React.useState(null);
        const [readError, setReadError] = React.useState(false);
        const [saveError, setSaveError] = React.useState(false);
        const [saving, setSaving] = React.useState(false);
        React.useEffect(() => {
          if (saving) return;
          const controller = new AbortController();
          let loading = false;
          async function load() {
            if (loading) return;
            loading = true;
            try {
              const current = await requestMemory(void 0, controller.signal);
              if (controller.signal.aborted) return;
              setSnapshot(current);
              setReadError(false);
            } catch {
              if (!controller.signal.aborted) setReadError(true);
            } finally {
              loading = false;
            }
          }
          void load();
          const timer = window.setInterval(() => {
            void load();
          }, 2500);
          return () => {
            controller.abort();
            window.clearInterval(timer);
          };
        }, [saving]);
        async function toggle(enabled) {
          setSaving(true);
          setSaveError(false);
          try {
            setSnapshot(await requestMemory(enabled));
            setReadError(false);
          } catch {
            setSaveError(true);
          } finally {
            setSaving(false);
          }
        }
        return h(
          "section",
          { className: "mydsh-memory-library", "aria-label": "\u8BB0\u5FC6" },
          h("style", null, libraryStyle),
          h(MemoryLibrary, { updatedAt: snapshot?.updatedAt ?? null }),
          h(
            "section",
            { className: "memory-setting", "aria-label": "\u957F\u671F\u8BB0\u5FC6\u8BBE\u7F6E" },
            h(
              "label",
              null,
              h(
                "span",
                null,
                h("strong", null, "\u542F\u7528\u957F\u671F\u8BB0\u5FC6"),
                h(
                  "small",
                  { id: "mydsh-memory-description", className: "memory-secondary" },
                  "\u4ECE\u7B26\u5408\u6761\u4EF6\u7684\u65E7\u4F1A\u8BDD\u6574\u7406\u957F\u671F\u4FE1\u606F\uFF0C\u5E76\u68C0\u67E5\u672C\u673A\u5F00\u53D1\u5DE5\u5177\u3002"
                )
              ),
              h("input", {
                type: "checkbox",
                role: "switch",
                checked: snapshot?.enabled ?? false,
                disabled: saving || !snapshot,
                "aria-label": "\u542F\u7528\u957F\u671F\u8BB0\u5FC6",
                "aria-describedby": "mydsh-memory-description",
                onChange: (event) => {
                  void toggle(event.currentTarget.checked);
                }
              })
            ),
            readError ? h("p", { role: "alert" }, "\u6682\u65F6\u65E0\u6CD5\u8BFB\u53D6\u8BB0\u5FC6\u8BBE\u7F6E\u3002") : null,
            saveError ? h("p", { role: "alert" }, "\u4FDD\u5B58\u8BB0\u5FC6\u8BBE\u7F6E\u5931\u8D25\uFF0C\u8BF7\u91CD\u8BD5\u3002") : null,
            snapshot?.processing ? h("p", { role: "status" }, "\u6B63\u5728\u540E\u53F0\u6574\u7406\u3002") : null,
            snapshot && !snapshot.processing ? h(
              "p",
              { className: "memory-secondary" },
              snapshot.updatedAt ? "\u6700\u8FD1\u6574\u7406 \xB7 " + new Date(snapshot.updatedAt).toLocaleString() : "\u5C1A\u672A\u6574\u7406\u3002"
            ) : null
          )
        );
      }
      return {
        inject: ["slots"],
        apply(ctx) {
          ctx.slots.inject(
            "settings.section",
            () => ctx.slots.register(
              { name: "settings.section", id: "memory", order: 60, label: "\u8BB0\u5FC6" },
              MemoryPage
            )
          );
          ctx.slots.inject(
            "settings.section.icon",
            () => ctx.slots.register({ name: "settings.section.icon", id: "memory" }, MemoryIcon)
          );
        }
      };
    }
  });
})();
