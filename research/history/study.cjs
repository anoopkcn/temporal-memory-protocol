const assert = require('node:assert/strict')
const test = require('node:test')
const { mkdtempSync, mkdirSync, writeFileSync, rmSync } = require('node:fs')
const { tmpdir } = require('node:os')
const { join } = require('node:path')
const { projectCLI, cliTestOptions } = require('../cli.cjs')

const withLorebin = cliTestOptions()

function asOf(journal, through, versions) {
  const ordered = journal.filter(change => change.position <= through).sort((a, b) => a.position - b.position)
  const selected = new Map()
  let previous = 0
  for (const { position, writes } of ordered) {
    if (position === previous) return { status: 'conflict' }
    if (position !== previous + 1) return { status: 'unavailable' }
    previous = position
    for (const [id, revision] of writes) {
      if (revision === null) selected.delete(id)
      else selected.set(id, revision)
    }
  }
  if (previous !== through) return { status: 'unavailable' }
  const records = new Map()
  for (const [id, revision] of selected) {
    if (!versions.has(revision)) return { status: 'unavailable' }
    records.set(id, versions.get(revision))
  }
  return { status: 'ok', records }
}

test('A correction about Monday enters the view on Friday, at its accepted position', () => {
  const versions = new Map([['A', 4], ['B', 9], ['R', 'paused']])
  const reading = { recorded: '2026-03-03', occurred: '2026-03-02', writes: [['N', 'A']] }
  const correction = { recorded: '2026-03-06', occurred: '2026-03-02', writes: [['N', 'B']] }
  const hold = { recorded: '2026-03-06', writes: [['rule', 'R']] }
  const number = (change, i) => ({ ...change, position: i + 1 })
  const first = [reading, correction, hold].map(number)
  const second = [reading, hold, correction].map(number)
  const answer = (journal, through) => Object.fromEntries(asOf(journal, through, versions).records)
  assert.deepEqual(answer(first.toReversed(), 1), { N: 4 })
  assert.deepEqual(answer(first, 2), { N: 9 })
  assert.deepEqual(answer(second, 2), { N: 4, rule: 'paused' })
  assert.deepEqual(answer(first, 3), answer(second, 3))
})

test('Missing changes, missing bodies and conflicting positions cannot produce a partial view', () => {
  const versions = new Map([['A', 4], ['B', 9]])
  const first = { position: 1, writes: [['N', 'A']] }
  const second = { position: 2, writes: [['N', 'B'], ['rule', 'R']] }
  const third = { position: 3, writes: [['rule', null]] }
  assert.equal(asOf([first, third], 3, versions).status, 'unavailable')
  assert.equal(asOf([first], 2, versions).status, 'unavailable')
  assert.equal(asOf([first, second], 2, versions).status, 'unavailable')
  assert.equal(asOf([first, second, { ...third, position: 2 }], 2, versions).status, 'conflict')
  assert.deepEqual(asOf([first, third], 1, versions).records, new Map([['N', 4]]))
  assert.deepEqual(asOf([first, second, third], 3, versions).records, new Map([['N', 9]]))
})

function checkout(t, records = new Map()) {
  const cwd = mkdtempSync(join(tmpdir(), 'tmp-history-'))
  t.after(() => rmSync(cwd, { recursive: true, force: true }))
  const cli = projectCLI(cwd)
  cli.run('project', '--init')
  for (const [id, text] of records) {
    const dir = join(cwd, '.lorebin', 'records', id)
    mkdirSync(dir)
    writeFileSync(join(dir, 'RECORD.md'), text)
  }
  if (records.size) cli.run('sync')
  return cli
}

test('An external journal lets the CLI re-evaluate previous project views from saved revisions', withLorebin, t => {
  const source = checkout(t)
  const { run, query } = source
  const journal = []
  const checkpoints = []
  const revision = id => query('show', id).record.revision
  function save(id) {
    journal.push({ position: journal.length + 1, writes: [[id, revision(id)]] })
    return id
  }
  const fact = save(run('add', 'Exports finish within seven days', '--type', 'fact', '--context', 'site=studio'))
  const note = save(run('add', 'Monday export took four days', '--type', 'note', '--context', 'site=studio'))
  run('timeline', fact, '--assess', 'consistent', '--note', note)
  save(fact)
  const base = save(run('add', 'Default retention', '--type', 'rule', '--subject', 'retention', '--data', '{"days":14}'))
  const rule = save(run('add', 'Studio retention', '--type', 'rule', '--subject', 'retention', '--data', '{"days":7}', '--context', 'site=studio', '--extends', base))
  const task = save(run('add', 'Obtain approval'))
  const dependent = save(run('add', 'Remove source files', '--requires', task))

  function view({ query }) {
    const decision = query('resolve', 'retention', '--context', 'site=studio')
    return {
      evidence: query('timeline', fact, '--context', 'site=studio').assessments,
      days: decision.data?.days,
      approvals: decision.ids,
      fallbacks: decision.fallbacks,
      result: query('show', task).workflow.result,
      unmet: query('show', dependent, '--handoff').unresolved
    }
  }
  function checkpoint(id) {
    if (id) save(id)
    const observed = view(source)
    checkpoints.push([journal.length, observed])
    return observed
  }
  const original = checkpoint()
  const claimRevision = revision(fact)
  run('edit', note, '--title', 'Monday export took nine days')
  const corrected = checkpoint(note)
  assert.equal(revision(fact), claimRevision)
  assert.equal(original.evidence[0].standing, 'current')
  assert.equal(corrected.evidence[0].standing, 'historical')
  run('timeline', fact, '--assess', 'contrary', '--note', note)
  assert.equal(checkpoint(fact).evidence[1].judgment, 'contrary')
  const hold = run('timeline', rule, '--hold', '--fallback', base)
  assert.equal(checkpoint(rule).days, 14)
  const dependentRevision = revision(dependent)
  run('finish', run('claim', task))
  assert.deepEqual(checkpoint(task).unmet, [])
  run('reopen', task)
  assert.deepEqual(checkpoint(task).unmet, [task])
  assert.equal(revision(dependent), dependentRevision)
  run('timeline', rule, '--release', hold)
  assert.equal(checkpoint(rule).days, 7)

  const versions = new Map()
  for (const { writes } of journal) {
    for (const [id, hash] of writes) {
      versions.set(hash, source.raw('show', id, '--revision', hash, '--format', 'markdown'))
    }
  }
  let latest
  for (const [position, observed] of checkpoints) {
    const snapshot = asOf(journal, position, versions)
    assert.equal(snapshot.status, 'ok')
    latest = checkout(t, snapshot.records)
    assert.deepEqual(view(latest), observed, 'position ' + position)
    const revisions = new Map(journal.slice(0, position).flatMap(change => change.writes))
    for (const [id, hash] of revisions) {
      assert.equal(latest.query('show', id).record.revision, hash)
    }
  }
  assert.deepEqual(view(latest), view(source))
  assert.ok(query('show', fact, '--history').some(row => row.revision === claimRevision))
  assert.ok(!latest.query('show', fact, '--history').some(row => row.revision === claimRevision))
})
