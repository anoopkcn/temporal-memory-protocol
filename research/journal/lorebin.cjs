const assert = require('node:assert/strict')
const fs = require('node:fs')
const { tmpdir } = require('node:os')
const { join } = require('node:path')
const { begin, append, read } = require('./journal.cjs')
const { projectCLI } = require('../cli.cjs')

const validId = /^[0-9a-hjkmnp-tv-z]{12}$/

function loadFile(file) {
  assert.ok(fs.lstatSync(file).isFile(), 'Expected a regular file')
  const bytes = fs.readFileSync(file)
  const text = bytes.toString('utf8')
  assert.ok(bytes.equals(Buffer.from(text)), 'Invalid UTF-8')
  return text
}

function files(root) {
  const dir = join(root, '.lorebin')
  const source = join(dir, 'records')
  assert.ok(fs.lstatSync(dir).isDirectory() && fs.lstatSync(source).isDirectory())
  const project = loadFile(join(dir, 'id')).trim()
  assert.match(project, /^p-[0-9a-hjkmnp-tv-z]{16}$/)
  const records = fs.readdirSync(source).sort().map(id => {
    assert.ok(validId.test(id) && fs.lstatSync(join(source, id)).isDirectory(), 'Unexpected record directory')
    return { id, body: loadFile(join(source, id, 'RECORD.md')) }
  })
  return { project, records }
}

function checkout(snapshot, work) {
  const cwd = fs.mkdtempSync(join(tmpdir(), 'tmp-journal-'))
  const cli = projectCLI(cwd)
  try {
    const dir = join(cwd, '.lorebin', 'records')
    fs.mkdirSync(dir, { recursive: true })
    fs.writeFileSync(join(cwd, '.lorebin', 'id'), snapshot.project + '\n')
    for (const { id, body } of snapshot.records) {
      assert.match(id, validId)
      fs.mkdirSync(join(dir, id))
      fs.writeFileSync(join(dir, id, 'RECORD.md'), body)
    }
    cli.run('sync')
    return work(cli)
  } finally {
    fs.rmSync(cwd, { force: true, recursive: true })
  }
}

function inventory({ cwd, query }) {
  const snapshot = files(cwd)
  const items = [...query('list', '--records', '--all'), ...query('list', '--type', 'task')]
  const listed = new Map(items.map(item => [item.id, item]))
  assert.equal(snapshot.records.length, listed.size, 'Incomplete Lorebin inventory')
  for (const record of snapshot.records) {
    const item = listed.get(record.id)
    assert.ok(item && item.state === 'recorded', 'Expected a published record')
    Object.assign(record, { kind: item.type, revision: item.revision })
  }
  return snapshot
}

function capture(snapshot, metadata, history, parent, changed) {
  if (history === undefined) {
    assert.equal(parent, undefined)
    const changes = snapshot.records.map(record => ({ ...record, base: null }))
    return begin(snapshot.project, { ...metadata, changes })
  }
  assert.ok(parent && history?.entries?.length, 'Expected a journal and checkpoint')
  const previous = read(history, history.entries.length - 1, parent)
  assert.equal(previous.status, 'ok', 'Invalid journal or stale checkpoint')
  assert.equal(snapshot.project, previous.project, 'Different project')
  const before = new Map(previous.records.map(row => [row.id, row]))
  const changes = []
  for (const record of snapshot.records) {
    const old = before.get(record.id)
    before.delete(record.id)
    if (record.revision === old?.revision) {
      assert.deepEqual(record, old)
    } else {
      changes.push({ ...record, base: old?.revision ?? null })
    }
  }
  for (const { id, kind, revision } of before.values()) {
    changes.push({ id, kind, base: revision, revision: null, body: null })
  }
  assert.deepEqual(changes.map(c => c.id).sort(), changed.toSorted(), 'Unexpected set of affected memories')
  return append(history, { ...metadata, parent, changes })
}

if (require.main === module) {
  const [mode, root, actor, request, file, parent, ...changed] = process.argv.slice(2)
  assert.ok(root && actor && request && ((mode === 'start' && !file) ||
    (mode === 'append' && file && parent && changed.length)), 'See research/journal/README.md for usage')
  const history = mode === 'start' ? undefined : JSON.parse(loadFile(file))
  const snapshot = checkout(files(root), inventory)
  const journal = capture(snapshot, { actor, request, recorded: new Date().toISOString() }, history, parent, changed)
  console.log(JSON.stringify(journal))
}

module.exports = { files, checkout, inventory, capture }
