const assert = require('node:assert/strict')
const { execFileSync } = require('node:child_process')
const cases = require('../examples/cases.json')

function split(group, row) {
  if (group === 'tasks') {
    const { history, closed, satisfied } = row
    return [{ history }, { closed, satisfied }]
  }
  if (group === 'histories' || group === 'rules' || group === 'transactions') {
    const { name, steps, ...input } = row
    input.steps = steps.map(({ expect, ...step }) => {
      if (group === 'histories') step.read = Object.keys(expect)
      return step
    })
    return [input, steps.map(step => step.expect)]
  }
  const { name, expect, ...input } = row
  return [input, expect]
}

function prepare(groups) {
  const input = {}
  const expected = {}
  for (const group of groups) {
    if (!Object.hasOwn(cases, group)) throw new Error('Unknown group ' + group)
    const pairs = cases[group].map(row => split(group, row))
    input[group] = pairs.map(([request]) => request)
    expected[group] = pairs.map(([, result]) => result)
  }
  return { input, expected }
}

function run(command, input) {
  const [file, ...args] = command
  const output = execFileSync(file, args, {
    input: JSON.stringify(input) + '\n',
    encoding: 'utf8',
    stdio: ['pipe', 'pipe', 'inherit']
  })
  return JSON.parse(output)
}

function check(actual, expected) {
  assert.deepEqual(Object.keys(actual).sort(), Object.keys(expected).sort(), 'Unexpected set of groups')
  for (const [group, rows] of Object.entries(expected)) {
    assert.ok(Array.isArray(actual[group]), group + ' must be an array')
    assert.equal(actual[group].length, rows.length, group + ' case count')
    rows.forEach((want, index) => {
      const row = cases[group][index]
      const label = group + ' case ' + (index + 1) + (row.name ? ' (' + row.name + ')' : '')
      assert.deepEqual(actual[group][index], want, label)
    })
  }
}

function main(args) {
  const usage = 'Usage: node conformance/check.cjs [--group NAME] [-- COMMAND ...]'
  let groups = Object.keys(cases)
  if (args[0] === '--group') {
    if (!args[1]) throw new Error(usage)
    groups = [args[1]]
    args = args.slice(2)
  }
  if (args.length && (args[0] !== '--' || !args[1])) throw new Error(usage)
  const command = args.length ? args.slice(1) : [process.execPath, require.resolve('../implementations/reader.cjs')]
  const { input, expected } = prepare(groups)
  const actual = run(command, input)
  check(actual, expected)
  for (const group of groups) console.log(group + ' passed (' + expected[group].length + ' cases)')
}

if (require.main === module) main(process.argv.slice(2))

module.exports = { prepare, run, check }
