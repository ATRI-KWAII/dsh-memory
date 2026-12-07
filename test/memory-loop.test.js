import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { mkdir, mkdtemp, readFile, rename, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import test from 'node:test'
import { apply } from '../src/host/index.js'
import { publishedFacts } from '../src/host/content.js'
import { createPipeline } from '../src/host/pipeline.js'
import { openStore } from '../src/host/store.js'

const HOUR = 60 * 60 * 1000
const background = '用户熟悉 Spring Boot 的基础 CRUD。'
const fact = { key: 'spring_boot', category: 'profile', text: background }
const preference = { key: 'explain_step_by_step', category: 'preference', text: '用户希望解释代码时分小步讲。' }
const updated = '用户熟悉 Spring Boot，并已完成一个实际项目。'

test('the next root receives the background and durable preference from a chat, with temporary requests excluded', async () => {
  const root = await mkdtemp(join(tmpdir(), 'dsh-memory-ticket-one-'))
  const at = Date.now() - 7 * HOUR
  const sourceSession = { header: { id: 'old-chat', createdAt: at }, revision: 'one' }
  const sourceEvents = [
    { type: 'turn/start', seq: 0, time: at },
    { type: 'user/message', seq: 1, time: at, data: { source: { kind: 'user' }, content: [
      { type: 'text', text: '我会用 Spring Boot 做基本 CRUD。以后讲代码请分小步。这次回答，请用英文。 api_key=sk-A_TEST_SECRET_123456' },
    ] } },
    { type: 'request/header', seq: 2, time: at, data: { header: { config: { provider: 'test', model: 'test' } } } },
    { type: 'turn/end', seq: 3, time: at },
  ]
  const jobs = []
  const disposers = []
  const events = new Map()
  const routes = new Map()
  const tools = new Map()
  let prompt
  let reads = 0
  let sourceAvailable = true
  const ctx = {
    effect(action) { disposers.push(action()) },
    on(name, action) { events.set(name, action) },
    inject(_services, action) { action(this) },
    connection: { fetch: { register(route) { routes.set(route.path, route) } } },
    tools: { register(tool) { tools.set(tool.name, tool) } },
    systemPrompt: { context(config) { prompt = config; return () => {} } },
    sessionPersistence: {
      async list() { return [sourceSession] },
      async stat(id) { assert.equal(id, 'old-chat'); return sourceAvailable ? sourceSession : null },
      async open(id, mode) {
        assert.equal(id, 'old-chat')
        assert.equal(mode, 'read')
        reads += 1
        return { async read() { return { events: sourceEvents } }, async close() {} }
      },
    },
    llm: {
      async prepareCall(config) {
        return { config, async *stream(request) {
          jobs.push(request)
          const extraction = jobs.length === 1
          const facts = extraction
            ? [
              { ...fact, seq: 1 },
              { ...preference, seq: 1, quote: '以后讲代码请分小步' },
              { key: 'language', category: 'preference', text: '用户希望使用英文。', seq: 1, quote: '请用英文' },
              { key: 'short_answers', category: 'preference', text: '用户希望回答简短。', seq: 1, quote: '平时回答尽量简短' },
            ]
            : JSON.parse(request.messages[0].content[0].text).sources[0].facts.map(({ seq, key, text, category }) => ({
              key, text, category, sources: [{ id: 'old-chat', seq, key }],
            }))
          yield { type: 'text-delta', index: 0, text: JSON.stringify({ facts }) }
          yield { type: 'finish', reason: { kind: 'stop' } }
        } }
      },
    },
  }
  const uri = 'http://localhost/api/mydsh-memory/settings'
  async function get(path = new URL(uri).pathname) {
    const url = new URL(path, uri)
    return (await routes.get(url.pathname).fetch(new Request(url))).json()
  }
  function create(id, source = 'startup') {
    const session = { id, header: { id, createdAt: Date.now() } }
    assert.equal(events.get('agent/created')({ source, agent: { session } }), undefined)
    return session
  }

  try {
    apply(ctx, { dataDirectory: root })
    const settings = routes.get(new URL(uri).pathname)
    const summaryPath = '/api/mydsh-memory/summary'
    const sourcesPath = summaryPath + '/sources'
    const save = (revision, key, action, text) => routes.get(summaryPath).fetch(new Request(new URL(summaryPath, uri), {
      method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ revision, key, action, text }),
    }))
    assert.equal((await get()).enabled, false)
    assert.deepEqual(await get(summaryPath), { updatedAt: null, revision: '0:0::0', sections: [] })
    const response = await setEnabled(settings, uri, true)
    assert.equal(response.status, 200)
    create('resumed-chat', 'resume')
    assert.equal(jobs.length, 0)
    const trigger = create('trigger-chat')
    assert.equal(prompt.text({ session: trigger }), '')
    const deadline = Date.now() + 10_000
    while ((await get()).processing && Date.now() < deadline) {
      await new Promise(resolve => setTimeout(resolve, 30))
    }
    const status = await get()
    assert.deepEqual(Object.keys(status), ['enabled', 'processing', 'updatedAt'])
    assert.ok(status.updatedAt > 0)
    const initial = await get(summaryPath)
    assert.equal(initial.updatedAt, status.updatedAt)
    assert.deepEqual(initial.sections.slice(0, 2), [
      { title: '个人背景', text: fact.text, entries: [{ key: fact.key, text: fact.text, manual: false }] },
      { title: '协作偏好', text: preference.text, entries: [{ key: preference.key, text: preference.text, manual: false }] },
    ])
    assert.equal(initial.sections[2].title, '本机环境')
    assert.match(initial.sections[2].text, /java ·/)
    assert.equal(jobs.length, 2)
    assert.equal(reads, 1)
    assert.doesNotMatch(JSON.stringify(jobs), /A_TEST_SECRET/)
    assert.match(await readFile(join(root, 'memory_summary.md'), 'utf8'), /Spring Boot/)
    assert.match(await readFile(join(root, 'rollout_summaries', 'old-chat.md'), 'utf8'), /用户消息 #1/)
    assert.match(execFileSync('git', ['-C', root, 'rev-parse', 'refs/heads/memory'], { encoding: 'utf8' }), /^[0-9a-f]{40,64}\s*$/)
    const next = create('next-chat', 'resume')
    assert.match(prompt.text({ session: next }), /Spring Boot/)
    assert.match(prompt.text({ session: next }), /分小步/)
    assert.doesNotMatch(prompt.text({ session: next }), /使用英文|回答简短/)
    assert.equal(prompt.text({ session: trigger }), '')
    assert.match(prompt.text({ session: next }), /memory_read.*memory_search/s)
    const lookup = { agent: { session: next }, signal: new AbortController().signal }
    const search = tools.get('memory_search')
    const read = tools.get('memory_read')
    assert.ok(search && read, 'Both memory tools must be registered on the DSH host')
    const beforeSearch = reads
    const found = await search.execute({ query: 'Spring Boot' }, lookup)
    assert.equal(found.matches[0].session_id, 'old-chat')
    assert.equal(reads, beforeSearch, 'Search uses saved facts without reading chat logs')
    const evidence = await read.execute({ session_id: 'old-chat', query: '分小步' }, lookup)
    assert.deepEqual(evidence.facts.map(item => item.excerpt), ['以后讲代码请分小步'])
    assert.doesNotMatch(JSON.stringify(evidence), /A_TEST_SECRET|请用英文/)
    assert.deepEqual((await read.execute({ session_id: '../../private' }, lookup)).facts, [])
    assert.deepEqual((await read.execute({ session_id: 'old-chat' }, {
      ...lookup, agent: { session: { header: { parentSession: 'next-chat' } } },
    })).facts, [])
    assert.deepEqual(await get(sourcesPath + '?key=' + preference.key), {
      manual: false, sources: [{ id: 'old-chat', seq: 1, timestamp: at, excerpt: '以后讲代码请分小步' }],
    })
    const backgroundSources = await get(sourcesPath + '?key=' + fact.key)
    assert.match(backgroundSources.sources[0].excerpt, /Spring Boot/)
    assert.doesNotMatch(backgroundSources.sources[0].excerpt, /A_TEST_SECRET/)
    sourceAvailable = false
    assert.equal((await get(sourcesPath + '?key=' + fact.key)).sources[0].excerpt, null)
    assert.deepEqual((await search.execute({ query: 'Spring Boot' }, lookup)).matches, [])
    assert.deepEqual((await read.execute({ session_id: 'old-chat' }, lookup)).facts, [])
    sourceAvailable = true

    const notes = join(root, 'extensions', 'ad_hoc', 'notes')
    const note = join(notes, fact.key + '.md')
    assert.equal((await save(initial.revision, fact.key, 'correct', '   ')).status, 400)
    await mkdir(note)
    assert.equal((await save(initial.revision, fact.key, 'correct', updated)).status, 500)
    assert.deepEqual(await get(summaryPath), initial)
    await rm(note, { recursive: true })
    const corrected = await save(initial.revision, fact.key, 'correct', updated)
    assert.equal(corrected.status, 200)
    const afterCorrection = await corrected.json()
    assert.deepEqual(afterCorrection.sections[0].entries, [{ key: fact.key, text: updated, manual: true }])
    assert.match(await readFile(note, 'utf8'), /完成一个实际项目/)
    assert.match(await readFile(join(root, 'memory_summary.md'), 'utf8'), /基础 CRUD/)
    assert.deepEqual(await get(sourcesPath + '?key=' + fact.key), { manual: true, sources: [] })
    assert.equal(prompt.text({ session: next }), '', 'An existing snapshot must stop providing the old fact')
    assert.match(prompt.text({ session: create('corrected-chat', 'resume') }), /完成一个实际项目/)
    assert.equal((await save(initial.revision, preference.key, 'forget')).status, 409)

    const forgotten = await save(afterCorrection.revision, preference.key, 'forget')
    assert.equal(forgotten.status, 200)
    assert.deepEqual((await forgotten.json()).sections.map(section => section.title), ['个人背景', '本机环境'])
    assert.deepEqual((await search.execute({ query: '分小步' }, lookup)).matches, [])
    assert.deepEqual((await read.execute({ session_id: 'old-chat' }, lookup)).facts, [])
    assert.match(await readFile(join(notes, preference.key + '.md'), 'utf8'), /Forget: explain_step_by_step/)
    assert.equal((await routes.get(sourcesPath).fetch(new Request(new URL(sourcesPath + '?key=' + preference.key, uri)))).status, 404)
    const afterEdit = create('edited-chat')
    assert.match(prompt.text({ session: afterEdit }), /完成一个实际项目/)
    assert.doesNotMatch(prompt.text({ session: afterEdit }), /基础 CRUD|分小步/)
    const consolidationDeadline = Date.now() + 10_000
    while ((await get()).processing && Date.now() < consolidationDeadline) {
      await new Promise(resolve => setTimeout(resolve, 30))
    }
    const savedText = await readFile(join(root, 'memory_summary.md'), 'utf8')
    assert.match(savedText, /完成一个实际项目/)
    assert.doesNotMatch(savedText, /基础 CRUD|分小步/)
    assert.equal(jobs.length, 2, 'Consolidation does not send overridden facts to the model again')
    assert.equal((await setEnabled(settings, uri, false)).status, 200)
    assert.deepEqual((await search.execute({ query: 'Spring Boot' }, lookup)).matches, [])
    assert.equal(prompt.text({ session: next }), '', 'The loaded session must stop receiving memory')
    assert.equal(prompt.text({ session: create('disabled-chat') }), '')

    const workspace = { name: 'workspace', text: 'Keep this workspace context.' }
    const memory = { name: 'mydsh-memory-v2', text: background }
    const original = {
      type: 'user/message',
      data: {
        source: { kind: 'runtime-context', form: 'snapshot', sections: [workspace, memory] },
        content: [{ type: 'text', text: '<system-reminder>\nCurrent runtime context:\n\n' + workspace.text + '\n\n' + memory.text + '\n</system-reminder>' }],
      },
    }
    const projections = []
    next.surface = { nodes: [1] }
    next.eventAt = () => original
    next.append = events => projections.push(...events)
    const decision = { kind: 'enter', messages: [] }
    assert.equal(await events.get('agent/pre-step')({ agent: { session: next } }, () => decision), decision)
    assert.equal(projections.length, 1)
    const [type, data, options] = projections[0]
    assert.equal(type, 'user/message')
    assert.deepEqual(options, {
      surfaceOp: { op: 'replace', startSeq: 1, endSeq: 1 }, sourceEventSeqs: [1],
    })
    assert.deepEqual(data.source.sections, [workspace])
    assert.match(data.content[0].text, /Keep this workspace context/)
    assert.doesNotMatch(data.content[0].text, /Spring Boot/)
    assert.deepEqual(original.data.source.sections, [workspace, memory])
  } finally {
    for (const dispose of disposers.reverse()) await dispose?.()
    await rm(root, { recursive: true, force: true, maxRetries: 3 })
  }
})

