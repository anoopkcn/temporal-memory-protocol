const { createHash } = require('node:crypto')
const { readFileSync } = require('node:fs')

const format = 'tmp-journal-experiment-1'
const kinds = ['task', 'note', 'fact', 'rule']
const changeFields = ['id', 'kind', 'base', 'revision', 'body']

function check(ok, status = 'conflict') {
  if (!ok) throw new Error(status)
}

function fields(item, names) {
  check(item && typeof item === 'object' && !Array.isArray(item), 'unavailable')
  check(names.every(key => Object.hasOwn(item, key)), 'unavailable')
  check(Object.keys(item).length === names.length, 'unsupported')
}

function text(value) {
  return typeof value === 'string' && value.length > 0 && value.isWellFormed()
}

function digest(project, entry) {
  const { position, parent, request, actor, recorded, changes } = entry
  const rows = changes.map(c => [c.id, c.kind, c.base, c.revision, c.body])
  const payload = [format, project, position, parent, request, actor, recorded, rows]
  return createHash('sha256').update(JSON.stringify(payload)).digest('hex')
}

function replay(history, through, expected) {
  fields(history, ['format', 'project', 'entries'])
  check(history.format === format, 'unsupported')
  check(text(history.project) && Array.isArray(history.entries), 'unavailable')
  check(Number.isSafeInteger(through) && through >= 0 && through < history.entries.length, 'unavailable')
  const records = new Map()
  const retired = new Set()
  const bodies = new Map()
  const requests = new Set()
  let head = null
  for (let i = 0; i <= through; i++) {
    const entry = history.entries[i]
    fields(entry, ['position', 'parent', 'request', 'actor', 'recorded', 'changes', 'head'])
    check(Number.isSafeInteger(entry.position))
    check(entry.position === i, entry.position > i ? 'unavailable' : 'conflict')
    check(entry.parent === head && !requests.has(entry.request))
    check([entry.request, entry.actor, entry.recorded, entry.head].every(text), 'unavailable')
    requests.add(entry.request)
    check(Array.isArray(entry.changes) && (!i || entry.changes.length), 'unavailable')
    const seen = new Set()
    for (const change of entry.changes) {
      fields(change, changeFields)
      const { id, kind, base, revision, body } = change
      check(text(id), 'unavailable')
      check(kinds.includes(kind), 'unsupported')
      check(!seen.has(id) && !retired.has(id))
      seen.add(id)
      const current = records.get(id)
      check(base === (current?.revision ?? null) && (!current || current.kind === kind))
      check(revision !== base)
      if (revision === null) {
        check(body === null)
        records.delete(id)
        retired.add(id)
      } else {
        check(text(revision) && typeof body === 'string' && body.isWellFormed(), 'unavailable')
        const key = JSON.stringify([id, revision])
        check(!bodies.has(key) || bodies.get(key) === body)
        bodies.set(key, body)
        records.set(id, { id, kind, revision, body })
      }
    }
    head = digest(history.project, entry)
    check(entry.head === head)
  }
  for (let i = through + 1; i < history.entries.length; i++) {
    const position = history.entries[i]?.position
    if (Number.isSafeInteger(position)) check(position > through)
  }
  if (expected !== undefined) check(expected === head)
  return { status: 'ok', project: history.project, position: through, head, records: [...records.values()] }
}

function read(history, through, expected) {
  try {
    return replay(history, through, expected)
  } catch (error) {
    if (!['unavailable', 'conflict', 'unsupported'].includes(error.message)) throw error
    return { status: error.message }
  }
}

function append(history, change) {
  fields(change, ['parent', 'request', 'actor', 'recorded', 'changes'])
  check(Array.isArray(change.changes), 'unavailable')
  for (const row of change.changes) fields(row, changeFields)
  const prior = history.entries.find(e => e.request === change.request)
  const position = prior ? prior.position : history.entries.length
  const entry = { position, ...structuredClone(change) }
  entry.head = digest(history.project, entry)
  if (prior) check(prior.head === entry.head)
  const result = prior ? history : { ...history, entries: [...history.entries, entry] }
  replay(result, result.entries.length - 1)
  return result
}

function begin(project, baseline) {
  return append({ format, project, entries: [] }, { ...baseline, parent: null })
}

if (require.main === module) {
  const [file, position, head] = process.argv.slice(2)
  let answer
  try {
    const input = new TextDecoder('utf-8', { fatal: true }).decode(readFileSync(file))
    answer = read(JSON.parse(input), /^\d+$/.test(position) ? Number(position) : NaN, head)
  } catch (error) {
    if (!(error instanceof SyntaxError) && error.code !== 'ERR_ENCODING_INVALID_ENCODED_DATA') throw error
    answer = { status: 'unavailable' }
  }
  console.log(JSON.stringify(answer))
  if (answer.status !== 'ok') process.exitCode = 1
}

module.exports = { begin, append, read }
