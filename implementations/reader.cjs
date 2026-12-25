const assert = require('node:assert/strict')
const { isDeepStrictEqual } = require('node:util')

function applicability(fact, note, query) {
  const keys = new Set([...Object.keys(fact), ...Object.keys(query)])
  let missing = keys.size === 0
  for (const key of keys) {
    const values = [fact, query, note].filter(x => Object.hasOwn(x, key)).map(x => x[key])
    if (new Set(values).size > 1) return 'elsewhere'
    if (!Object.hasOwn(note, key)) missing = true
  }
  return missing ? 'unknown' : 'here'
}

function changeApproval(rule, change) {
  const { op, id, hold, fallback } = change
  if (rule.state === 'withdrawn') return false
  if (op === 'release') {
    if (rule.state !== 'paused' || hold !== rule.hold || Object.hasOwn(change, 'fallback')) return false
    rule.state = 'active'
  } else {
    if (Object.hasOwn(change, 'fallback') && !['block', rule.extends].includes(fallback)) return false
    if (op === 'withdraw') rule.state = 'withdrawn'
    else if (op === 'hold' && id && rule.state === 'active') rule.state = 'paused'
    else return false
  }
  rule.hold = op === 'hold' ? id : undefined
  rule.fallback = fallback
  return true
}

function history(initial) {
  const items = new Map()
  const assessments = new Map()
  const ids = new Set()
  function reserve(id) {
    assert.ok(id && !ids.has(id))
    ids.add(id)
  }
  function publish(id, type) {
    reserve(id)
    const state = type === 'task' ? 'open' : type === 'rule' ? 'active' : 'current'
    items.set(id, { type, statement: id, state })
  }
  for (const [id, type] of Object.entries(initial)) publish(id, type)

  function read(id) {
    const assessment = assessments.get(id)
    if (assessment) {
      if (assessment.withdrawn) return 'withdrawn'
      for (const [endpoint, statement] of assessment.references) {
        if (read(endpoint) !== 'current' || items.get(endpoint).statement !== statement) return 'historical'
      }
      return 'current'
    }
    const item = items.get(id)
    assert.ok(item, id)
    if (item.successor && item.state !== 'withdrawn') return 'replaced'
    return item.state
  }

  function apply(change) {
    const { op, target, id, note, judgment, result } = change
    const assessment = assessments.get(target)
    if (assessment) {
      assert.equal(op, 'withdraw')
      assert.ok(!assessment.withdrawn)
      assessment.withdrawn = true
      return
    }
    const item = items.get(target)
    assert.ok(item, target)
    if (op === 'assess') {
      assert.equal(item.type, 'fact')
      assert.equal(items.get(note)?.type, 'note')
      assert.equal(read(target), 'current')
      assert.equal(read(note), 'current')
      assert.ok(['consistent', 'contrary', 'inconclusive'].includes(judgment))
      const references = [target, note].map(key => [key, items.get(key).statement])
      reserve(id)
      assessments.set(id, { references, judgment, withdrawn: false })
    } else if (op === 'revise' || op === 'tag') {
      assert.equal(read(target), 'current')
      assert.ok(['note', 'fact'].includes(item.type))
      if (op === 'revise') {
        reserve(id)
        item.statement = id
      }
    } else if (op === 'supersede') {
      assert.ok(['note', 'fact', 'rule'].includes(item.type))
      assert.equal(item.successor, undefined)
      publish(id, item.type)
      item.successor = id
    } else if (op === 'close' || op === 'reopen') {
      assert.equal(item.type, 'task')
      if (op === 'close') {
        assert.equal(item.state, 'open')
        assert.ok(['completed', 'cancelled', 'unknown'].includes(result))
        item.state = result
      } else {
        assert.notEqual(item.state, 'open')
        item.state = 'open'
      }
    } else {
      assert.equal(item.successor, undefined)
      assert.notEqual(item.state, 'withdrawn')
      if (item.type === 'rule') {
        if (id) reserve(id)
        assert.ok(changeApproval(item, change))
      } else {
        assert.equal(op, 'withdraw')
        assert.notEqual(item.type, 'task')
        item.state = 'withdrawn'
      }
    }
  }

  return { apply, read }
}

