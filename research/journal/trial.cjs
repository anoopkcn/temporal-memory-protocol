const assert = require('node:assert/strict')
const { spawnSync } = require('node:child_process')
const { read } = require('./journal.cjs')
const { capture, checkout, files, inventory } = require('./lorebin.cjs')

function receive(history, position, head, tasks = false) {
  const args = [require.resolve('./reader.py'), '-', String(position)]
  if (head !== undefined) args.push(head)
  if (tasks) args.push('--tasks')
  const result = spawnSync('python3', args, {
    input: JSON.stringify(history), encoding: 'utf8', maxBuffer: 64 << 20, timeout: 15000, killSignal: 'SIGKILL'
  })
  if (result.error) throw result.error
  assert.ok(result.stdout, result.stderr)
  const view = JSON.parse(result.stdout)
  assert.equal(result.status, view.status === 'ok' ? 0 : 1, result.stderr)
  return view
}

function decisions(cli, records) {
  const tasks = {}
  for (const { id, kind } of records) {
    if (kind !== 'task') continue
    const { workflow, unresolved } = cli.query('show', id)
    tasks[id] = { result: workflow.result, unresolved: unresolved.toSorted() }
  }
  return tasks
}

function exercise(cli, save) {
  const original = save()
  const prerequisite = Object.keys(original).find(key =>
    original[key].result === 'unknown' && !original[key].unresolved.length)
  assert.ok(prerequisite, 'This trial needs an imported closed task with no unmet prerequisites')
  const dependent = cli.run('add', 'Start only after completion', '--requires', prerequisite)
  assert.deepEqual(save(dependent)[dependent].unresolved, [prerequisite])
  for (const result of ['cancelled', 'completed']) {
    cli.run('reopen', prerequisite)
    assert.deepEqual(save(prerequisite)[dependent].unresolved, [prerequisite])
    cli.run('finish', cli.run('claim', prerequisite), '--result', result)
    const tasks = save(prerequisite)
    assert.equal(tasks[prerequisite].result, result)
    assert.deepEqual(tasks[dependent].unresolved, result === 'completed' ? [] : [prerequisite])
  }
  cli.run('reopen', prerequisite)
  assert.deepEqual(save(prerequisite)[dependent].unresolved, [prerequisite])
}

function trial(root) {
  const source = files(root)
  const observations = []
  let history
  checkout(source, cli => {
    function save(...changed) {
      const current = inventory(cli)
      if (!history) {
        const originals = current.records.map(({ id, body }) => ({ id, body }))
        assert.deepEqual(originals, source.records)
      }
      const request = 'trial-' + observations.length
      const metadata = { request, actor: 'owner', recorded: new Date().toISOString() }
      history = capture(current, metadata, history, history?.entries.at(-1).head, changed)
      const tasks = decisions(cli, current.records)
      observations.push({ ...current, tasks, head: history.entries.at(-1).head })
      return tasks
    }
    exercise(cli, save)
  })
  let comparisons = 0
  let revisions = 0
  for (const [position, { project, records, tasks, head }] of observations.entries()) {
    const view = receive(history, position, head)
    assert.equal(view.status, 'ok')
    assert.deepEqual(view, read(history, position, head))
    assert.deepEqual(checkout(view, inventory), { project, records })
    const answers = receive(history, position, head, true)
    assert.deepEqual(answers, { status: 'ok', project, position, head, tasks })
    comparisons += Object.keys(tasks).length
    revisions += records.length
  }
  assert.deepEqual(files(root), source)
  return {
    baseline: source.records.length, positions: observations.length,
    taskComparisons: comparisons, recordComparisons: revisions,
    unknownAtBaseline: Object.values(observations[0].tasks).filter(item => item.result === 'unknown').length
  }
}

if (require.main === module) {
  const roots = process.argv.slice(2)
  assert.ok(roots.length, 'Supply at least one Lorebin project directory')
  for (const root of roots) console.log(root, trial(root))
}

module.exports = { decisions, exercise, receive, trial }
