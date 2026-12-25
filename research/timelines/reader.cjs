const assert = require('node:assert/strict')

function start(project, baseline) {
  const store = { project, through: -1, initial: baseline.length, memories: new Map() }
  publish(store, baseline)
  return store
}

function publish(store, changes) {
  const position = store.through + 1
  assert.ok(position === 0 || changes.length)
  assert.equal(new Set(changes.map(row => row.id)).size, changes.length)
  for (const { id, kind, revision } of changes) {
    const memory = store.memories.get(id)
    assert.ok(!memory || memory.kind === kind)
    const previous = memory?.events.at(-1).revision
    assert.ok(previous !== null && (previous ?? null) !== revision)
    assert.ok(revision === null || typeof revision === 'string' && revision.length)
  }
  for (const { id, kind, revision } of changes) {
    if (!store.memories.has(id)) store.memories.set(id, { kind, events: [] })
    store.memories.get(id).events.push({ position, width: changes.length, revision })
  }
  store.through = position
}

function view(store, lookup, through = store.through) {
  const unavailable = { status: 'unavailable' }
  const conflict = { status: 'conflict' }
  if (!Number.isSafeInteger(through) || through < 0 || through > store.through) return unavailable
  const groups = new Map([[0, { count: 0, width: store.initial }]])
  const records = []
  for (const [id, { kind, events }] of store.memories) {
    let last = -1
    let selected
    for (const { position, width, revision } of events) {
      if (position > through) continue
      if (!Number.isSafeInteger(position) || position <= last || selected === null) return conflict
      if (!Number.isSafeInteger(width) || width < 1) return unavailable
      const group = groups.get(position) ?? { count: 0, width }
      group.count++
      if (group.width !== width || group.count > width) return conflict
      groups.set(position, group)
      selected = revision
      last = position
    }
    if (last < 0 || selected === null) continue
    const body = lookup(id, selected)
    if (body === undefined) return unavailable
    records.push({ id, kind, revision: selected, body })
  }
  if (groups.size !== through + 1) return unavailable
  for (const { count, width } of groups.values()) if (count !== width) return unavailable
  records.sort((a, b) => a.id < b.id ? -1 : a.id > b.id ? 1 : 0)
  return { status: 'ok', project: store.project, position: through, records }
}

module.exports = { start, publish, view }
