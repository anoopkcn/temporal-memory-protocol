const assert = require('node:assert/strict')
const test = require('node:test')
const { execFileSync, spawnSync } = require('node:child_process')
const fs = require('node:fs')
const { join } = require('node:path')
const { begin, append, read } = require('./journal.cjs')
const { capture, checkout, inventory } = require('./lorebin.cjs')
const { receive } = require('./trial.cjs')
const { cliTestOptions } = require('../cli.cjs')

const withLorebin = cliTestOptions()
const actor = 'Mira'
const recorded = '2026-03-06T15:00:00Z'
const note = { id: 'N', kind: 'note', base: null, revision: 'v1', body: 'Monday: 4 days\r\n' }
const rule = { id: 'R', kind: 'rule', base: null, revision: 'v1', body: 'Keep for 7 days.' }
const baseline = begin('studio', { request: 'import', actor, recorded, changes: [note] })
const correction = {
  request: 'correct', actor, recorded, parent: baseline.entries[0].head,
  changes: [{ ...note, base: 'v1', revision: 'v2', body: 'Monday: 9 days\n\u00b1 1' }, rule]
}
const corrected = append(baseline, correction)
const removal = {
  request: 'remove', actor, recorded, parent: corrected.entries[1].head,
  changes: [{ ...rule, base: 'v1', revision: null, body: null }]
}
const history = append(corrected, removal)

function both(packet, position, head) {
  const view = read(packet, position, head)
  assert.deepEqual(receive(packet, position, head), view)
  return view
}

test('Both readers keep a tied correction and rule atomic and preserve a later removal', () => {
  const views = history.entries.map(({ position, head }) => both(history, position, head))
  assert.deepEqual(views.map(view => view.records.map(r => [r.id, r.revision, r.body])), [
    [['N', 'v1', note.body]],
    [['N', 'v2', correction.changes[0].body], ['R', 'v1', rule.body]],
    [['N', 'v2', correction.changes[0].body]]
  ])
  assert.equal(views[1].head, read(corrected, 1).head)
  assert.deepEqual(both(history, 3), { status: 'unavailable' })
  assert.deepEqual(both(history, -1), { status: 'unavailable' })
})

test('Retrying a change is harmless and a stale or competing write has no effect', () => {
  const original = structuredClone(history)
  assert.equal(append(history, correction), history)
  for (const edit of [
    { ...correction, actor: 'Rae' },
    { ...correction, request: 'other' },
    { ...removal, request: 'other', parent: history.entries[2].head, changes: [rule] },
    { ...correction, request: 'other', parent: history.entries[2].head, changes: [
      { ...note, base: 'v2', body: 'altered v1' }
    ] }
  ]) assert.throws(() => append(history, edit), /conflict/)
  for (const changes of [
    [rule, rule],
    [rule, { ...note, base: 'wrong', revision: 'v2' }],
    [{ ...note, kind: 'fact', base: 'v1', revision: 'v2' }]
  ]) assert.throws(() => append(baseline, { ...correction, changes }), /conflict/)
  assert.deepEqual(history, original)
  assert.equal(read(baseline, 0).records.length, 1)
})

test('A checkpoint distinguishes forks with identical records and different actors', () => {
  const fork = append(baseline, { ...correction, actor: 'Rae' })
  assert.deepEqual(both(fork, 1).records, both(history, 1).records)
  assert.deepEqual(both(fork, 1, corrected.entries[1].head), { status: 'conflict' })
})

test('A broken entry never leaks a partial answer and later damage leaves an earlier prefix intact', () => {
  for (const [status, mutate] of [
    ['unavailable', entries => entries.splice(1, 1)],
    ['unavailable', entries => delete entries[1].changes[1].body],
    ['unavailable', entries => entries.pop()],
    ['conflict', entries => entries.push(entries[1])],
    ['conflict', entries => entries[1].changes[0].body += ' changed'],
    ['conflict', entries => entries[1].changes.pop()],
    ['conflict', entries => entries[1].actor = 'Rae'],
    ['conflict', entries => entries[2].parent = entries[0].head],
    ['unsupported', entries => entries[1].changes[1].kind = 'other'],
    ['unsupported', entries => entries[1].newOperation = 'replace']
  ]) {
    const packet = structuredClone(history)
    mutate(packet.entries)
    assert.deepEqual(both(packet, 2), { status })
    assert.deepEqual(both(packet, 0), read(baseline, 0))
  }
  assert.deepEqual(both({ ...history, project: 'other' }, 2), { status: 'conflict' })
  assert.deepEqual(both({ ...history, format: 'future' }, 2), { status: 'unsupported' })
})

const empty = { project: 'p-0000000000000000', records: [] }

