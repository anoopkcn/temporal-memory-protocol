const assert = require('node:assert/strict')
const { checkout, files, inventory } = require('../journal/lorebin.cjs')
const { exercise, decisions } = require('../journal/trial.cjs')
const { start, publish, view } = require('./reader.cjs')

function revisions(cli, store) {
  const bodies = new Map()
  for (const [id, { events }] of store.memories) {
    const versions = new Map()
    for (const { revision } of events) {
      if (revision !== null && !versions.has(revision)) {
        const body = cli.raw('--read-only', 'show', id, '--revision', revision, '--format', 'markdown')
        versions.set(revision, body)
      }
    }
    bodies.set(id, versions)
  }
  return (id, revision) => bodies.get(id)?.get(revision)
}

function trial(root) {
  const source = files(root)
  const observed = []
  let store
  const lookup = checkout(source, cli => {
    exercise(cli, (...changed) => {
      const current = inventory(cli)
      if (!store) store = start(current.project, current.records)
      else publish(store, changed.map(id => current.records.find(row => row.id === id)))
      const tasks = decisions(cli, current.records)
      observed.push({ current, tasks })
      return tasks
    })
    return revisions(cli, store)
  })
  let records = 0
  let tasks = 0
  for (const [position, original] of observed.entries()) {
    const copy = view(store, lookup, position)
    assert.equal(copy.status, 'ok')
    assert.deepEqual(copy.records, original.current.records)
    checkout(copy, cli => {
      const restored = inventory(cli)
      assert.deepEqual(restored, original.current)
      assert.deepEqual(decisions(cli, restored.records), original.tasks)
    })
    records += copy.records.length
    tasks += Object.keys(original.tasks).length
  }
  assert.deepEqual(view(store, lookup).records, observed.at(-1).current.records)
  assert.deepEqual(files(root), source)
  return { positions: observed.length, records, tasks }
}

if (require.main === module) {
  assert.ok(process.argv.length > 2, 'Supply at least one Lorebin project directory')
  for (const root of process.argv.slice(2)) console.log(root, trial(root))
}

module.exports = { revisions, trial }
