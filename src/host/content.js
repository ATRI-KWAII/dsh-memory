import { execFile } from 'node:child_process'
import { stat } from 'node:fs/promises'
import { homedir } from 'node:os'
import { delimiter, resolve } from 'node:path'
import { promisify, stripVTControlCharacters } from 'node:util'

const exec = promisify(execFile)
export const CATEGORIES = ['profile', 'preference']
const TOOLS = {
  java: ['-version'],
  mvn: ['--version'],
  python: ['--version'],
  node: ['--version'],
  git: ['--version'],
}

export function clean(value, limit = 350) {
  if (typeof value !== 'string') return ''
  return value
    .replace(/(?:-----BEGIN [^-]+ KEY-----)[\s\S]*?(?:-----END [^-]+ KEY-----)/gi, '[REDACTED]')
    .replace(/\b(?:sk-[a-z0-9_-]{12,}|gh[pousr]_[a-z0-9_]{12,}|github_pat_[a-z0-9_]{12,}|AKIA[A-Z0-9]{16})\b/gi, '[REDACTED]')
    .replace(/\b((?:api[_ -]?key|access[_ -]?token|token|password|secret|authorization|密码|密钥)\s*[:=]\s*)(?:Bearer\s+)?(?:"[^"]*"|'[^']*'|[^\s,;]+)/gi, '$1[REDACTED]')
    .replace(/[\x00-\x08\x0b-\x1f\x7f]/g, ' ')
    .trim().slice(0, limit)
}

export function validKey(key) {
  return typeof key === 'string' && /^[a-z][a-z0-9_-]{0,63}$/.test(key) && !['constructor', 'prototype'].includes(key)
}

function parseObject(input) {
  const value = JSON.parse(input.trim().replace(/^```(?:json)?\s*|\s*```$/g, ''))
  if (!value || typeof value !== 'object' || !Array.isArray(value.facts)) {
    throw new Error('Expected a JSON object with a facts array')
  }
  return value.facts
}

export function collectUserMessages(events) {
  const messages = []
  let bytes = 0
  for (let index = events.length - 1; index >= 0; index -= 1) {
    const event = events[index]
    if (event.type !== 'user/message' || event.data?.source?.kind !== 'user') continue
    const text = clean(event.data.content?.filter(block => block.type === 'text').map(block => block.text).join('\n'), 6_000)
    bytes += Buffer.byteLength(text)
    if (bytes > 60_000) break
    if (text) messages.push({ seq: event.seq, text })
  }
  return messages.reverse()
}

const CLAUSE_BREAK = /[。！？!?；;，,\n]/u
const TEMPORARY_SCOPE = /这(?:次|一(?:次|轮|条|回)|个(?:回答|回复|会话|任务))|本(?:次|轮|条)|\b(?:for now|just this once|this (?:time|turn|answer|response|reply|session|chat|message|task)|(?:right|just) now)\b/iu
const TEMPORARY_PREFIX = /^(?:(?:仅限|只在)?(?:这(?:次|一轮|一条|一回)|本(?:次|轮|条))(?:的?(?:回答|回复|会话|对话|任务))?(?:中|里)?|(?:just )?for this (?:turn|answer|response|reply|session|chat|message|task)|for now)$/iu

function durableQuote(value, message) {
  if (typeof value !== 'string') return ''
  const quote = value.trim()
  if (!quote || quote.length > 500) return ''
  const offset = message.indexOf(quote)
  if (offset < 0) return ''

  // Check the surrounding clause as well as the quote, including a scope such as “这次回答，”.
  const leadingClauses = message.slice(0, offset).split(CLAUSE_BREAK)
  const trailing = message.slice(offset + quote.length).split(CLAUSE_BREAK, 1)[0]
  const clause = leadingClauses.at(-1) + quote + trailing
  const previousClause = leadingClauses.at(-2)?.trim() ?? ''
  return TEMPORARY_SCOPE.test(clause) || TEMPORARY_PREFIX.test(previousClause) ? '' : quote
}

export function parseExtraction(input, messages) {
  const sourceMessages = new Map(messages.map(item => [item.seq, item.text]))
  const unique = new Map()
  for (const item of parseObject(input)) {
    if (!item || !validKey(item.key) || !CATEGORIES.includes(item.category) || !sourceMessages.has(item.seq)) continue
    const text = clean(item.text)
    if (!text) continue
    const evidence = { key: item.key, category: item.category, text, seq: item.seq }
    if (item.category === 'preference') {
      const quote = durableQuote(item.quote, sourceMessages.get(item.seq))
      if (!quote) continue
      evidence.quote = quote
    }
    unique.set(item.key, evidence)
  }
  return [...unique.values()].slice(0, 20)
}

export function parseConsolidation(input, candidates) {
  const sourceMap = new Map(candidates.map(item => [item.id, new Map(item.facts.map(fact => [fact.seq + ':' + fact.key, fact]))]))
  const unique = new Map()
  for (const item of parseObject(input)) {
    const text = clean(item?.text)
    if (!item || !validKey(item.key) || !CATEGORIES.includes(item.category) || !text ||
        !Array.isArray(item.sources) || !item.sources.length) {
      throw new Error('Invalid consolidated memory item')
    }
    for (const source of item.sources) {
      if (!source || typeof source.id !== 'string' || !Number.isSafeInteger(source.seq) || !validKey(source.key) ||
          sourceMap.get(source.id)?.get(source.seq + ':' + source.key)?.category !== item.category) {
        throw new Error('Consolidated memory cites invalid evidence')
      }
    }
    const sources = item.sources.slice(0, 5).map(({ id, seq, key }) => ({ id, seq, key }))
    unique.set(item.key, { key: item.key, category: item.category, text, sources })
  }
  return [...unique.values()].slice(0, 35)
}

async function findWindowsTool(name, { cwd, signal }) {
  const directories = (process.env.PATH ?? '').split(delimiter).filter(Boolean)
  const executableExtensions = (process.env.PATHEXT || '.COM;.EXE;.BAT;.CMD').split(';').filter(Boolean)
  let failure
  for (const directory of directories) {
    for (const extension of executableExtensions) {
      signal?.throwIfAborted()
      const path = resolve(cwd, directory.replace(/^"(.*)"$/, '$1'), name + extension.toLowerCase())
      try {
        if ((await stat(path)).isFile()) return path
      } catch (error) {
        if (!['ENOENT', 'ENOTDIR'].includes(error.code)) failure ??= error
      }
    }
  }
  if (failure) throw failure
}

export async function probeEnvironment(signal) {
  const options = { cwd: homedir(), windowsHide: true, timeout: 4_000, maxBuffer: 32 * 1024, signal }
  return Promise.all(Object.entries(TOOLS).map(async ([name, args]) => {
    const checkedAt = Date.now()
    let executable
    try {
      if (process.platform === 'win32') executable = await findWindowsTool(name, options)
      else executable = (await exec('which', [name], options)).stdout.trim().split(/\r?\n/)[0]
    } catch (error) {
      signal?.throwIfAborted()
      return { name, checkedAt, status: error.code === 1 ? 'missing' : 'unverified' }
    }
    if (!executable) return { name, checkedAt, status: 'missing' }
    if (name === 'python' && /\\Microsoft\\WindowsApps\\python\.exe$/i.test(executable)) {
      return { name, checkedAt, status: 'unverified' }
    }
    try {
      const result = process.platform === 'win32' && /\.(cmd|bat)$/i.test(executable)
        ? await exec('cmd.exe', ['/d', '/v:off', '/s', '/c', '""%DSH_MEMORY_TOOL_PATH%" ' + args.join(' ') + '"'], {
          ...options, windowsVerbatimArguments: true, env: { ...process.env, DSH_MEMORY_TOOL_PATH: executable },
        })
        : await exec(executable, args, options)
      const version = clean(stripVTControlCharacters(result.stdout.trim() || result.stderr.trim()).split(/\r?\n/)[0], 160)
      return { name, checkedAt, status: 'available', version }
    } catch {
      signal?.throwIfAborted()
      return { name, checkedAt, status: 'unverified' }
    }
  }))
}

function environmentLines(environment) {
  return environment.map(tool => {
    const status = tool.status === 'available' ? tool.version || '可用' : tool.status === 'missing' ? '未在 Host PATH 找到' : '尚未确认可运行'
    return tool.name + ' · ' + status
  })
}

export function environmentMarkdown(environment) {
  return environmentLines(environment).map(line => '- ' + line).join('\n')
}

export function sourceIdentity({ id, seq, key }) {
  return JSON.stringify([id, seq, key])
}

export function overriddenSources(corrections) {
  return new Set(Object.values(corrections).flatMap(correction => (correction.sources ?? []).map(sourceIdentity)))
}

export function visibleAutomaticFacts(facts, corrections) {
  const overridden = overriddenSources(corrections)
  return facts.filter(fact => !Object.hasOwn(corrections, fact.key) &&
    !fact.sources?.some(source => overridden.has(sourceIdentity(source))))
}

export function hasRemovedSources(state) {
  const missing = id => !Object.hasOwn(state.sessions, id)
  return (state.published?.facts ?? []).some(fact => fact.sources?.some(source => missing(source.id))) ||
    (state.published?.index ?? []).some(entry => missing(entry.id))
}

export function availablePublishedFacts(state, facts = state.published?.facts ?? []) {
  return facts.flatMap(fact => {
    if (!fact.sources?.some(source => !Object.hasOwn(state.sessions, source.id))) return [fact]
    // Build a partial fact from the surviving evidence. A merged statement may include details from the lost source.
    const remaining = fact.sources.flatMap(source => {
      const session = state.sessions[source.id]
      const evidence = session?.facts?.find(entry => entry.seq === source.seq && entry.key === source.key && entry.category === fact.category)
      return evidence ? [{ source, text: evidence.text, activityAt: session.activityAt }] : []
    })
    if (!remaining.length) return []
    remaining.sort((a, b) => Number(b.text === fact.text) - Number(a.text === fact.text) || b.activityAt - a.activityAt)
    const text = remaining[0].text
    return [{ ...fact, text, sources: remaining.filter(entry => entry.text === text).map(entry => entry.source) }]
  })
}

export function publishedFacts(state) {
  const corrections = state.corrections ?? state.published?.corrections ?? {}
  const facts = availablePublishedFacts(state, visibleAutomaticFacts(state.published?.facts ?? [], corrections))
  return [...facts, ...Object.values(corrections).filter(correction => !correction.deleted)]
}

export function managementRevision(state) {
  return [state.editRevision ?? 0, state.lastConsolidation, state.published?.tree ?? '', state.historyRevision ?? 0].join(':')
}

export function renderManagementSummary(state) {
  const facts = publishedFacts(state)
  const sections = [
    ['profile', '个人背景'],
    ['preference', '协作偏好'],
  ].flatMap(([category, title]) => {
    const entries = facts.filter(fact => fact.category === category)
      .map(fact => ({
        key: fact.key,
        text: clean(fact.text),
        manual: Object.hasOwn(state.corrections ?? state.published?.corrections ?? {}, fact.key),
      })).filter(entry => entry.text)
    const sentences = entries.map(({ text }) => /[。！？.!?]$/u.test(text) ? text : text + '。')
    return entries.length ? [{ title, text: sentences.join(' '), entries }] : []
  })
  const environment = environmentLines(state.published?.environment ?? [])
  if (environment.length) sections.push({ title: '本机环境', text: environment.join('\n'), entries: [] })
  return { updatedAt: state.lastConsolidation || null, revision: managementRevision(state), sections }
}

export function searchableMemoryIndex(state) {
  // Index titles were derived from historical facts and may contain text the user has since corrected.
  const correctedSessions = new Set(Object.values(state.corrections ?? state.published?.corrections ?? {})
    .flatMap(correction => (correction.sources ?? []).map(source => source.id)))
  return (state.published?.index ?? []).filter(({ id }) => !correctedSessions.has(id) && Object.hasOwn(state.sessions, id))
}

export function renderSummary(state) {
  const facts = publishedFacts(state)
  const sections = [
    ['User Profile', facts.filter(fact => fact.category === 'profile').map(fact => '- ' + fact.text)],
    ['User preferences', facts.filter(fact => fact.category === 'preference').map(fact => '- ' + fact.text)],
    ['本机环境', environmentMarkdown(state.published?.environment ?? []).split('\n').filter(Boolean)],
    ["What's in Memory", searchableMemoryIndex(state).map(({ id, title }) => '- ' + id + ' · ' + title)],
  ]
  let summary = '# Memory summary\n'
  let bytes = Buffer.byteLength(summary)
  for (const [title, entries] of sections) {
    const heading = '\n## ' + title + '\n'
    if (bytes + Buffer.byteLength(heading) > 10_000) break
    summary += heading
    bytes += Buffer.byteLength(heading)
    for (const entry of entries) {
      const line = entry + '\n'
      const length = Buffer.byteLength(line)
      if (bytes + length > 10_000) break
      summary += line
      bytes += length
    }
  }
  return summary
}

export function evidenceMarkdown(session) {
  return [
    '# ' + session.title,
    'Session: ' + session.id,
    '',
    ...session.facts.map(fact => '- ' + fact.text + ' （用户消息 #' + fact.seq + '）'),
    '',
  ].join('\n')
}