function views({ baseline, latest, changes, queries }) {
  const positions = new Map()
  for (const change of changes) {
    positions.set(change.at, positions.has(change.at) ? null : change)
  }
  return queries.map(({ at = latest, read = 'revisions', target }) => {
    if (at < baseline || at > latest) return 'unavailable'
    const records = new Map()
    for (let position = baseline; position <= at; position++) {
      const change = positions.get(position)
      if (change === undefined) return 'unavailable'
      if (change === null) return 'conflict'
      const writes = Object.entries(change.set)
      if (change.size !== undefined && change.size !== writes.length) return 'unavailable'
      for (const [id, revision] of writes) {
        if (revision === null) records.delete(id)
        else records.set(id, revision)
      }
    }
    if (read === 'revisions') return Object.fromEntries([...records].map(([id, r]) => [id, r.rev]))
    const item = records.get(target)
    if (!item) return 'absent'
    if (read === 'tags') return item.tags ?? []
    if (read === 'approved') return item.submission !== undefined && item.approved === item.submission
    if (read === 'check') {
      const { id, started, result = null, note = null } = item.check
      const phase = result !== null ? 'ended' : started ? 'in_progress' : 'planned'
      return [id, phase, result, note]
    }
    if (read === 'standing') {
      const { fact, note, observation } = item.assessment
      if (item.statement !== fact) return 'historical'
      if (!records.has(note)) return 'unavailable'
      return records.get(note).statement === observation ? 'current' : 'historical'
    }
    if (read === 'unmet') {
      const required = item.requires ?? []
      if (required.some(id => !records.has(id))) return 'unavailable'
      if (required.some(id => records.get(id).actions?.length)) return 'unsupported'
      return required.filter(id => records.get(id).result !== 'completed')
    }
    if (read === 'choice') {
      const base = records.get(item.base)
      return base ? ruleChoice(base.approval, item) : 'unavailable'
    }
    return 'unsupported'
  })
}

function transactions({ initial, steps }) {
  const generations = { ...initial }
  const accepted = new Map()
  return steps.map(request => {
    const { id, expected } = request
    let outcome = 'rejected'
    if (accepted.has(id)) {
      if (isDeepStrictEqual(accepted.get(id), request)) outcome = 'replayed'
    } else if (Object.entries(expected).every(([key, value]) => generations[key] === value)) {
      for (const key of Object.keys(expected)) generations[key]++
      accepted.set(id, request)
      outcome = 'applied'
    }
    return [outcome, accepted.size, { ...generations }]
  })
}

function cycles({ links, add }) {
  const graph = new Map()
  for (const [from, to] of [...links, ...add]) {
    if (!graph.has(from)) graph.set(from, [])
    graph.get(from).push(to)
  }
  for (const [from, to] of add) {
    const reachable = new Set([to])
    for (const id of reachable) {
      if (id === from) return 'rejected'
      for (const next of graph.get(id) ?? []) reachable.add(next)
    }
  }
  return 'applied'
}

function replacements({ target, available, supersedes }) {
  const seen = new Set()
  while (available.includes(target)) {
    if (seen.has(target)) return 'conflict'
    seen.add(target)
    const successors = new Set()
    for (const [next, previous] of supersedes) {
      if (previous === target) successors.add(next)
    }
    if (successors.size === 0) return { id: target }
    if (successors.size > 1) return 'conflict'
    target = successors.values().next().value
  }
  return 'unavailable'
}

function ruleChoice(base, rule) {
  if (rule.fallback === 'block') return 'blocked'
  if (base !== rule.extends) return 'review'
  if (rule.state === 'active') return 'exception'
  return rule.fallback === base ? 'base' : 'review'
}

function ruleTrace(base, local, steps) {
  const ids = new Set()
  const rule = { ...local, state: 'active' }

  function observe(outcome) {
    return [outcome, rule.state, ids.size, ruleChoice(base, rule)]
  }

  const rows = []
  for (const change of steps) {
    const { id, target, actor, expected } = change
    if (!id || ids.has(id) || expected !== ids.size || actor !== local.owner ||
        target !== local.id || !changeApproval(rule, change)) {
      rows.push(observe('rejected'))
      continue
    }
    ids.add(id)
    rows.push(observe('applied'))
  }
  return rows
}

const verbs = {
  task: { task: 'requires', note: 'produces', fact: 'tests', rule: 'implements' },
  note: { task: 'prompts', note: 'revisits', fact: 'supports', rule: 'assesses' },
  fact: { task: 'guides', note: 'explains', fact: 'qualifies', rule: 'informs' },
  rule: { task: 'mandates', note: 'governs', fact: 'assumes', rule: 'extends' }
}

const allowed = {
  supersedes: ['revisits', 'qualifies', 'extends'],
  contradicts: ['qualifies'],
  constraint: ['assumes'],
  revision: ['supports']
}

const readers = {
  views,
  transactions,
  cycles,
  replacements,
  histories({ initial, steps }) {
    const view = history(initial)
    return steps.map(step => {
      view.apply(step)
      return Object.fromEntries(step.read.map(id => [id, view.read(id)]))
    })
  },
  applicability({ fact, note, query }) {
    return applicability(fact, note, query)
  },
  rules({ base, local, steps }) {
    return ruleTrace(base, local, steps)
  },
  tasks({ history: results }) {
    const view = history({ T: 'task' })
    for (const result of results) {
      view.apply({ op: result === 'reopen' ? 'reopen' : 'close', target: 'T', result })
    }
    return { closed: view.read('T') !== 'open', satisfied: view.read('T') === 'completed' }
  },
  relationships({ from, to, properties = [] }) {
    const verb = verbs[from][to]
    return properties.every(key => allowed[key]?.includes(verb)) ? verb : null
  }
}

function answer(input) {
  return Object.fromEntries(Object.entries(input).map(([group, cases]) => [group, cases.map(readers[group])]))
}

if (require.main === module) {
  const input = JSON.parse(require('node:fs').readFileSync(0, 'utf8'))
  console.log(JSON.stringify(answer(input)))
}

module.exports = { answer, applicability }
