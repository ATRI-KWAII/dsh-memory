"use strict";
(() => {
  // src/client/index.ts
  var summaryUnavailable = "\u6682\u65F6\u65E0\u6CD5\u8BFB\u53D6\u8BB0\u5FC6\u6458\u8981\u3002";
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
      function EntryManagement({ entry, revision, onSaved }) {
        const [mode, setMode] = React.useState(null);
        const [draft, setDraft] = React.useState("");
        const [saving, setSaving] = React.useState(false);
        const [error, setError] = React.useState("");
        function open(next) {
          setError("");
          setDraft(entry.text);
          setMode(next);
        }
        async function save(action) {
          setSaving(true);
          setError("");
          try {
            const item = { key: entry.key, revision };
            const updated = await requestManagementSummary(void 0, action === "correct" ? { ...item, action, text: draft } : { ...item, action });
            setMode(null);
            onSaved(updated, action === "correct" ? "\u5DF2\u66F4\u6B63\u8FD9\u6761\u8BB0\u5FC6\u3002" : "\u5DF2\u5FD8\u8BB0\u8FD9\u6761\u8BB0\u5FC6\u3002");
          } catch (failure) {
            setError(failure instanceof Error ? failure.message : "\u4FDD\u5B58\u5931\u8D25\uFF0C\u8BF7\u91CD\u8BD5\u3002");
          } finally {
            setSaving(false);
          }
        }
        const button = (label, onClick, disabled = saving) => h("button", { type: "button", style: actionStyle, disabled, onClick }, label);
        return h(
          "li",
          { style: { paddingBlock: 10, overflowWrap: "anywhere" } },
          h("p", { style: { margin: "0 0 8px" } }, entry.text, entry.manual ? h("small", { style: { opacity: 0.7 } }, " \xB7 \u624B\u52A8\u66F4\u6B63") : null),
          h(
            "div",
            { style: { display: "flex", flexWrap: "wrap", gap: 8 } },
            h("button", {
              type: "button",
              style: actionStyle,
              disabled: saving,
              "aria-expanded": mode === "source",
              onClick: () => open(mode === "source" ? null : "source")
            }, mode === "source" ? "\u6536\u8D77\u6765\u6E90" : "\u67E5\u770B\u6765\u6E90"),
            button("\u66F4\u6B63", () => open("correct")),
            button("\u5FD8\u8BB0", () => open("forget"))
          ),
          mode === "source" ? h(SourceDetails, { entryKey: entry.key }) : null,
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
                style: { display: "block", width: "100%", boxSizing: "border-box", marginTop: 4, font: "inherit", color: "inherit", background: "transparent" },
                onChange: (event) => setDraft(event.target.value)
              })
            ),
            h(
              "div",
              { style: { display: "flex", gap: 8 } },
              h("button", { type: "submit", style: actionStyle, disabled: saving || !draft.trim() || draft.trim() === entry.text }, "\u4FDD\u5B58\u66F4\u6B63"),
              button("\u53D6\u6D88", () => open(null))
            )
          ) : null,
          mode === "forget" ? h(
            "div",
            null,
            h("p", null, "\u5FD8\u8BB0\u540E\uFF0C\u65B0\u7684\u4F1A\u8BDD\u4F1A\u505C\u6B62\u4F7F\u7528\u8FD9\u6761\u8BB0\u5FC6\u3002\u539F\u4F1A\u8BDD\u8BB0\u5F55\u4ECD\u53EF\u67E5\u770B\u3002"),
            h(
              "div",
              { style: { display: "flex", gap: 8 } },
              button("\u786E\u8BA4\u5FD8\u8BB0", () => {
                void save("forget");
              }),
              button("\u53D6\u6D88", () => open(null))
            )
          ) : null,
          error ? h("p", { role: "alert" }, error) : null
        );
      }
      function SummaryPage({ onBack }) {
        const [summary, setSummary] = React.useState(null);
        const [error, setError] = React.useState("");
        const [attempt, setAttempt] = React.useState(0);
        const [notice, setNotice] = React.useState("");
        React.useEffect(() => {
          const controller = new AbortController();
          requestManagementSummary(controller.signal).then(
            (item) => {
              if (!controller.signal.aborted) setSummary(item);
            },
            (failure) => {
              if (!controller.signal.aborted) setError(failure instanceof Error ? failure.message : summaryUnavailable);
            }
          );
          return () => controller.abort();
        }, [attempt]);
        return h(
          "section",
          { "aria-label": "\u8BB0\u5FC6\u6458\u8981", style: { padding: "8px 0", display: "grid", gap: 20 } },
          h(
            "header",
            { style: { display: "grid", gap: 12 } },
            h("button", { type: "button", style: { ...actionStyle, justifySelf: "start" }, onClick: onBack, autoFocus: true }, "\u2039 \u8FD4\u56DE\u8BB0\u5FC6\u8BBE\u7F6E"),
            h("h2", { style: { margin: 0 } }, "\u8BB0\u5FC6\u6458\u8981"),
            summary?.updatedAt ? h("p", { style: { margin: 0, opacity: 0.7 } }, "\u8BB0\u5FC6\u6574\u7406\u4E8E " + new Date(summary.updatedAt).toLocaleString()) : null
          ),
          notice ? h("p", { role: "status", style: { margin: 0 } }, notice) : null,
          error ? h(
            "div",
            { role: "alert" },
            h("p", null, error),
            h("button", {
              type: "button",
              style: actionStyle,
              onClick: () => {
                setError("");
                setAttempt((value) => value + 1);
              }
            }, "\u91CD\u8BD5")
          ) : !summary ? h("p", { role: "status", style: { margin: 0 } }, "\u6B63\u5728\u751F\u6210\u6458\u8981\u2026") : !summary.sections.length ? h("p", { style: { margin: 0 } }, "\u76EE\u524D\u8FD8\u6CA1\u6709\u5DF2\u4FDD\u5B58\u7684\u8BB0\u5FC6\u3002") : summary.sections.map((section) => h(
            "section",
            { key: section.title },
            h("h3", { style: { margin: "0 0 8px" } }, section.title),
            h("p", { style: { margin: 0, lineHeight: 1.7, whiteSpace: "pre-line", overflowWrap: "anywhere" } }, section.text),
            section.entries?.length ? h(
              "details",
              { style: { marginTop: 10 } },
              h("summary", { style: { cursor: "pointer" } }, "\u9010\u6761\u7BA1\u7406"),
              h(
                "ul",
                { style: { margin: 0, paddingLeft: 20 } },
                section.entries.map((entry) => h(EntryManagement, {
                  key: entry.key,
                  entry,
                  revision: summary.revision,
                  onSaved: (updated, message) => {
                    setSummary(updated);
                    setNotice(message);
                  }
                }))
              )
            ) : null
          ))
        );
      }
      function MemoryPage() {
        const [snapshot, setSnapshot] = React.useState(null);
        const [error, setError] = React.useState("");
        const [saving, setSaving] = React.useState(false);
        const [refresh, setRefresh] = React.useState(0);
        const [managing, setManaging] = React.useState(false);
        const manageButton = React.useRef(null);
        const restoreFocus = React.useRef(false);
        React.useEffect(() => {
          if (!managing && restoreFocus.current) {
            manageButton.current?.focus();
            restoreFocus.current = false;
          }
        }, [managing]);
        React.useEffect(() => {
          const controller = new AbortController();
          async function load() {
            try {
              const current = await requestMemory(void 0, controller.signal);
              if (controller.signal.aborted) return;
              setSnapshot(current);
              setError("");
            } catch {
              if (!controller.signal.aborted) setError("\u6682\u65F6\u65E0\u6CD5\u8BFB\u53D6\u8BB0\u5FC6\u8BBE\u7F6E\u3002");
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
        }, [refresh]);
        async function toggle(enabled) {
          setSaving(true);
          try {
            setSnapshot(await requestMemory(enabled));
            setError("");
            setRefresh((previous) => previous + 1);
          } catch {
            setError("\u4FDD\u5B58\u8BB0\u5FC6\u8BBE\u7F6E\u5931\u8D25\uFF0C\u8BF7\u91CD\u8BD5\u3002");
          } finally {
            setSaving(false);
          }
        }
        if (managing) return h(SummaryPage, {
          onBack: () => {
            restoreFocus.current = true;
            setManaging(false);
          }
        });
        return h(
          "section",
          { style: { padding: "8px 0", display: "grid", gap: 12 } },
          h(
            "label",
            { style: { display: "flex", alignItems: "center", gap: 8 } },
            h("input", {
              type: "checkbox",
              checked: snapshot?.enabled ?? false,
              disabled: saving || !snapshot,
              onChange: (event) => {
                void toggle(event.target.checked);
              }
            }),
            "\u542F\u7528\u957F\u671F\u8BB0\u5FC6"
          ),
          h("p", { style: { margin: 0 } }, "\u5F00\u542F\u540E\uFF0C\u65B0\u4F1A\u8BDD\u4F1A\u5728\u540E\u53F0\u68C0\u67E5\u672C\u673A\u5F00\u53D1\u5DE5\u5177\uFF0C\u5E76\u4ECE\u7B26\u5408\u6761\u4EF6\u7684\u65E7\u4F1A\u8BDD\u91CC\u6574\u7406\u4E2A\u4EBA\u80CC\u666F\u548C\u957F\u671F\u534F\u4F5C\u504F\u597D\u3002"),
          error ? h("p", { role: "alert" }, error) : null,
          snapshot?.processing ? h("p", { role: "status" }, "\u6B63\u5728\u540E\u53F0\u6574\u7406\u3002") : null,
          snapshot?.updatedAt ? h("p", { style: { margin: 0 } }, "\u6700\u8FD1\u6574\u7406\u4E8E " + new Date(snapshot.updatedAt).toLocaleString()) : null,
          h(
            "div",
            {
              style: {
                display: "flex",
                alignItems: "center",
                justifyContent: "space-between",
                gap: 18,
                marginTop: 8,
                borderTop: "1px solid color-mix(in srgb, currentColor 16%, transparent)",
                paddingBlock: 16
              }
            },
            h(
              "div",
              null,
              h("h3", { style: { margin: "0 0 6px" } }, "\u8BB0\u5FC6\u6458\u8981"),
              h("p", { style: { margin: 0, opacity: 0.75 } }, "\u67E5\u770B\u4ECE\u5DF2\u4FDD\u5B58\u8BB0\u5FC6\u6574\u7406\u51FA\u7684\u6982\u89C8\u3002")
            ),
            h("button", { ref: manageButton, style: actionStyle, type: "button", onClick: () => setManaging(true) }, "\u7BA1\u7406")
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
