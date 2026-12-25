const assert = require('node:assert/strict')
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