test('a manual edit also overrides an automatic entry with the same previously cited evidence', () => {
  const sources = [{ id: 'old-chat', seq: 1, key: fact.key }]
  const unrelated = { ...preference, sources: [{ id: 'new-chat', seq: 2, key: preference.key }] }
  const state = {
    sessions: { 'old-chat': {}, 'new-chat': {} },
    corrections: { [fact.key]: { deleted: true, sources } },
    published: { facts: [{ ...fact, key: 'spring_boot_experience', sources }, unrelated] },
  }
  assert.deepEqual(publishedFacts(state), [unrelated])
})

function setEnabled(settings, uri, enabled) {
  return settings.fetch(new Request(uri, {
    method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ enabled }),
  }))
}

function gitRevision(root) {
  return execFileSync('git', ['-C', root, 'rev-parse', 'refs/heads/memory'], { encoding: 'utf8' }).trim()
}

for (const failure of ['missing evidence', 'file write', 'Git ref write']) {
  test('keeps the published summary and baseline when consolidation hits ' + failure, async () => {
    const root = await mkdtemp(join(tmpdir(), 'dsh-memory-publication-'))
    const store = openStore(root)
    const now = Date.now()
    const session = { header: { id: 'old-chat', createdAt: now - 8 * HOUR }, revision: 'one' }
    let output = { ...fact, sources: [{ id: 'old-chat', key: fact.key, seq: 1 }] }
    const ctx = {
      sessionPersistence: { async list() { return [session] } },
      llm: {
        async prepareCall(config) {
          return { config, async *stream() {
            yield { type: 'text-delta', index: 0, text: JSON.stringify({ facts: [output] }) }
            yield { type: 'finish', reason: { kind: 'stop' } }
          } }
        },
      },
    }
    const worker = createPipeline(ctx, store, root, { consolidationCooldownHours: 0 }, Date.now, async () => [])
    const summaryPath = join(root, 'memory_summary.md')
    const backup = join(root, 'old-summary.md')
    const lock = join(root, '.git', 'refs', 'heads', 'memory.lock')
    try {
      store.update(state => {
        state.enabled = true
        state.sessions['old-chat'] = {
          id: 'old-chat', revision: 'one', generatedAt: now, activityAt: now - 7 * HOUR,
          version: 3, title: '背景', facts: [{ ...fact, seq: 1 }], route: { provider: 'test', model: 'test' },
        }
      })
      await worker.start('first')
      const previous = store.read()
      const previousRef = gitRevision(root)
      assert.equal(previous.published.facts[0].text, background)
      output = {
        ...output,
        text: updated,
        sources: failure === 'missing evidence' ? [{ id: 'missing-chat', key: fact.key, seq: 1 }] : output.sources,
      }
      store.update(state => { state.sessions['old-chat'].facts[0].text = updated })
      if (failure === 'file write') {
        await rename(summaryPath, backup)
        await mkdir(summaryPath)
      }
      if (failure === 'Git ref write') await mkdir(lock)
      await worker.start('second')
      const after = store.read()
      assert.deepEqual(after.published, previous.published)
      assert.equal(after.lastConsolidation, previous.lastConsolidation)
      assert.ok(after.retryConsolidationAt > now)
      assert.equal(gitRevision(root), previousRef)
      const actualText = await readFile(failure === 'file write' ? backup : summaryPath, 'utf8')
      assert.match(actualText, /基础 CRUD/)
      assert.doesNotMatch(actualText, /完成一个实际项目/)
    } finally {
      store.close()
      await rm(root, { recursive: true, force: true, maxRetries: 3 })
    }
  })
}
