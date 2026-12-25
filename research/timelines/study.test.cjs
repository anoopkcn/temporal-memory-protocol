const assert = require('node:assert/strict')
const test = require('node:test')
const { capture, checkout, inventory } = require('../journal/lorebin.cjs')
const journal = require('../journal/journal.cjs')
const { start, publish, view } = require('./reader.cjs')
const { revisions } = require('./trial.cjs')
const { cliTestOptions } = require('../cli.cjs')

const withLorebin = cliTestOptions()
const empty = { project: 'p-0000000000000000', records: [] }

function comparable(actions) {
  return actions.map((action, index) => {
    const row = { ...action, id: index }
    for (const phase of ['created', 'started', 'completed']) {
      if (row[phase]) row[phase] = { ...row[phase], at: phase }
    }
    return row
  })
}

test('Two different tag histories leave equivalent actions and the same final tags', withLorebin, () => {
  checkout(empty, cli => {
    const id = cli.run('add', 'Observation', '--type', 'note')
    const source = inventory(cli)
    function record(tag) {
      return checkout(source, ({ run, query }) => {
        run('edit', id, '--add-tag', tag)
        const tags = query('show', id).tags
        run('edit', id, '--remove-tag', tag)
        return { tags, final: query('show', id).tags, actions: comparable(query('timeline', id).actions) }
      })
    }
    const a = record('urgent')
    const b = record('routine')
    assert.notDeepEqual(a.tags, b.tags)
    assert.deepEqual(a.final, b.final)
    assert.deepEqual(a.actions, b.actions)
    assert.deepEqual(a.actions.map(row => row.action), ['create', 'metadata', 'metadata'])
  })
})

test('Giving each phase a position cannot date a value kept only in the final action', withLorebin, () => {
  checkout(empty, cli => {
    const id = cli.run('add', 'Check duration', '--type', 'fact')
    const source = inventory(cli)
    function record(early) {
      return checkout(source, ({ run, query }) => {
        const payload = ['--data', '{"signal":"watch"}']
        const snapshots = []
        const observe = () => snapshots.push(query('timeline', id).actions.at(-1))
        const plan = run('timeline', id, '--plan', 'audit', ...(early ? payload : []))
        observe()
        run('timeline', id, '--start', plan)
        observe()
        run('timeline', id, '--complete', plan, ...(early ? [] : payload))
        observe()
        const actions = query('timeline', id).actions
        const phases = ['created', 'started', 'completed'].map(phase =>
          snapshots.findIndex(snapshot => snapshot[phase] !== null) + 1)
        return { during: snapshots[1].data, final: comparable(actions), phases }
      })
    }
    const a = record(true)
    const b = record(false)
    assert.deepEqual(a.during, { signal: 'watch' })
    assert.deepEqual(b.during, {})
    assert.deepEqual(a.phases, b.phases)
    assert.deepEqual(a.phases, [1, 2, 3])
    assert.deepEqual(a.final, b.final)
    assert.equal(a.final.length, 2)
  })
})

test('The surviving timelines cannot distinguish a removed note from one that never existed', withLorebin, () => {
  checkout(empty, cli => {
    const initial = inventory(cli)
    const id = cli.run('add', 'Retracted observation', '--type', 'note')
    const prior = inventory(cli).records[0]
    cli.run('remove', id)
    assert.deepEqual(inventory(cli), initial)
    const text = cli.raw('--read-only', 'show', id, '--revision', prior.revision, '--format', 'markdown')
    assert.equal(text, prior.body)
  })
})

function row(id, revision) {
  return { id, revision, kind: 'note' }
}

test('Identical local sequences can give different intermediate project answers', () => {
  const first = row('A', 'four')
  const second = row('B', 'five')
  const corrections = [row('A', 'nine'), row('B', 'ten')]
  function sequence(order) {
    const store = start('studio', [first, second])
    for (const change of order) publish(store, [change])
    return store
  }
  const left = sequence(corrections)
  const right = sequence(corrections.toReversed())
  const local = store => [...store.memories.values()].map(m => m.events.map(e => e.revision))
  const lookup = (id, version) => version
  assert.deepEqual(local(left), local(right))
  assert.deepEqual(view(left, lookup), view(right, lookup))
  assert.notDeepEqual(view(left, lookup, 1), view(right, lookup, 1))
})

