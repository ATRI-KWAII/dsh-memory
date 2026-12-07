import { clean, publishedFacts, renderManagementSummary, validKey } from './content.js'
import { readEvidence } from './evidence.js'
import { saveCorrection } from './pipeline.js'

export function json(data, status = 200) {
  return Response.json(data, { status, headers: { 'Cache-Control': 'no-store' } })
}

export function registerManagement(connection, persistence, store, root, logger) {
  const path = '/api/mydsh-memory/summary'
  connection.fetch.register({
    path,
    methods: ['GET', 'POST'],
    requestBody: 'buffered',
    async fetch(request) {
      if (request.method === 'POST') {
        if (request.headers.get('content-type')?.split(';')[0] !== 'application/json') {
          return json({ error: '需要 JSON 请求。' }, 415)
        }
        const input = await request.json().catch(() => null)
        const text = clean(input?.text)
        if (!validKey(input?.key) || typeof input.revision !== 'string' ||
            !['correct', 'forget'].includes(input.action) ||
            (input.action === 'correct' && (!text || input.text.trim().length > 350))) {
          return json({ error: '请填写 350 字以内的记忆内容。' }, 400)
        }
        try {
          const result = saveCorrection(store, root, { ...input, text })
          if (result === 'conflict') return json({ error: '摘要已更新。请返回设置后重新打开「管理」。' }, 409)
          if (result === 'missing') return json({ error: '这条记忆已不可用。' }, 404)
        } catch {
          logger?.warn?.('[memory] Could not save the user correction')
          return json({ error: '保存失败，请重试。' }, 500)
        }
      }
      return json(renderManagementSummary(store.read()))
    },
  })
  connection.fetch.register({
    path: path + '/sources',
    methods: ['GET'],
    requestBody: 'buffered',
    async fetch(request) {
      const key = new URL(request.url).searchParams.get('key')
      if (!validKey(key)) return json({ error: '无效的记忆条目。' }, 400)
      const state = store.read()
      const fact = publishedFacts(state).find(item => item.key === key)
      if (!fact) return json({ error: '这条记忆已不可用。' }, 404)
      if (Object.hasOwn(state.corrections, key)) return json({ manual: true, sources: [] })
      const sources = await Promise.all((fact.sources ?? []).map(source => readEvidence(persistence, state, source, request.signal)))
      return json({ manual: false, sources })
    },
  })
}
