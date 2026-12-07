import type * as React from 'react'
import type { ClientContext } from './types'
import { libraryStyle } from './library-style'

interface MemorySnapshot {
  enabled: boolean
  processing: boolean
  updatedAt: number | null
}

interface ManagementSummary {
  updatedAt: number | null
  revision: string
  sections: Array<{ title: string; text: string; entries: MemoryEntry[] }>
}

interface MemoryEntry {
  key: string
  text: string
  manual: boolean
}

interface MemorySources {
  manual: boolean
  sources: Array<{ id: string; seq: number; excerpt: string | null; timestamp: number | null }>
}

type MemoryEdit = { key: string; revision: string } & (
  { action: 'correct'; text: string } | { action: 'forget' }
)

const summaryUnavailable = '暂时无法读取记忆摘要。'
const libraryFilters = ['全部', '个人背景', '协作偏好', '本机环境'] as const
type LibraryFilter = typeof libraryFilters[number]
type LibraryRow =
  | { id: string; category: string; text: string; entry: MemoryEntry }
  | { id: 'environment'; category: '本机环境'; text: string; environment: string }

function libraryRows(summary: ManagementSummary): LibraryRow[] {
  return summary.sections.flatMap<LibraryRow>(section => {
    if (section.title === '本机环境') {
      return [{ id: 'environment', category: '本机环境', text: '本机开发工具', environment: section.text }]
    }
    return section.entries.map(entry => ({
      id: 'memory:' + entry.key, category: section.title, text: entry.text, entry,
    }))
  })
}

function filterRows(rows: LibraryRow[], category: LibraryFilter, query: string): LibraryRow[] {
  const needle = query.trim().toLowerCase()
  return rows.filter(row => {
    if (category !== '全部' && row.category !== category) return false
    return !needle || [row.category, row.text, 'environment' in row ? row.environment : '']
      .some(text => text.toLowerCase().includes(needle))
  })
}

class StaleMemoryError extends Error {}

async function requestMemory(enabled?: boolean, signal?: AbortSignal): Promise<MemorySnapshot> {
  const response = await fetch(new URL('api/mydsh-memory/settings', document.baseURI), {
    cache: 'no-store',
    signal,
    ...(enabled === undefined ? {} : {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ enabled }),
    }),
  })
  if (!response.ok) throw new Error('读取或保存记忆设置失败。')
  return response.json() as Promise<MemorySnapshot>
}

async function requestManagementSummary(signal?: AbortSignal, edit?: MemoryEdit): Promise<ManagementSummary> {
  const response = await fetch(new URL('api/mydsh-memory/summary', document.baseURI), {
    cache: 'no-store',
    signal,
    ...(edit && { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(edit) }),
  }).catch(() => { throw new Error(summaryUnavailable) })
  if (response.status === 404 && !edit) {
    throw new Error('当前 DSH 后台尚未加载记忆摘要功能。请从系统托盘退出 DSH，再重新打开。')
  }
  if (edit && (response.status === 409 || response.status === 404)) {
    throw new StaleMemoryError('记忆已更新。请重新加载后核对这条记忆，再提交操作。')
  }
  if (!response.ok) {
    const body = await response.json().catch(() => null)
    throw new Error(typeof body?.error === 'string' ? body.error : summaryUnavailable)
  }
  return response.json().catch(() => { throw new Error(summaryUnavailable) }) as Promise<ManagementSummary>
}

async function requestMemorySources(key: string, signal: AbortSignal): Promise<MemorySources> {
  const url = new URL('api/mydsh-memory/summary/sources', document.baseURI)
  url.searchParams.set('key', key)
  const response = await fetch(url, { cache: 'no-store', signal })
  if (!response.ok) throw new Error('暂时无法查看来源。')
  return response.json() as Promise<MemorySources>
}

/**
 * Memory plugin — client half.
 *
 * Runs in the browser as a classic script. `build.mjs` bundles this file as an
 * IIFE and writes it to `lib/client.js`; the page executes it, which registers
 * the factory below with its module loader. The factory is materialized lazily
 * and returns the Cordis plugin object (`inject` + `apply`).
 *
 * Runtime React comes from the factory's `require('react')` — the host page's
 * module table — never from a top-level value import. `import type` is fine:
 * esbuild erases it.
 */