test('Missing members, whole positions, duplicate writes and lost revisions must withhold the view', () => {
  const store = start('studio', [row('A', 'a'), row('B', 'b')])
  publish(store, [row('A', 'a1'), row('B', 'b1')])
  publish(store, [row('A', 'a2')])
  publish(store, [row('B', null)])
  const lookup = (id, version) => version
  const answer = (s, position) => view(s, lookup, position).records.map(r => r.revision)
  assert.deepEqual(answer(store, 0), ['a', 'b'])
  assert.deepEqual(answer(store, 1), ['a1', 'b1'])
  assert.deepEqual(answer(store), ['a2'])
  assert.deepEqual(view(store, lookup, 4), { status: 'unavailable' })
  for (const mutate of [
    s => s.memories.get('A').events.shift(),
    s => s.memories.get('B').events.splice(1, 1),
    s => s.memories.get('A').events.pop(),
    s => s.memories.get('B').events.pop()
  ]) {
    const damaged = structuredClone(store)
    mutate(damaged)
    assert.deepEqual(view(damaged, lookup), { status: 'unavailable' })
  }
  const duplicate = structuredClone(store)
  duplicate.memories.get('B').events.push({ position: 3, width: 1, revision: 'b2' })
  assert.deepEqual(view(duplicate, lookup), { status: 'conflict' })
  assert.deepEqual(answer(duplicate, 1), ['a1', 'b1'])
  const missing = (id, version) => version === 'b1' ? undefined : version
  assert.deepEqual(view(store, missing, 1), { status: 'unavailable' })
  assert.equal(view(store, missing, 3).status, 'ok')
})

test('A trusted checkpoint catches a mix of histories that positions and transaction sizes miss', () => {
  function branch(value) {
    const store = start('studio', [])
    publish(store, [row('A', value), row('B', value)])
    return store
  }
  const left = branch('four')
  const right = branch('nine')
  const mixed = structuredClone(left)
  mixed.memories.set('B', right.memories.get('B'))
  const lookup = (id, version) => version
  const result = view(mixed, lookup)
  assert.deepEqual(result.records.map(record => record.body), ['four', 'nine'])
  const stamps = ['baseline', 'update'].map(request => ({
    request, actor: 'owner', recorded: '2026-03-06T15:00:00Z'
  }))
  const candidate = rebuild(mixed, lookup, stamps)
  assert.equal(journal.read(candidate, 1).status, 'ok')
  for (const original of [left, right]) {
    const packet = rebuild(original, lookup, stamps)
    const trusted = packet.entries[1].head
    assert.equal(journal.read(packet, 1, trusted).status, 'ok')
    assert.deepEqual(journal.read(candidate, 1, trusted), { status: 'conflict' })
  }
  const altered = structuredClone(stamps)
  altered[1].actor = 'other'
  const trusted = rebuild(left, lookup, stamps).entries[1].head
  assert.deepEqual(journal.read(rebuild(left, lookup, altered), 1, trusted), { status: 'conflict' })
})

function answers(cli, ids) {
  const { query } = cli
  const site = ['--context', 'site=studio']
  const result = {}
  if (ids.note) {
    const { tags, links } = query('show', ids.note)
    result.note = { tags, links }
  }
  if (ids.fact) {
    const { actions, assessments } = query('timeline', ids.fact, ...site)
    result.fact = { actions, assessments }
  }
  if (ids.base) {
    const { status, data, ids: approvals, fallbacks } = query('resolve', 'retention', ...site)
    result.rule = { status, data, approvals, fallbacks }
  }
  if (ids.task) result.outcome = query('show', ids.task).workflow.result
  if (ids.dependent) result.unmet = query('show', ids.dependent).unresolved
  return result
}

function rebuild(store, lookup, stamps) {
  const groups = stamps.map(() => [])
  for (const [id, { kind, events }] of store.memories) {
    let base = null
    for (const { position, revision } of events) {
      const body = revision === null ? null : lookup(id, revision)
      groups[position].push({ id, kind, base, revision, body })
      base = revision
    }
  }
  let packet
  for (const [position, { request, actor, recorded }] of stamps.entries()) {
    const changes = groups[position].sort((a, b) => a.id < b.id ? -1 : a.id > b.id ? 1 : 0)
    const metadata = { request, actor, recorded, changes }
    packet = position === 0 ? journal.begin(store.project, metadata) :
      journal.append(packet, { ...metadata, parent: packet.entries.at(-1).head })
  }
  return packet
}

