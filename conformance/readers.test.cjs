const assert = require('node:assert/strict')
const { execFileSync } = require('node:child_process')
const { copyFileSync, mkdirSync, mkdtempSync, rmSync } = require('node:fs')
const { tmpdir } = require('node:os')
const { join } = require('node:path')
const test = require('node:test')
const { prepare, run, check } = require('./check.cjs')
const cases = require('../examples/cases.json')
const { answer } = require('../implementations/reader.cjs')

function python(input) {
  return run(['python3', require.resolve('../implementations/reader.py')], input)
}

test('Both readers answer every example without receiving expected answers', () => {
  const { input, expected } = prepare(Object.keys(cases))
  assert.doesNotMatch(JSON.stringify(input), /"(expect|closed|satisfied|name)":/)
  check(answer(input), expected)
  check(python(input), expected)
})

test('An external adapter needs only the runner and case file', t => {
  const cwd = mkdtempSync(join(tmpdir(), 'tmp-adapter-'))
  t.after(() => rmSync(cwd, { recursive: true, force: true }))
  for (const dir of ['conformance', 'examples']) mkdirSync(join(cwd, dir))
  copyFileSync(require.resolve('./check.cjs'), join(cwd, 'conformance/check.cjs'))
  copyFileSync(require.resolve('../examples/cases.json'), join(cwd, 'examples/cases.json'))
  const adapter = require.resolve('../implementations/reader.py')
  const args = ['conformance/check.cjs', '--group', 'tasks', '--', 'python3', adapter]
  const output = execFileSync(process.execPath, args, { cwd, encoding: 'utf8' })
  assert.equal(output.trim(), 'tasks passed (' + cases.tasks.length + ' cases)')
})

test('The checker rejects missing groups, missing answers and incorrect answers', () => {
  const { input, expected } = prepare(['tasks'])
  const result = answer(input)
  assert.throws(() => check({}, expected), /Unexpected set of groups/)
  result.tasks[0].satisfied = true
  assert.throws(() => check(result, expected), /tasks case 1/)
  result.tasks.pop()
  assert.throws(() => check(result, expected), /tasks case count/)
})

test('All 729 combinations of two condition keys yield the same applicability', () => {
  const values = [null, 'a', 'b']
  const maps = values.flatMap(site => values.map(os =>
    Object.fromEntries(Object.entries({ site, os }).filter(([, value]) => value !== null))))
  const applicability = maps.flatMap(fact => maps.flatMap(note => maps.map(query => ({ fact, note, query }))))
  assert.equal(applicability.length, 729)
  const expected = answer({ applicability }).applicability
  const actual = python({ applicability }).applicability
  assert.equal(actual.length, expected.length)
  applicability.forEach((row, i) => assert.equal(actual[i], expected[i], JSON.stringify(row)))
})

test('Stopping at any history step reproduces the answers up to that point', () => {
  const { input, expected } = prepare(['histories'])
  const histories = []
  const snapshots = []
  for (const [i, { initial, steps }] of input.histories.entries()) {
    for (let end = 1; end <= steps.length; end++) {
      histories.push({ initial, steps: steps.slice(0, end) })
      snapshots.push(expected.histories[i].slice(0, end))
    }
  }
  assert.deepEqual(answer({ histories }).histories, snapshots)
  assert.deepEqual(python({ histories }).histories, snapshots)
})

test('A historical query equals a current query on the same prefix', () => {
  const { input, expected } = prepare(['views'])
  const views = []
  const answers = []
  for (const [i, example] of input.views.entries()) {
    const { baseline, latest, changes, queries } = example
    for (const [j, { at = latest, ...question }] of queries.entries()) {
      if (at < baseline || at > latest) continue
      const prefix = changes.filter(change => change.at <= at).reverse()
      views.push({ ...example, latest: at, changes: prefix, queries: [question, { ...question, at }] })
      const result = expected.views[i][j]
      answers.push([result, result])
    }
  }
  assert.deepEqual(answer({ views }).views, answers)
  assert.deepEqual(python({ views }).views, answers)
})

test('Restoring a missing transaction recovers later views without changing earlier ones', () => {
  const first = { at: 0, set: { P: { rev: 'P1' }, D: { rev: 'D1', requires: ['P'] } } }
  const missing = { at: 1, set: { P: { rev: 'P2', result: 'completed' } } }
  const last = { at: 2, set: { D: { rev: 'D2' } } }
  const view = {
    types: { P: 'task', D: 'task' },
    baseline: 0,
    latest: 2,
    queries: [0, 1, 2].map(at => ({ at, read: 'unmet', target: 'D' }))
  }
  const views = [
    { ...view, changes: [first, last] },
    { ...view, changes: [first, last, missing] }
  ]
  const expected = [[['P'], 'unavailable', 'unavailable'], [['P'], [], []]]
  assert.deepEqual(answer({ views }).views, expected)
  assert.deepEqual(python({ views }).views, expected)
})

test('The same task revisions in different project orders can change earlier readiness', () => {
  const link = { D: { rev: 'D2', requires: ['P'] } }
  const complete = { P: { rev: 'P2', result: 'completed' } }
  const views = [[link, complete], [complete, link]].map(([first, second]) => ({
    types: { P: 'task', D: 'task' },
    baseline: 0,
    latest: 2,
    changes: [
      { at: 0, set: { P: { rev: 'P1' }, D: { rev: 'D1' } } },
      { at: 1, set: first },
      { at: 2, set: second }
    ],
    queries: [{ at: 1, read: 'unmet', target: 'D' }, { read: 'unmet', target: 'D' }, {}]
  }))
  const final = { P: 'P2', D: 'D2' }
  const expected = [[['P'], [], final], [[], [], final]]
  assert.deepEqual(answer({ views }).views, expected)
  assert.deepEqual(python({ views }).views, expected)
})
