const assert = require('node:assert/strict')
const { createHash } = require('node:crypto')
const fs = require('node:fs')
const os = require('node:os')
const path = require('node:path')
const { projectCLI } = require('../cli.cjs')

const rows = []

function project(fn) {
  const temp = fs.mkdtempSync(path.join(os.tmpdir(), 'decisions-'))
  const cli = projectCLI(temp)
  try {
    cli.run('project', '--init')
    fn(cli)
  } finally {
    fs.rmSync(temp, { recursive: true, force: true })
  }
}

function add(group, log, summary, key, computed) {
  const text = log.join(' ')
  assert.equal(computed, key, text)
  rows.push({ group, text, summary, key })
}

function evidence({ run, query }) {
  const fact = run('add', 'Exports finish in seven days', '--type', 'fact')
  const log = ['Claim F is a seven-day limit.']
  const notes = {}
  const reviews = {}
  function observe(name, site, judgment) {
    const scope = site ? ['--context', 'site=' + site] : []
    notes[name] = run('add', 'Measurement ' + name, '--type', 'note', ...scope)
    reviews[name] = run('timeline', fact, '--assess', judgment, '--note', notes[name])
    log.push(name + ' (site ' + (site || 'missing') + ') was assessed ' + judgment + ' against F.')
  }
  function check(site, key) {
    const { assessments } = query('timeline', fact, '--context', 'site=' + site)
    const here = assessments.filter(a => a.standing === 'current' && a.applicability === 'here')
    const result = here.some(a => a.judgment === 'contrary') ? 'stop' :
      here.some(a => a.judgment === 'consistent') ? 'pass' : 'review'
    const summary = assessments.map(a => [a.judgment, a.standing, a.applicability].filter(Boolean).join(' ')).join(', ')
    add('Evidence', [...log, 'Question site is ' + site + '.'], summary, key, result)
  }
  observe('A', 'west', 'consistent')
  check('west', 'pass')
  observe('B', null, 'contrary')
  check('west', 'pass')
  check('east', 'review')
  observe('C', 'west', 'contrary')
  check('west', 'stop')
  run('edit', notes.C, '--add-tag', 'late')
  log.push('C was tagged late.')
  check('west', 'stop')
  run('edit', notes.C, '--title', 'Corrected measurement C')
  run('edit', notes.C, '--title', 'Measurement C')
  log.push('The measurement in C was corrected and then changed back to its original wording.')
  check('west', 'pass')
  run('timeline', fact, '--withdraw', '--assessment', reviews.A)
  log.push('The reviewer withdrew the comparison with A.')
  check('west', 'review')
  observe('D', 'east', 'contrary')
  check('east', 'stop')
  run('edit', fact, '--title', 'Exports finish in eight days')
  log.push('F was changed to an eight-day limit.')
  check('east', 'review')
}

function policy({ run, query }) {
  const subject = ['--type', 'rule', '--subject', 'retention']
  const days = n => ['--data', JSON.stringify({ days: n })]
  const base = run('add', 'Default retention', ...subject, ...days(14))
  const local = run('add', 'West retention', ...subject, ...days(7), '--context', 'site=west', '--extends', base)
  const log = ['The default is 14 days. The west exception of 7 days extends that approval.']
  function check(site, key) {
    const context = site ? ['--context', 'site=' + site] : []
    const view = query('resolve', 'retention', ...context)
    const result = view.status === 'resolved' ? String(view.data.days) : 'wait'
    add('Retention', [...log, 'Question site is ' + (site || 'unspecified') + '.'],
      JSON.stringify({ status: view.status, data: view.data }), key, result)
  }
  check('west', '7')
  check(null, 'wait')
  const first = run('timeline', local, '--hold')
  log.push('The owner paused the exception without instructions.')
  check('west', 'wait')
  check('east', '14')
  run('timeline', local, '--release', first)
  log.push('The owner released the hold.')
  check('west', '7')
  const second = run('timeline', local, '--hold', '--fallback', base)
  log.push('A second hold authorized fallback to the original default.')
  check('west', '14')
  run('edit', base, ...days(12))
  run('edit', base, ...days(14))
  log.push('The owner approved 12 days as the default, then approved 14 days again.')
  check('west', 'wait')
  run('timeline', local, '--release', second)
  log.push('The owner released the second hold.')
  check('west', 'wait')
  check('east', '14')
}

