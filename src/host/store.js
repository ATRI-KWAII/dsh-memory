import { execFile } from 'node:child_process'
import { randomUUID } from 'node:crypto'
import { existsSync, mkdirSync, readdirSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import { promisify } from 'node:util'

const git = promisify(execFile)
const LEASE_MS = 5 * 60 * 1000

export function atomicWrite(path, text) {
  const temporary = `${path}.${randomUUID()}.tmp`
  try {
    writeFileSync(temporary, text, { mode: 0o600 })
    renameSync(temporary, path)
  } finally {
    rmSync(temporary, { force: true })
  }
}

export function openStore(root) {
  mkdirSync(root, { recursive: true, mode: 0o700 })
  const database = new DatabaseSync(join(root, 'memory.sqlite'))
  database.exec('PRAGMA busy_timeout = 3000; PRAGMA journal_mode = WAL;')
  database.exec(`
    CREATE TABLE IF NOT EXISTS memory_state (
      id INTEGER PRIMARY KEY CHECK (id = 1), value TEXT NOT NULL,
      owner TEXT, expires INTEGER NOT NULL DEFAULT 0
    );
  `)
  database.prepare('INSERT OR IGNORE INTO memory_state(id, value) VALUES (1, ?)').run(JSON.stringify({
    enabled: false, generate: true, use: true, generation: 0, editRevision: 0,
    sessions: {}, corrections: {}, environment: [], published: null,
    lastConsolidation: 0, retryConsolidationAt: 0,
  }))
  const row = database.prepare('SELECT value, owner, expires FROM memory_state WHERE id = 1')
  const write = database.prepare('UPDATE memory_state SET value = ? WHERE id = 1')

  return {
    read: () => JSON.parse(row.get().value),
    update(change, owner) {
      database.exec('BEGIN IMMEDIATE')
      try {
        const saved = row.get()
        if (owner && (saved.owner !== owner || saved.expires <= Date.now())) throw new Error('Memory job lease expired')
        const state = JSON.parse(saved.value)
        const result = change(state)
        write.run(JSON.stringify(state))
        database.exec('COMMIT')
        return result
      } catch (error) {
        database.exec('ROLLBACK')
        throw error
      }
    },
    claim() {
      const owner = randomUUID()
      const now = Date.now()
      const result = database.prepare('UPDATE memory_state SET owner = ?, expires = ? WHERE id = 1 AND (owner IS NULL OR expires <= ?)').run(owner, now + LEASE_MS, now)
      return result.changes ? owner : null
    },
    renew(owner) {
      const now = Date.now()
      const result = database.prepare('UPDATE memory_state SET expires = ? WHERE id = 1 AND owner = ? AND expires > ?').run(now + LEASE_MS, owner, now)
      if (!result.changes) throw new Error('Memory job lease expired')
    },
    release(owner) {
      database.prepare('UPDATE memory_state SET owner = NULL, expires = 0 WHERE id = 1 AND owner = ?').run(owner)
    },
    close: () => database.close(),
  }
}

export function writeArtifacts(directory, artifacts) {
  mkdirSync(directory, { recursive: true, mode: 0o700 })
  for (const entry of readdirSync(directory, { withFileTypes: true })) {
    if (entry.isFile() && entry.name.endsWith('.md') && !artifacts.has(entry.name)) rmSync(join(directory, entry.name))
  }
  for (const [name, text] of artifacts) {
    const path = join(directory, name)
    if (!existsSync(path) || readFileSync(path, 'utf8') !== text) atomicWrite(path, text)
  }
}

export async function prepareBaseline(root, signal, publishedTree) {
  const execute = async (abort, ...args) => (await git('git', ['-C', root, ...args], {
    signal: abort, windowsHide: true, timeout: 15_000, maxBuffer: 2 * 1024 * 1024,
  })).stdout.trim()
  const run = (...args) => execute(signal, ...args)
  await run('init', '--quiet')
  await run('add', '-A', '-f', '--', 'rollout_summaries', 'extensions/ad_hoc/notes', 'environment.md')
  const tree = await run('write-tree')
  let previous = ''
  try {
    previous = await run('rev-parse', '--verify', 'refs/heads/memory')
  } catch (error) {
    if (error.code !== 128) throw error
  }
  const oldTree = previous ? await run('rev-parse', `${previous}^{tree}`) : ''
  // After an interrupted publication, the database still identifies the last published inputs.
  const diff = publishedTree
    ? await run('diff', '--no-ext-diff', '--name-status', publishedTree, tree)
    : await run('ls-tree', '-r', '--name-only', tree)

  return {
    tree,
    diff,
    async save() {
      if (oldTree === tree) return
      const commit = await run('-c', 'user.name=DSH Memory', '-c', 'user.email=memory@localhost', 'commit-tree', tree,
        ...(previous ? ['-p', previous] : []), '-m', 'Consolidate memory sources')
      signal.throwIfAborted()
      // Let this short compare-and-swap finish even if the caller requests cancellation.
      await execute(undefined, 'update-ref', 'refs/heads/memory', commit, previous || '0'.repeat(tree.length))
      return () => previous
        ? execute(undefined, 'update-ref', 'refs/heads/memory', previous, commit)
        : execute(undefined, 'update-ref', '-d', 'refs/heads/memory', commit)
    },
  }
}
