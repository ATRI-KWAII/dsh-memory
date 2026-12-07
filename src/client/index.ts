import type * as React from 'react'
import type { ClientContext } from './types'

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

    function EntryManagement({ entry, revision, onSaved }: {
      entry: MemoryEntry
      revision: string
      onSaved: (summary: ManagementSummary, message: string) => void
    }): React.ReactElement {
      const [mode, setMode] = React.useState<'source' | 'correct' | 'forget' | null>(null)
      const [draft, setDraft] = React.useState('')
      const [saving, setSaving] = React.useState(false)
      const [error, setError] = React.useState('')

      function open(next: typeof mode) {
        setError('')
        setDraft(entry.text)
        setMode(next)
      }

      async function save(action: MemoryEdit['action']) {
        setSaving(true)
        setError('')
        try {
          const item = { key: entry.key, revision }
          const updated = await requestManagementSummary(undefined, action === 'correct'
            ? { ...item, action, text: draft }
            : { ...item, action })
          setMode(null)
          onSaved(updated, action === 'correct' ? '已更正这条记忆。' : '已忘记这条记忆。')
        } catch (failure) {
          setError(failure instanceof Error ? failure.message : '保存失败，请重试。')
        } finally {
          setSaving(false)
        }
      }

      const button = (label: string, onClick: () => void, disabled = saving) =>
        h('button', { type: 'button', style: actionStyle, disabled, onClick }, label)
      return h('li', { style: { paddingBlock: 10, overflowWrap: 'anywhere' } },
        h('p', { style: { margin: '0 0 8px' } }, entry.text, entry.manual ? h('small', { style: { opacity: 0.7 } }, ' · 手动更正') : null),
        h('div', { style: { display: 'flex', flexWrap: 'wrap', gap: 8 } },
          h('button', {
            type: 'button', style: actionStyle, disabled: saving, 'aria-expanded': mode === 'source',
            onClick: () => open(mode === 'source' ? null : 'source'),
          }, mode === 'source' ? '收起来源' : '查看来源'),
          button('更正', () => open('correct')),
          button('忘记', () => open('forget')),
        ),
        mode === 'source' ? h(SourceDetails, { entryKey: entry.key }) : null,
        mode === 'correct' ? h('form', {
          style: { display: 'grid', gap: 8, marginTop: 8 },
          onSubmit: (event: React.FormEvent) => { event.preventDefault(); void save('correct') },
        },
          h('label', null, '更正后的内容',
            h('textarea', {
              value: draft, rows: 3, maxLength: 350, autoFocus: true, required: true, disabled: saving,
              style: { display: 'block', width: '100%', boxSizing: 'border-box', marginTop: 4, font: 'inherit', color: 'inherit', background: 'transparent' },
              onChange: (event: React.ChangeEvent<HTMLTextAreaElement>) => setDraft(event.target.value),
            }),
          ),
          h('div', { style: { display: 'flex', gap: 8 } },
            h('button', { type: 'submit', style: actionStyle, disabled: saving || !draft.trim() || draft.trim() === entry.text }, '保存更正'),
            button('取消', () => open(null)),
          ),
        ) : null,
        mode === 'forget' ? h('div', null,
          h('p', null, '忘记后，新的会话会停止使用这条记忆。原会话记录仍可查看。'),
          h('div', { style: { display: 'flex', gap: 8 } },
            button('确认忘记', () => { void save('forget') }),
            button('取消', () => open(null)),
          ),
        ) : null,
        error ? h('p', { role: 'alert' }, error) : null,
      )
    }

    function SummaryPage({ onBack }: { onBack: () => void }): React.ReactElement {
      const [summary, setSummary] = React.useState<ManagementSummary | null>(null)
      const [error, setError] = React.useState('')
      const [attempt, setAttempt] = React.useState(0)
      const [notice, setNotice] = React.useState('')
      React.useEffect(() => {
        const controller = new AbortController()
        requestManagementSummary(controller.signal).then(
          item => { if (!controller.signal.aborted) setSummary(item) },
          failure => {
            if (!controller.signal.aborted) setError(failure instanceof Error ? failure.message : summaryUnavailable)
          },
        )
        return () => controller.abort()
      }, [attempt])

      return h('section', { 'aria-label': '记忆摘要', style: { padding: '8px 0', display: 'grid', gap: 20 } },
        h('header', { style: { display: 'grid', gap: 12 } },
          h('button', { type: 'button', style: { ...actionStyle, justifySelf: 'start' }, onClick: onBack, autoFocus: true }, '‹ 返回记忆设置'),
          h('h2', { style: { margin: 0 } }, '记忆摘要'),
          summary?.updatedAt
            ? h('p', { style: { margin: 0, opacity: 0.7 } }, '记忆整理于 ' + new Date(summary.updatedAt).toLocaleString())
            : null,
        ),
        notice ? h('p', { role: 'status', style: { margin: 0 } }, notice) : null,
        error ? h('div', { role: 'alert' },
          h('p', null, error),
          h('button', {
            type: 'button', style: actionStyle,
            onClick: () => { setError(''); setAttempt(value => value + 1) },
          }, '重试'),
        ) : !summary ? h('p', { role: 'status', style: { margin: 0 } }, '正在生成摘要…')
          : !summary.sections.length ? h('p', { style: { margin: 0 } }, '目前还没有已保存的记忆。')
            : summary.sections.map(section => h('section', { key: section.title },
              h('h3', { style: { margin: '0 0 8px' } }, section.title),
              h('p', { style: { margin: 0, lineHeight: 1.7, whiteSpace: 'pre-line', overflowWrap: 'anywhere' } }, section.text),
              section.entries?.length ? h('details', { style: { marginTop: 10 } },
                h('summary', { style: { cursor: 'pointer' } }, '逐条管理'),
                h('ul', { style: { margin: 0, paddingLeft: 20 } },
                  section.entries.map(entry => h(EntryManagement, {
                    key: entry.key, entry, revision: summary.revision,
                    onSaved: (updated, message) => { setSummary(updated); setNotice(message) },
                  })),
                ),
              ) : null,
            )),
      )
    }

    function MemoryPage(): React.ReactElement {
      const [snapshot, setSnapshot] = React.useState<MemorySnapshot | null>(null)
      const [error, setError] = React.useState('')
      const [saving, setSaving] = React.useState(false)
      const [refresh, setRefresh] = React.useState(0)
      const [managing, setManaging] = React.useState(false)
      const manageButton = React.useRef<HTMLButtonElement>(null)
      const restoreFocus = React.useRef(false)
      React.useEffect(() => {
        if (!managing && restoreFocus.current) {
          manageButton.current?.focus()
          restoreFocus.current = false
        }
      }, [managing])
      React.useEffect(() => {
        const controller = new AbortController()
        async function load() {
          try {
            const current = await requestMemory(undefined, controller.signal)
            if (controller.signal.aborted) return
            setSnapshot(current)
            setError('')
          } catch {
            if (!controller.signal.aborted) setError('暂时无法读取记忆设置。')
          }
        }
        void load()
        const timer = window.setInterval(() => { void load() }, 2500)
        return () => { controller.abort(); window.clearInterval(timer) }
      }, [refresh])

      async function toggle(enabled: boolean) {
        setSaving(true)
        try {
          setSnapshot(await requestMemory(enabled))
          setError('')
          setRefresh(previous => previous + 1)
        } catch {
          setError('保存记忆设置失败，请重试。')
        } finally {
          setSaving(false)
        }
      }

      if (managing) return h(SummaryPage, {
        onBack: () => { restoreFocus.current = true; setManaging(false) },
      })

      return h('section', { style: { padding: '8px 0', display: 'grid', gap: 12 } },
        h('label', { style: { display: 'flex', alignItems: 'center', gap: 8 } },
          h('input', {
            type: 'checkbox', checked: snapshot?.enabled ?? false, disabled: saving || !snapshot,
            onChange: (event: React.ChangeEvent<HTMLInputElement>) => { void toggle(event.target.checked) },
          }),
          '启用长期记忆',
        ),
        h('p', { style: { margin: 0 } }, '开启后，新会话会在后台检查本机开发工具，并从符合条件的旧会话里整理个人背景和长期协作偏好。'),
        error ? h('p', { role: 'alert' }, error) : null,
        snapshot?.processing ? h('p', { role: 'status' }, '正在后台整理。') : null,
        snapshot?.updatedAt
          ? h('p', { style: { margin: 0 } }, '最近整理于 ' + new Date(snapshot.updatedAt).toLocaleString())
          : null,
        h('div', {
          style: {
            display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 18, marginTop: 8,
            borderTop: '1px solid color-mix(in srgb, currentColor 16%, transparent)', paddingBlock: 16,
          },
        },
          h('div', null,
            h('h3', { style: { margin: '0 0 6px' } }, '记忆摘要'),
            h('p', { style: { margin: 0, opacity: 0.75 } }, '查看从已保存记忆整理出的概览。'),
          ),
          h('button', { ref: manageButton, style: actionStyle, type: 'button', onClick: () => setManaging(true) }, '管理'),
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
