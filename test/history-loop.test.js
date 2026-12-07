import assert from 'node:assert/strict'
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { delimiter, join } from 'node:path'
import test from 'node:test'
import { probeEnvironment, publishedFacts, renderManagementSummary, renderSummary } from '../src/host/content.js'
import { createPipeline } from '../src/host/pipeline.js'
import { openStore } from '../src/host/store.js'

const HOUR = 3_600_000
const NOW = Date.UTC(2026, 10, 29, 12)
const route = { provider: 'fixture', model: 'test' }
const profile = (key, text) => ({ key, text, category: 'profile' })
const stable = profile('stable', '用户熟悉 Spring Boot。')

test('Windows probes execute the Maven wrapper at its exact Unicode PATH location', {
  skip: process.platform !== 'win32',
}, async () => {
  const directory = await mkdtemp(join(tmpdir(), 'dsh-maven 路径 & '))
  const previousPath = process.env.PATH
  try {
    await writeFile(join(directory, 'mvn.cmd'), '@echo off\r\necho Apache Maven fixture\r\n')
    process.env.PATH = directory + delimiter + previousPath
    const maven = (await probeEnvironment()).find(tool => tool.name === 'mvn')
    assert.equal(maven.status, 'available')
    assert.equal(maven.version, 'Apache Maven fixture')
  } finally {
    process.env.PATH = previousPath
    await rm(directory, { recursive: true, force: true, maxRetries: 3 })
  }
})

function chat(id, { createdAt = NOW - 8 * HOUR, time = NOW - 7 * HOUR, revision = '1', header = {}, active = false } = {}) {
  const events = [
    { seq: 0, time, type: 'turn/start' },
    { seq: 1, time, type: 'user/message', data: { source: { kind: 'user' }, content: [{ type: 'text', text: id }] } },
    { seq: 2, time, type: 'request/header', data: { header: { config: route } } },
  ]
  if (!active) events.push({ seq: 3, time, type: 'turn/end' })
  return { header: { id, createdAt, ...header }, revision, events }
}

const automaticFacts = ({ sources }) => sources.flatMap(source =>
  source.facts.map(({ seq, ...fact }) => ({ ...fact, sources: [{ id: source.id, seq, key: fact.key }] })))

async function history({
  configuration,
  extract = id => [profile(id, '保留 ' + id)],
  merge = automaticFacts,
  inspectEnvironment = async () => [],
}) {
  const root = await mkdtemp(join(tmpdir(), 'dsh-memory-history-'))
  const store = openStore(root)
  const chats = new Map()
  const opens = []
  const requests = []
  const omitted = new Set()
  const failedStat = new Set()
  let time = NOW
  const ctx = {
    sessionPersistence: {
      async list() { return [...chats].filter(([id]) => !omitted.has(id)).map(([, item]) => item) },
      async stat(id) {
        if (failedStat.has(id)) throw new Error('Temporary storage failure')
        return chats.get(id)
      },
      async open(id) {
        opens.push(id)
        return { async read() { return { events: chats.get(id).events } }, async close() {} }
      },
    },
    llm: {
      async prepareCall(config) {
        return { config, async *stream(request) {
          const value = JSON.parse(request.messages[0].content[0].text)
          const extraction = Array.isArray(value)
          const id = extraction ? value[0].text : null
          requests.push(id)
          const facts = extraction ? extract(id, chats).map(fact => ({ ...fact, seq: 1 })) : merge(value)
          yield { type: 'text-delta', index: 0, text: JSON.stringify({ facts }) }
          yield { type: 'finish', reason: { kind: 'stop' } }
        } }
      },
    },
  }
  const worker = createPipeline(ctx, store, root, configuration, () => time, inspectEnvironment)
  store.update(state => { state.enabled = true })
  return {
    root, store, chats, opens, requests, omitted, failedStat, worker,
    advance: ms => { time += ms },
    async close() {
      await worker.stop()
      store.close()
      await rm(root, { recursive: true, force: true, maxRetries: 3 })
    },
  }
}

test('history reads are bounded and older chats with recent activity reach extraction', async () => {
  const fixture = await history({})
  const { chats, opens, store, worker, requests } = fixture
  try {
    for (let index = 0; index < 70; index += 1) {
      const ready = chat('done_' + index)
      chats.set(ready.header.id, ready)
    }
    store.update(state => {
      for (const id of chats.keys()) state.sessions[id] = { id, revision: '1', facts: [], version: 3 }
    })
    for (let index = 0; index < 64; index += 1) {
      const unfinished = chat('unfinished_' + index, { active: true })
      chats.set(unfinished.header.id, unfinished)
    }
    chats.set('fresh_activity', chat('fresh_activity', { time: NOW - HOUR }))
    chats.set('old_creation', chat('old_creation', { createdAt: NOW - 90 * 24 * HOUR }))
    chats.set('disabled', chat('disabled', { header: { memoryMode: 'disabled' } }))
    chats.set('trigger', chat('trigger'))
    await worker.start('trigger')
    assert.equal(opens.length, 64)
    assert.ok(opens.every(id => id.startsWith('unfinished_')))
    assert.equal(requests.length, 0)

    await worker.start('trigger')
    assert.deepEqual(opens.slice(64), ['fresh_activity', 'old_creation'])
    assert.deepEqual(requests, ['old_creation', null])
    assert.equal(publishedFacts(store.read())[0].key, 'old_creation')
    assert.equal(store.read().sessions.fresh_activity.inspection.retryAt, NOW + 5 * HOUR)
    fixture.advance(5 * HOUR)
    await worker.start('trigger')
    assert.ok(requests.includes('fresh_activity'))
  } finally {
    await fixture.close()
  }
})