test('The capture command checks the project, prior head and exact set of affected memories', withLorebin, () => {
  checkout(empty, cli => {
    const file = join(cli.cwd, 'export.json')
    const exportCLI = (...args) => JSON.parse(execFileSync(process.execPath, [
      require.resolve('./lorebin.cjs'), ...args
    ], { encoding: 'utf8' }))
    const start = exportCLI('start', cli.cwd, actor, 'start')
    const head = start.entries[0].head
    fs.writeFileSync(file, JSON.stringify(start))
    const id = cli.run('add', 'Start review')
    const current = inventory(cli)
    const meta = { actor, recorded, request: 'add' }
    assert.throws(() => capture(current, meta, start, head, []), /affected memories/)
    assert.throws(() => capture(current, meta, start, 'stale', [id]), /checkpoint/)
    assert.throws(() => capture({ ...current, project: 'other' }, meta, start, head, [id]), /Different project/)
    const packet = exportCLI('append', cli.cwd, actor, 'add', file, head, id)
    fs.writeFileSync(file, JSON.stringify(packet))
    const view = both(packet, 1, packet.entries[1].head)
    assert.deepEqual(view.records, current.records)
    const cliView = execFileSync(process.execPath, [require.resolve('./journal.cjs'), file, '1'])
    assert.deepEqual(JSON.parse(cliView), view)
    fs.writeFileSync(file, '{"format":')
    for (const [cmd, reader] of [[process.execPath, 'journal.cjs'], ['python3', 'reader.py']]) {
      const result = spawnSync(cmd, [require.resolve('./' + reader), file, '0'])
      assert.equal(result.status, 1)
      assert.deepEqual(JSON.parse(result.stdout), { status: 'unavailable' })
    }
  })
})

test('Restoring an earlier view restores the evidence and permission that applied then', withLorebin, () => {
  checkout(empty, cli => {
    const { run } = cli
    const site = ['--context', 'site=studio']
    const fact = run('add', 'Exports finish within seven days', '--type', 'fact', ...site)
    const observation = run('add', 'Export took four days', '--type', 'note', ...site)
    run('timeline', fact, '--assess', 'consistent', '--note', observation)
    const setting = ['--type', 'rule', '--subject', 'retention', '--data']
    const base = run('add', 'Default retention', ...setting, '{"days":14}')
    const exception = run('add', 'Studio retention', ...setting, '{"days":7}', '--extends', base, ...site)
    const evidence = ({ query }) => {
      const { assessments } = query('timeline', fact, ...site)
      const { status, ids, data, fallbacks } = query('resolve', 'retention', ...site)
      return { assessments, status, ids, data, fallbacks }
    }
    const observed = []
    let packet
    function save(...changed) {
      const metadata = { actor: 'owner', recorded, request: String(observed.length) }
      packet = capture(inventory(cli), metadata, packet, packet?.entries.at(-1).head, changed)
      observed.push({ head: packet.entries.at(-1).head, result: evidence(cli) })
    }
    save()
    run('edit', observation, '--title', 'Export took nine days')
    save(observation)
    run('timeline', fact, '--assess', 'contrary', '--note', observation)
    save(fact)
    const hold = run('timeline', exception, '--hold', '--fallback', base)
    save(exception)
    run('timeline', exception, '--release', hold)
    save(exception)
    assert.equal(observed[0].result.assessments[0].standing, 'current')
    assert.equal(observed[1].result.assessments[0].standing, 'historical')
    assert.equal(observed[2].result.assessments[1].judgment, 'contrary')
    assert.deepEqual(observed.map(item => item.result.data.days), [7, 7, 7, 14, 7])
    for (const [position, { head, result }] of observed.entries()) {
      assert.deepEqual(checkout(both(packet, position, head), evidence), result)
    }
  })
})

test('The independent task reader checks prerequisites at the selected position', withLorebin, () => {
  checkout(empty, cli => {
    const first = cli.run('add', 'Approve cleanup')
    const second = cli.run('add', 'Remove files', '--requires', first)
    const start = capture(inventory(cli), { actor, recorded, request: 'start' })
    cli.run('finish', cli.run('claim', first))
    const finished = capture(inventory(cli), { actor, recorded, request: 'finish' },
      start, start.entries[0].head, [first])
    cli.run('reopen', first)
    const reopened = capture(inventory(cli), { actor, recorded, request: 'reopen' },
      finished, finished.entries[1].head, [first])
    const answers = reopened.entries.map(({ position, head }) => receive(reopened, position, head, true).tasks)
    assert.deepEqual(answers.map(tasks => tasks[second].unresolved), [[first], [], [first]])
    assert.deepEqual(answers.map(tasks => tasks[first].result), [null, 'completed', null])
    const items = inventory(cli)
    const incomplete = capture({ ...items, records: items.records.filter(row => row.id !== first) },
      { actor, recorded, request: 'incomplete' })
    assert.deepEqual(receive(incomplete, 0, undefined, true), { status: 'unavailable' })
    const unknown = items.records.find(row => row.id === first)
    unknown.body = unknown.body.replace('"action":"reopen"', '"action":"other"')
    const unsupported = capture(items, { actor, recorded, request: 'unsupported' })
    assert.deepEqual(receive(unsupported, 0, undefined, true), { status: 'unsupported' })
  })
})