test('Both views use one selector across all four types, links, plan phases and removal', withLorebin, t => {
  const ids = {}
  const observations = []
  const store = start(empty.project, [])
  const { lookup, packet } = checkout(empty, cli => {
    let packet
    function save(id, removed = false) {
      if (id) {
        const { type, revision } = removed ? { type: 'note', revision: null } : cli.query('show', id).record
        publish(store, [{ id, kind: type, revision }])
      }
      const current = inventory(cli)
      const metadata = { request: 'study-' + observations.length, actor: 'owner', recorded: new Date().toISOString() }
      packet = capture(current, metadata, packet, packet?.entries.at(-1).head, id ? [id] : [])
      const result = answers(cli, ids)
      observations.push({ idMap: { ...ids }, current, result })
      return result
    }
    function add(name, ...args) {
      ids[name] = cli.run('add', ...args)
      save(ids[name])
      return ids[name]
    }
    function change(command, id, ...args) {
      const output = cli.run(command, id, ...args)
      return { output, result: save(id) }
    }
    save()
    const site = ['--context', 'site=studio']
    const fact = add('fact', 'Exports finish in seven days', '--type', 'fact', ...site)
    const note = add('note', 'Export took four days', '--type', 'note', ...site)
    const first = change('timeline', fact, '--assess', 'consistent', '--note', note)
    assert.equal(first.result.fact.assessments[0].standing, 'current')
    const tagged = change('edit', note, '--add-tag', 'urgent')
    assert.deepEqual(tagged.result.note.tags, ['urgent'])
    assert.equal(tagged.result.fact.assessments[0].standing, 'current')
    change('edit', note, '--remove-tag', 'urgent')
    const correction = change('edit', note, '--title', 'Export took nine days')
    assert.equal(correction.result.fact.assessments[0].standing, 'historical')
    change('timeline', fact, '--assess', 'contrary', '--note', note)
    change('timeline', fact, '--withdraw', '--assessment', first.output)
    const linked = change('link', note, 'supports', fact)
    assert.equal(linked.result.note.links[0].target, fact)
    assert.deepEqual(change('unlink', note, 'supports', fact).result.note.links, [])
    const plan = change('timeline', fact, '--plan', 'audit')
    assert.equal(plan.result.fact.actions.at(-1).started, null)
    const running = change('timeline', fact, '--start', plan.output)
    assert.ok(running.result.fact.actions.at(-1).started)
    assert.equal(running.result.fact.actions.at(-1).completed, null)
    const ended = change('timeline', fact, '--complete', plan.output, '--data', '{"signal":"watch"}')
    assert.equal(ended.result.fact.actions.at(-1).data.signal, 'watch')
    const cancel = change('timeline', fact, '--plan', 'followup')
    change('timeline', fact, '--cancel', cancel.output)
    const setting = ['--type', 'rule', '--subject', 'retention', '--data']
    const base = add('base', 'Default retention', ...setting, '{"days":14}')
    const rule = add('exception', 'Studio retention', ...setting, '{"days":7}', '--extends', base, ...site)
    const held = change('timeline', rule, '--hold', '--fallback', base)
    assert.equal(held.result.rule.data.days, 14)
    assert.equal(change('timeline', rule, '--release', held.output).result.rule.data.days, 7)
    const task = add('task', 'Approve cleanup')
    add('dependent', 'Remove source files', '--requires', task)
    for (const outcome of ['cancelled', 'completed']) {
      cli.run('finish', cli.run('claim', task), '--result', outcome)
      assert.deepEqual(save(task).unmet, outcome === 'completed' ? [] : [task])
      assert.deepEqual(change('reopen', task).result.unmet, [task])
    }
    const temporary = add('temporary', 'Temporary measurement', '--type', 'note')
    cli.run('remove', temporary)
    save(temporary, true)
    const lookup = revisions(cli, store)
    return { lookup, packet }
  })

  assert.equal(observations.length, 28)
  assert.equal(packet.entries.length, observations.length)
  assert.deepEqual(view(store, lookup), view(store, lookup, store.through))
  let count = 0
  for (const [position, { current, result, idMap }] of observations.entries()) {
    const copy = view(store, lookup, position)
    assert.equal(copy.status, 'ok')
    assert.deepEqual(copy.records, current.records)
    const expected = journal.read(packet, position)
    assert.deepEqual(new Map(copy.records.map(r => [r.id, r])), new Map(expected.records.map(r => [r.id, r])))
    checkout(copy, cli => {
      assert.deepEqual(inventory(cli), current)
      assert.deepEqual(answers(cli, idMap), result)
    })
    count += copy.records.length
  }
  const stamps = packet.entries.map(({ request, actor, recorded }) => ({ request, actor, recorded }))
  assert.deepEqual(rebuild(store, lookup, stamps), packet)
  t.diagnostic(observations.length + ' positions, ' + count + ' record comparisons')
})