window.__ModuleLoader__.load({
  id: '@mydsh/memory', // must equal package.json "name"
  factory(require) {
    const React = require('react')
    const h = React.createElement
    const actionStyle = {
      padding: '6px 14px', borderRadius: 8, cursor: 'pointer', color: 'inherit',
      border: '1px solid color-mix(in srgb, currentColor 18%, transparent)',
      background: 'color-mix(in srgb, currentColor 7%, transparent)',
    }

    function MemoryIcon({ size = 18 }: { size?: number }): React.ReactElement {
      return h('svg', {
        width: size,
        height: size,
        viewBox: '0 0 24 24',
        fill: 'none',
        stroke: 'currentColor',
        strokeWidth: 1.8,
        strokeLinecap: 'round',
        strokeLinejoin: 'round',
        'aria-hidden': true,
        focusable: false,
      },
        h('path', { d: 'M12 6a3 3 0 0 0-5.7-1.3A3.5 3.5 0 0 0 3.6 9a3.9 3.9 0 0 0 .1 6.2 3.5 3.5 0 0 0 3.4 3.4A2.7 2.7 0 0 0 12 17' }),
        h('path', { d: 'M12 6a3 3 0 0 1 5.7-1.3A3.5 3.5 0 0 1 20.4 9a3.9 3.9 0 0 1-.1 6.2 3.5 3.5 0 0 1-3.4 3.4A2.7 2.7 0 0 1 12 17' }),
        h('path', { d: 'M12 6v11M7.1 8a2.4 2.4 0 0 1 1.6 2.2m6.6 0A2.4 2.4 0 0 1 16.9 8M7 14.7a2.5 2.5 0 0 0 1.6-1.5m6.8 0a2.5 2.5 0 0 0 1.6 1.5' }),
      )
    }

    function SourceDetails({ entryKey }: { entryKey: string }): React.ReactElement {
      const [evidence, setEvidence] = React.useState<MemorySources | null>(null)
      const [error, setError] = React.useState(false)
      React.useEffect(() => {
        const controller = new AbortController()
        requestMemorySources(entryKey, controller.signal).then(
          result => { if (!controller.signal.aborted) setEvidence(result) },
          () => { if (!controller.signal.aborted) setError(true) },
        )
        return () => controller.abort()
      }, [entryKey])

      if (error) return h('p', { role: 'alert' }, '暂时无法查看来源。')
      if (!evidence) return h('p', { role: 'status' }, '正在读取来源…')
      if (evidence.manual) return h('p', null, '这条内容来自你的手动更正。')
      if (!evidence.sources.length) return h('p', null, '这条记忆没有可用的来源记录。')
      return h('ul', { style: { paddingLeft: 20, marginBlock: 8 } },
        evidence.sources.map(({ id, seq, excerpt, timestamp }, index) => h('li', { key: id + ':' + seq + ':' + index },
          h('small', { style: { opacity: 0.8 } },
            '会话 ' + id + ' · 消息 #' + seq + (timestamp ? ' · ' + new Date(timestamp).toLocaleString() : '')),
          excerpt
            ? h('blockquote', { style: { margin: '4px 0 12px', whiteSpace: 'pre-wrap', overflowWrap: 'anywhere' } }, excerpt)
            : h('p', { style: { margin: '4px 0 12px' } }, '该会话或消息已不可用。'),
        )),
      )
    }

    function EntryManagement({ entry, revision, saving, onSaved, onSaving, onReload }: {
      entry: MemoryEntry
      revision: string
      saving: boolean
      onSaved: (summary: ManagementSummary, action: MemoryEdit['action']) => void
      onSaving: (saving: boolean) => void
      onReload: () => void
    }): React.ReactElement {
      const [mode, setMode] = React.useState<'correct' | 'forget' | null>(null)
      const [draft, setDraft] = React.useState('')
      const [draftRevision, setDraftRevision] = React.useState(revision)
      const [error, setError] = React.useState<Error | null>(null)
      const dialog = React.useRef<HTMLDialogElement>(null)

      React.useEffect(() => {
        const modal = dialog.current
        if (!mode || !modal) return
        modal.showModal()
        return () => modal.close()
      }, [mode])

      function open(next: typeof mode) {
        setError(null)
        setDraft(entry.text)
        setDraftRevision(revision)
        setMode(next)
      }

      function cancel() {
        if (error instanceof StaleMemoryError) {
          onReload()
          return
        }
        open(null)
      }

      async function save(action: MemoryEdit['action']) {
        onSaving(true)
        setError(null)
        try {
          const item = { key: entry.key, revision: draftRevision }
          const updated = await requestManagementSummary(undefined, action === 'correct'
            ? { ...item, action, text: draft }
            : { ...item, action })
          onSaved(updated, action)
          setMode(null)
        } catch (failure) {
          setError(failure instanceof Error ? failure : new Error('保存失败，请重试。'))
        } finally {
          onSaving(false)
        }
      }

      const stale = error instanceof StaleMemoryError
      const button = (label: string, onClick: () => void, disabled = saving) =>
        h('button', { type: 'button', style: actionStyle, disabled, onClick }, label)
      return h(React.Fragment, null,
        h('p', null, entry.text, entry.manual ? h('small', { className: 'memory-secondary' }, ' · 手动更正') : null),
        h('section', { className: 'memory-evidence', 'aria-label': '来源' },
          h('h3', null, '来源'),
          entry.manual
            ? h('p', null, '这条内容来自你的手动更正。')
            : h(SourceDetails, { key: revision, entryKey: entry.key }),
        ),
        h('div', { style: { display: 'flex', flexWrap: 'wrap', gap: 8, marginBlock: '12px 8px' } },
          h('button', { type: 'button', style: actionStyle, disabled: saving,
            'aria-expanded': mode === 'correct', onClick: () => open('correct') }, '更正'),
          h('button', { type: 'button', style: actionStyle, disabled: saving,
            'aria-expanded': mode === 'forget', onClick: () => open('forget') }, '忘记此条'),
        ),
        mode ? h('dialog', {
          ref: dialog, className: 'memory-modal', 'aria-labelledby': 'mydsh-memory-modal-title',
          onCancel: (event: React.SyntheticEvent) => { event.preventDefault(); if (!saving) cancel() },
        },
        h('h3', { id: 'mydsh-memory-modal-title' }, mode === 'correct' ? '更正记忆' : '忘记这条记忆？'),
        mode === 'correct' ? h('form', {
          style: { display: 'grid', gap: 8, marginTop: 8 },
          onSubmit: (event: React.FormEvent) => { event.preventDefault(); void save('correct') },
        },
          h('label', null, '更正后的内容',
            h('textarea', {
              value: draft, rows: 3, maxLength: 350, autoFocus: true, required: true, disabled: saving,
              style: { display: 'block', width: '100%', boxSizing: 'border-box', marginTop: 4, padding: 6,
                font: 'inherit', color: 'inherit', background: 'transparent', border: '1px solid var(--memory-line)', borderRadius: 6 },
              onChange: (event: React.ChangeEvent<HTMLTextAreaElement>) => setDraft(event.target.value),
            }),
          ),
          h('div', { style: { display: 'flex', gap: 8 } },
            h('button', { type: 'submit', style: actionStyle, disabled: saving || stale || !draft.trim() || draft.trim() === entry.text }, '保存更正'),
            button('取消', cancel),
          ),
        ) : h('div', null,
          h('p', { style: { marginBottom: 8 } }, entry.text),
          h('p', null, '忘记后，新的会话会停止使用这条记忆。原会话记录仍可查看。'),
          h('div', { style: { display: 'flex', gap: 8, marginTop: 8 } },
            h('button', { type: 'button', style: actionStyle, disabled: saving, autoFocus: true, onClick: cancel }, '取消'),
            button('确认忘记', () => { void save('forget') }, saving || stale),
          ),
        ),
        error ? h('p', { role: 'alert' }, error.message) : null,
        stale ? button('重新加载', onReload) : null,
        ) : null,
      )
    }


    function MemoryLibrary({ updatedAt }: { updatedAt: number | null }): React.ReactElement {
      const [summary, setSummary] = React.useState<ManagementSummary | null>(null)
      const [error, setError] = React.useState('')
      const [notice, setNotice] = React.useState('')
      const [attempt, setAttempt] = React.useState(0)
      const [filter, setFilter] = React.useState<LibraryFilter>('全部')
      const [query, setQuery] = React.useState('')
      const [selectedId, setSelectedId] = React.useState<string>()
      const [saving, setSaving] = React.useState(false)
      const request = React.useRef<AbortController>()
      const search = React.useRef<HTMLInputElement>(null)

      React.useEffect(() => {
        const controller = new AbortController()
        request.current = controller
        requestManagementSummary(controller.signal).then(
          result => {
            if (!controller.signal.aborted) {
              setSummary(result)
              setError('')
            }
          },
          failure => {
            if (!controller.signal.aborted) {
              setError(failure instanceof Error ? failure.message : summaryUnavailable)
            }
          },
        )
        return () => controller.abort()
      }, [attempt, updatedAt])

      function reload() {
        setError('')
        setSummary(null)
        setAttempt(previous => previous + 1)
        window.requestAnimationFrame(() => search.current?.focus({ preventScroll: true }))
      }

      const rows = summary ? libraryRows(summary) : []
      const needle = query.trim().toLowerCase()
      const matches = filterRows(rows, filter, needle)
      const selected = matches.find(row => row.id === selectedId) ?? matches[0]

      function filterResults(category: LibraryFilter, text: string) {
        const remaining = filterRows(rows, category, text)
        setSelectedId((remaining.find(row => row.id === selected?.id) ?? remaining[0])?.id)
        setFilter(category)
        setQuery(text)
      }

      function saved(updated: ManagementSummary, action: MemoryEdit['action']) {
        request.current?.abort()
        setSummary(updated)
        setAttempt(previous => previous + 1)
        setError('')
        setNotice(action === 'correct' ? '已更正这条记忆。' : '已忘记这条记忆。')
        window.requestAnimationFrame(() => search.current?.focus({ preventScroll: true }))
      }

      return h(React.Fragment, null,
        h('header', null,
          h('h2', null, '记忆列表'),
          h('p', { className: 'memory-secondary', style: { marginTop: 4 } }, '按类别浏览，或搜索需要核对的一条记忆。'),
        ),
        h('div', { className: 'memory-toolbar' },
          h('div', { className: 'memory-filters', role: 'group', 'aria-label': '记忆分类' },
            libraryFilters.map(category => h('button', {
              key: category, type: 'button', 'aria-pressed': filter === category,
              disabled: saving,
              onClick: () => filterResults(category, query),
            }, category)),
          ),
          h('input', {
            ref: search, className: 'memory-search', type: 'search', 'aria-label': '搜索记忆',
            placeholder: '搜索记忆…', value: query, readOnly: saving,
            onChange: (event: React.ChangeEvent<HTMLInputElement>) => filterResults(filter, event.currentTarget.value),
          }),
        ),
        notice ? h('p', { role: 'status' }, notice) : null,
        error ? h('div', { role: 'alert' },
          h('p', null, error),
          h('button', { type: 'button', style: actionStyle, onClick: reload, disabled: saving }, '重试'),
        ) : null,
        !summary ? (!error ? h('p', { role: 'status' }, '正在读取记忆…') : null) :
          h('div', { className: 'memory-panels' },
            h('section', { className: 'memory-results', 'aria-label': '搜索结果' },
              h('p', { className: 'memory-result-count memory-secondary', 'aria-live': 'polite' },
                matches.length ? matches.length + ' 个结果' :
                  needle ? '没有匹配的记忆。' : '此分类下暂无记忆。'),
              matches.map(row => h('button', {
                key: row.id, type: 'button', className: 'memory-result',
                'aria-current': selected?.id === row.id, disabled: saving,
                onClick: () => setSelectedId(row.id),
              },
                h('span', { className: 'memory-result-text' }, row.text),
                h('small', { className: 'memory-secondary' }, row.category,
                  'entry' in row && row.entry.manual ? ' · 手动更正' : ''),
              )),
            ),
            h('section', { className: 'memory-detail', 'aria-label': '当前条目' },
              selected ? h(React.Fragment, null,
                h('h3', null, selected.category),
                'entry' in selected ? h(EntryManagement, {
                  key: selected.id + ':' + attempt, entry: selected.entry, revision: summary.revision,
                  saving, onSaved: saved, onSaving: setSaving, onReload: reload,
                }) : h('ul', { style: { margin: 0, paddingInlineStart: 20 } },
                  selected.environment.split('\n').filter(Boolean).map((line, index) =>
                    h('li', { key: index, style: { marginBottom: 6 } }, line)),
                ),
              ) : h('p', { className: 'memory-secondary' }, needle ? '试试其他关键词或分类。' : '暂无条目可查看。'),
            ),
          ),
      )
    }

    function MemoryPage(): React.ReactElement {
      const [snapshot, setSnapshot] = React.useState<MemorySnapshot | null>(null)
      const [readError, setReadError] = React.useState(false)
      const [saveError, setSaveError] = React.useState(false)
      const [saving, setSaving] = React.useState(false)

      React.useEffect(() => {
        if (saving) return
        const controller = new AbortController()
        let loading = false
        async function load() {
          if (loading) return
          loading = true
          try {
            const current = await requestMemory(undefined, controller.signal)
            if (controller.signal.aborted) return
            setSnapshot(current)
            setReadError(false)
          } catch {
            if (!controller.signal.aborted) setReadError(true)
          } finally {
            loading = false
          }
        }
        void load()
        const timer = window.setInterval(() => { void load() }, 2500)
        return () => { controller.abort(); window.clearInterval(timer) }
      }, [saving])

      async function toggle(enabled: boolean) {
        setSaving(true)
        setSaveError(false)
        try {
          setSnapshot(await requestMemory(enabled))
          setReadError(false)
        } catch {
          setSaveError(true)
        } finally {
          setSaving(false)
        }
      }

      return h('section', { className: 'mydsh-memory-library', 'aria-label': '记忆' },
        h('style', null, libraryStyle),
        h(MemoryLibrary, { updatedAt: snapshot?.updatedAt ?? null }),
        h('section', { className: 'memory-setting', 'aria-label': '长期记忆设置' },
          h('label', null,
            h('span', null,
              h('strong', null, '启用长期记忆'),
              h('small', { id: 'mydsh-memory-description', className: 'memory-secondary' },
                '从符合条件的旧会话整理长期信息，并检查本机开发工具。'),
            ),
            h('input', {
              type: 'checkbox', role: 'switch', checked: snapshot?.enabled ?? false, disabled: saving || !snapshot,
              'aria-label': '启用长期记忆', 'aria-describedby': 'mydsh-memory-description',
              onChange: (event: React.ChangeEvent<HTMLInputElement>) => { void toggle(event.currentTarget.checked) },
            }),
          ),
          readError ? h('p', { role: 'alert' }, '暂时无法读取记忆设置。') : null,
          saveError ? h('p', { role: 'alert' }, '保存记忆设置失败，请重试。') : null,
          snapshot?.processing ? h('p', { role: 'status' }, '正在后台整理。') : null,
          snapshot && !snapshot.processing ? h('p', { className: 'memory-secondary' },
            snapshot.updatedAt ? '最近整理 · ' + new Date(snapshot.updatedAt).toLocaleString() : '尚未整理。',
          ) : null,
        ),
      )
    }

    return {
      inject: ['slots'],
      apply(ctx: ClientContext) {
        // Wait for the slot to be declared, then register; the registration is
        // disposed with the plugin.
        ctx.slots.inject('settings.section', () =>
          ctx.slots.register(
            { name: 'settings.section', id: 'memory', order: 60, label: '记忆' },
            MemoryPage,
          ),
        )
        ctx.slots.inject('settings.section.icon', () =>
          ctx.slots.register({ name: 'settings.section.icon', id: 'memory' }, MemoryIcon),
        )
      },
    }
  },
})
