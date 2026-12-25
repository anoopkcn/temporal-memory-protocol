const assert = require('node:assert/strict')
const test = require('node:test')
const { run } = require('../../conformance/check.cjs')
const { answer } = require('../../implementations/reader.cjs')

const initial = [
  { id: 'F', kind: 'fact', title: 'Exports finish within seven days.' },
  { id: 'N', kind: 'note', title: 'Export 24 took four days.' },
  { id: 'R', kind: 'rule', title: 'Keep source files for seven days.' },
  { id: 'T', kind: 'task', title: 'Approve a change to the retention period.' }
]
const steps = [
  { id: 'link', op: 'link', target: 'N', statement: 'N', to: 'F', verb: 'supports', revision: 'F' },
  { id: 'A', op: 'assess', target: 'F', statement: 'F', note: 'N', noteStatement: 'N', judgment: 'consistent' },
  { id: 'N2', op: 'revise', target: 'N', statement: 'N2', text: 'Export 24 took nine days.' },
  { id: 'B', op: 'assess', target: 'F', statement: 'F', note: 'N', noteStatement: 'N2', judgment: 'contrary' },
  { id: 'C', op: 'close', target: 'T', statement: 'T', result: 'unknown' },
  { id: 'H', op: 'hold', target: 'R', statement: 'R' },
  { id: 'L', op: 'release', target: 'R', statement: 'R', hold: 'H' },
  { id: 'O', op: 'reopen', target: 'T', statement: 'T' },
  { id: 'D', op: 'close', target: 'T', statement: 'T', result: 'completed' },
  { id: 'F2', op: 'revise', target: 'F', statement: 'F2', text: 'Exports finish within ten days.' }
].map((step, i) => ({ pos: i + 1, actor: 'Mira', at: '2026-01-01T00:00:00Z', ...step }))

const original = { project: 'studio', through: steps.length, initial, steps }

function exchange(...packets) {
  return run(['python3', require.resolve('./receiver.py')], packets)
}

function views(packet) {
  const initial = Object.fromEntries(packet.initial.map(item => [item.id, item.kind]))
  const [link, ...changes] = packet.steps
  const pair = { from: initial[link.target], to: initial[link.to], properties: ['revision'] }
  const read = ['R', 'T']
  const history = changes.map(change => {
    if (change.op === 'assess') read.push(change.id)
    return { ...change, read: [...read] }
  })
  const result = answer({ histories: [{ initial, steps: history }], relationships: [pair] })
  assert.equal(result.relationships[0], link.verb)
  const judgments = changes.filter(change => change.op === 'assess')
  return [{ R: 'active', T: 'open' }, ...result.histories[0]].map(row => ({
    reviews: judgments.filter(a => a.id in row).map(a => [a.id, a.judgment, row[a.id]]),
    rule: row.R,
    task: row.T,
    satisfied: row.T === 'completed'
  }))
}

test('SQLite preserves a JavaScript history at all ten positions', () => {
  const [received] = exchange(original)
  assert.deepEqual(received.packet, original)
  assert.deepEqual(received.views, views(original))
  assert.deepEqual(views(received.packet), received.views)
  assert.deepEqual(received.views[3].reviews, [['A', 'consistent', 'historical'], ['B', 'contrary', 'current']])
  assert.equal(received.views[4].task, 'unknown')
  assert.equal(received.views[4].satisfied, false)
  assert.equal(received.views[5].rule, 'paused')
  assert.equal(received.views[6].rule, 'active')
  assert.equal(received.views[8].satisfied, true)
})

function change(id, fields) {
  return { ...original, steps: steps.map(step => step.id === id ? { ...step, ...fields } : step) }
}

test('The receiver withholds all answers for incomplete, ambiguous or unsupported imports', () => {
  const mutations = [
    [{ ...original, steps: steps.slice(0, -1) }, 'unavailable'],
    [{ ...original, steps: [steps[1], steps[0], ...steps.slice(2)] }, 'unavailable'],
    [change('D', { id: 'C' }), 'conflict'],
    [change('L', { hold: 'different-hold' }), 'conflict'],
    [change('link', { target: 'F', statement: 'F', to: 'N', revision: 'N' }), 'conflict'],
    [change('B', { noteStatement: 'N' }), 'unavailable'],
    [change('link', { revision: 'F2' }), 'unavailable'],
    [change('H', { op: 'suspend' }), 'unsupported'],
    [change('H', { fallback: 'block' }), 'unsupported'],
    [change('C', { result: 'finished' }), 'unsupported'],
    [change('B', { actor: null }), 'unavailable'],
    [change('O', { op: 'close', result: 'completed' }), 'conflict'],
    [{ ...original, initial: [...initial, { id: 'T2', kind: 'task', title: 'Review' }] }, 'unsupported']
  ]
  const results = exchange(...mutations.map(([packet]) => packet))
  assert.deepEqual(results, mutations.map(([, error]) => ({ error })))
})

test('A malformed packet does not prevent the next import', () => {
  const [missing, invalid, valid] = exchange(
    { ...original, initial: null }, { ...original, steps: [null], through: 1 }, original
  )
  assert.deepEqual(missing, { error: 'unavailable' })
  assert.deepEqual(invalid, { error: 'unavailable' })
  assert.deepEqual(valid.packet, original)
})

test('Final task and rule state and assessment standing can hide a changed judgment or task result', () => {
  const inputs = [original, change('B', { judgment: 'consistent' }), change('C', { result: 'completed' })]
  const [before, ...changed] = exchange(...inputs)
  function summary({ views }) {
    const { reviews, task, rule } = views.at(-1)
    return { task, rule, standing: reviews.map(row => row[2]) }
  }
  for (const after of changed) {
    assert.deepEqual(summary(after), summary(before))
    assert.notDeepEqual(after.packet, original)
    assert.notDeepEqual(after.views, before.views)
  }
})

test('Changing the reviewer preserves every sampled decision but changes the accepted history', () => {
  const [altered] = exchange(change('B', { actor: 'Lin' }))
  assert.deepEqual(views(original), altered.views)
  assert.notDeepEqual(altered.packet, original)
})
