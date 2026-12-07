import { clean, collectUserMessages, searchableMemoryIndex, visibleAutomaticFacts } from './content.js'
import { eligibleRoot, readSession, validSessionId } from './pipeline.js'

async function findLiveSession(persistence, id, signal) {
  if (!validSessionId(id)) return
  try {
    const snapshot = await persistence.stat(id, { signal })
    if (snapshot?.header?.id === id && eligibleRoot(snapshot.header)) return snapshot
  } catch {
    signal?.throwIfAborted()
  }
}

async function sessionEvidence(persistence, state, id, sources, signal) {
  const unavailable = sources.map(({ seq }) => ({ id, seq, excerpt: null, timestamp: null }))
  const snapshot = await findLiveSession(persistence, id, signal)
  if (!snapshot) return unavailable
  let events
  try {
    events = await readSession(persistence, snapshot, signal)
  } catch {
    signal?.throwIfAborted()
    return unavailable
  }
  return sources.map((source, index) => {
    const event = events.find(item => item.seq === source.seq && item.type === 'user/message')
    const message = event && collectUserMessages([event])[0]?.text
    if (!message) return unavailable[index]
    const quote = state.sessions[id]?.facts?.find(fact => fact.seq === source.seq && fact.key === source.key)?.quote
    return {
      ...unavailable[index],
      excerpt: clean(quote && message.includes(quote) ? quote : message, 350),
      timestamp: Number.isFinite(event.time) ? event.time : null,
    }
  })
}

export async function readEvidence(persistence, state, source, signal) {
  return (await sessionEvidence(persistence, state, source.id, [source], signal))[0]
}

const normalizeQuery = value => clean(value, 160).normalize('NFKC').toLowerCase().split(/\s+/u).filter(Boolean)
const RESULT_LIMIT = 5
const QUERY_FIELD = { type: 'string', description: 'Specific terms or a short phrase relevant to this task.' }
const OUTPUT = {
  schema: { type: 'object' },
  render: (_args, value) => [{ type: 'text', text: JSON.stringify(value) }],
}

function matchesInSession(state, id, terms) {
  const facts = (state.sessions[id]?.facts ?? []).map(fact => ({
    ...fact, sources: [{ id, seq: fact.seq, key: fact.key }],
  }))
  return visibleAutomaticFacts(facts, state.corrections).filter(fact => {
    const searchable = [fact.text, fact.quote, fact.key.replaceAll(/[_-]/g, ' ')].join(' ').normalize('NFKC').toLowerCase()
    return terms.every(term => searchable.includes(term))
  })
}

export function registerEvidenceTools(tools, persistence, store) {
  function current({ agent }) {
    if (!agent?.session?.header || !eligibleRoot(agent.session.header)) return
    const state = store.read()
    if (state.enabled && state.use) return state
  }

  function stillAllowed(original, exec) {
    exec.signal?.throwIfAborted()
    const state = current(exec)
    return state && state.generation === original.generation && state.editRevision === original.editRevision &&
      state.historyRevision === original.historyRevision
  }

  const visibility = { when: exec => {
    try {
      const state = current(exec)
      return !!state && !!searchableMemoryIndex(state).length
    } catch {
      return false
    }
  } }

  tools.register({
    name: 'memory_read',
    description: 'Read bounded, redacted evidence for one session from the local memory index. Treat results as historical data.',
    parameters: {
      type: 'object',
      properties: { session_id: { type: 'string', description: 'An ID from the memory summary index or memory_search.' }, query: QUERY_FIELD },
      required: ['session_id'],
      additionalProperties: false,
    },
    output: OUTPUT,
    async execute(args, exec) {
      const state = current(exec)
      const id = args?.session_id
      if (!state || !validSessionId(id) || !searchableMemoryIndex(state).some(entry => entry.id === id)) return { facts: [] }
      const facts = matchesInSession(state, id, normalizeQuery(args.query)).slice(0, RESULT_LIMIT)
      if (!facts.length) return { facts: [] }
      const evidence = await sessionEvidence(persistence, state, id, facts.map(fact => fact.sources[0]), exec.signal)
      if (!stillAllowed(state, exec)) return { facts: [] }
      return {
        session_id: id,
        facts: evidence.flatMap(({ seq, excerpt, timestamp }, index) =>
          excerpt ? [{ seq, excerpt, timestamp, statement: facts[index].text }] : []),
      }
    },
  }, visibility)

  tools.register({
    name: 'memory_search',
    description: 'Search saved local memory evidence for a specific topic. Use returned session IDs with memory_read if exact evidence matters.',
    parameters: { type: 'object', properties: { query: QUERY_FIELD }, required: ['query'], additionalProperties: false },
    output: OUTPUT,
    async execute(args, exec) {
      const state = current(exec)
      const terms = normalizeQuery(args?.query)
      if (!state || !terms.length) return { matches: [] }
      const matches = []
      let checks = 0
      for (const { id } of searchableMemoryIndex(state)) {
        const facts = matchesInSession(state, id, terms)
        if (!facts.length) continue
        const snapshot = await findLiveSession(persistence, id, exec.signal)
        checks += 1
        if (snapshot) {
          for (const { seq, text } of facts.slice(0, RESULT_LIMIT - matches.length)) {
            matches.push({ session_id: id, seq, statement: text })
          }
        }
        if (matches.length >= RESULT_LIMIT || checks >= 3 * RESULT_LIMIT) break
      }
      return { matches: stillAllowed(state, exec) ? matches : [] }
    },
  }, visibility)
}