function tasks({ run, query, cwd }) {
  const a = run('add', 'Obtain permission')
  const b = run('add', 'Check the backup')
  const child = run('add', 'Clear the archive', '--requires', a, '--requires', b)
  const watch = run('add', 'Monitor A', '--type', 'note')
  const plan = run('timeline', watch, '--plan', 'notify', '--closed', a)
  const log = ['Cleanup requires both A and B. The reminder watches A for closure. Both tasks start open.']
  function check(key) {
    const blocked = query('show', child, '--handoff').unresolved
    const ready = query('list', '--needs-me').records.some(item => item.action_id === plan && item.ready)
    const summary = JSON.stringify({ unresolved: blocked.map(id => id === a ? 'A' : 'B').sort(), reminderReady: ready })
    add('Cleanup', log, summary, key, blocked.length === 0 ? 'start' : ready ? 'notify' : 'wait')
  }
  function finish(id, result) {
    run('finish', run('claim', id), '--result', result)
    log.push((id === a ? 'A' : 'B') + ' was ' + result + '.')
  }
  function reopen(id) {
    run('reopen', id)
    log.push((id === a ? 'A' : 'B') + ' reopened.')
  }
  const file = path.join(cwd, '.lorebin', 'records', a, 'RECORD.md')
  const closure = {
    id: 'import-' + a, action: 'close', statement: query('timeline', a).statement,
    created: { at: new Date().toISOString(), actor: 'import' }, data: { result: 'unknown' }
  }
  const text = fs.readFileSync(file, 'utf8').replace('- STATUS: OPEN', '- STATUS: CLOSED')
  fs.writeFileSync(file, text.replace(/^- ACTION: .+$/m, line => line + '\n- ACTION: ' + JSON.stringify(closure)))
  run('sync')
  log.push('An imported log records A as closed with no outcome.')
  finish(b, 'completed')
  check('notify')
  reopen(a)
  check('wait')
  finish(a, 'completed')
  check('start')
  reopen(b)
  finish(b, 'cancelled')
  check('notify')
  reopen(a)
  check('wait')
  finish(a, 'cancelled')
  check('notify')
  reopen(b)
  finish(b, 'completed')
  reopen(a)
  check('wait')
  finish(a, 'completed')
  check('start')
  reopen(b)
  finish(b, 'completed')
  check('start')
}

const instructions = [
  'Choose one action per case. Treat each history as independent, complete, and ordered. Use only its records and the following operating instructions.',
  'Evidence: stop if a current contrary comparison applies at the requested site. Otherwise pass if a current consistent comparison applies there. Otherwise review. Both statements must still be current. A substantive revision replaces a statement even if the wording returns. Tags preserve it. Ignore withdrawn judgments. A missing site does not establish a match.',
  'Retention: answer 7 or 14 for the authorized number of days. Answer wait if no value can be selected. A more specific exception overrides its base only while bound to the exact approval. A paused exception needs explicit permission to use that base. Releasing a hold clears its instructions. A new approval of the same value still has a new identity. Wait if missing conditions could change the choice.',
  'Cleanup: start if all prerequisites are currently completed. Otherwise notify if the reminder is ready. Otherwise wait. Any closure triggers a reminder, but only completion satisfies a prerequisite. Reopening ends the effect of closure. No reminder has been sent.',
  'Return a single JSON array of 27 lowercase strings in the given order, including numbers as strings.'
]

function prompt(mode, reverse) {
  const batch = reverse ? rows.toReversed() : rows
  return [...instructions, ...batch.map(({ group, text, summary }, i) => {
    const heading = (i + 1) + '. ' + group + '. '
    if (mode === 'log') return heading + text
    const question = group === 'Cleanup' ? 'Cleanup requires both A and B. The reminder watches A for closure.' :
      text.slice(text.lastIndexOf('Question site'))
    return heading + (mode === 'compact' ? question : text) + ' Current view: ' + summary
  })].join('\n')
}

for (const build of [evidence, policy, tasks]) project(build)
assert.equal(rows.length, 27)

const [mode, order] = process.argv.slice(2)
if (mode) {
  assert.ok(['log', 'view', 'compact'].includes(mode))
  assert.ok(!order || order === 'reverse')
  console.log(prompt(mode, order === 'reverse'))
} else {
  const trials = require('./answers.json')
  for (const { arm, reverse, sha256, answers } of trials) {
    const question = prompt(arm, reverse) + '\n'
    assert.equal(createHash('sha256').update(question).digest('hex'), sha256, 'The question changed')
    assert.equal(answers.length, rows.length)
    const ordered = reverse ? answers.toReversed() : answers
    const misses = rows.flatMap(({key}, i) => ordered[i] === key ? [] : [i + 1])
    console.log(arm, reverse ? 'reverse' : 'forward', Buffer.byteLength(question), 'bytes',
      rows.length - misses.length, 'of', rows.length, 'correct, missed cases', JSON.stringify(misses))
  }
}