test('verified environment is published and refreshed without a model call', async () => {
  let checks = 0
  const fixture = await history({
    inspectEnvironment: async () => [
      { name: 'java', status: 'available', version: 'openjdk ' + ++checks, path: 'C:/example/private/path' },
      { name: 'mvn', status: 'missing' },
      { name: 'python', status: 'unverified' },
    ],
  })
  const { requests, store, worker, root } = fixture
  try {
    await worker.start('trigger')
    const state = store.read()
    assert.deepEqual(renderManagementSummary(state).sections, [{
      title: '本机环境',
      text: 'java · openjdk 1\nmvn · 未在 Host PATH 找到\npython · 尚未确认可运行',
      entries: [],
    }])
    assert.match(await readFile(join(root, 'environment.md'), 'utf8'), /openjdk 1/)
    assert.doesNotMatch(renderSummary(state), /private\/path/)
    await worker.start('second')
    assert.equal(checks, 1)
    fixture.advance(24 * HOUR)
    await worker.start('next-day')
    assert.equal(checks, 2)
    assert.match(await readFile(join(root, 'memory_summary.md'), 'utf8'), /openjdk 2/)
    assert.equal(requests.length, 0)
  } finally {
    await fixture.close()
  }
})

test('a failed extraction uses one model slot and only backs off the failed revision', async () => {
  const fixture = await history({
    configuration: { maxSessionsPerStartup: 2 },
    extract(id, chats) {
      if (chats.get(id).revision === '1' && id === 'fails') throw new Error('Provider temporarily unavailable')
      return [profile(id, '保留 ' + id)]
    },
  })
  const { chats, opens, requests, store, worker } = fixture
  try {
    chats.set('fails', chat('fails'))
    chats.set('works', chat('works'))
    await worker.start('trigger')
    assert.deepEqual(requests, ['fails', 'works', null])
    assert.ok(store.read().sessions.fails.inspection.retryAt > NOW)
    await worker.start('trigger')
    assert.deepEqual(opens, ['fails', 'works'])
    chats.set('fails', chat('fails', { revision: '2' }))
    await worker.start('trigger')
    assert.deepEqual(opens, ['fails', 'works', 'fails'])
    assert.equal(store.read().sessions.fails.revision, '2')
  } finally {
    await fixture.close()
  }
})

test('deleting a source keeps surviving evidence and republishes during cooldown', async () => {
  const extra = profile('unique', '用户曾维护旧项目。')
  const combined = profile(stable.key, '用户熟悉 Spring Boot 和另一个已删除来源的细节。')
  const fixture = await history({
    extract: id => id === 'lost' ? [stable, extra] : [stable],
    merge: ({ sources }) => [
      { ...combined, sources: ['lost', 'survives'].map(id => ({ id, seq: 1, key: stable.key })) },
      ...automaticFacts({ sources }).filter(fact => fact.key === extra.key),
    ],
  })
  const { chats, omitted, failedStat, requests, root, store, worker } = fixture
  try {
    chats.set('lost', chat('lost'))
    chats.set('survives', chat('survives'))
    await worker.start('trigger')
    assert.deepEqual(publishedFacts(store.read()).map(fact => fact.text), [combined.text, extra.text])
    omitted.add('lost')
    failedStat.add('lost')
    await worker.start('trigger')
    assert.equal(publishedFacts(store.read()).length, 2, 'A failed lookup does not revoke existing evidence')
    chats.delete('lost')
    failedStat.delete('lost')
    fixture.advance(500)
    await worker.start('trigger')
    const after = store.read()
    assert.equal(after.historyRevision, 1)
    assert.deepEqual(after.published.facts, [{ ...stable, sources: [{ id: 'survives', seq: 1, key: stable.key }] }])
    const summary = await readFile(join(root, 'memory_summary.md'), 'utf8')
    assert.match(summary, /熟悉 Spring Boot/)
    assert.doesNotMatch(summary, /旧项目|已删除来源/)
    assert.equal(requests.filter(id => id === null).length, 1, 'Removing a source alone does not need the provider')
    chats.set('survives', chat('survives', { header: { memoryMode: 'disabled' } }))
    await worker.start('trigger')
    assert.deepEqual(store.read().published.facts, [])
  } finally {
    await fixture.close()
  }
})

test('a later consolidation keeps published facts whose candidates aged out', async () => {
  const candidateIds = []
  const fixture = await history({
    merge(input) {
      candidateIds.push(input.sources.map(source => source.id))
      return automaticFacts(input)
    },
  })
  const { chats, requests, root, store, worker } = fixture
  try {
    chats.set('older', chat('older'))
    await worker.start('trigger')
    assert.deepEqual(store.read().published.facts.map(fact => fact.key), ['older'])

    fixture.advance(31 * 24 * HOUR)
    chats.set('newer', chat('newer', { createdAt: NOW + (31 * 24 - 8) * HOUR, time: NOW + (31 * 24 - 7) * HOUR }))
    await worker.start('trigger')
    assert.deepEqual(requests, ['older', null, 'newer', null])
    const after = store.read()
    assert.ok(after.sessions.older, 'The original source still exists')
    assert.deepEqual(candidateIds, [['older'], ['newer']], 'An expired candidate is not sent again')
    assert.deepEqual(after.published.facts.map(fact => fact.key).sort(), ['newer', 'older'])
    assert.deepEqual(after.published.index.map(entry => entry.id).sort(), ['newer', 'older'])
    assert.match(await readFile(join(root, 'rollout_summaries', 'older.md'), 'utf8'), /保留 older/)

    chats.delete('older')
    await worker.start('trigger')
    assert.deepEqual(store.read().published.facts.map(fact => fact.key), ['newer'])
  } finally {
    await fixture.close()
  }
})
