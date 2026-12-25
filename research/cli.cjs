const { execFileSync, spawnSync } = require('node:child_process')
const { join, resolve } = require('node:path')

const bin = process.env.LOREBIN_BIN ? resolve(process.env.LOREBIN_BIN) : 'lorebin'

function cliTestOptions() {
  if (!process.env.LOREBIN_BIN && spawnSync(bin, ['--version']).error?.code === 'ENOENT') {
    return { skip: 'This study needs Lorebin on PATH or LOREBIN_BIN' }
  }
  return {}
}

function projectCLI(cwd) {
  const env = { PATH: process.env.PATH, HOME: cwd, XDG_DATA_HOME: join(cwd, 'data'), LOREBIN_AGENT: 'owner' }
  const raw = (...args) => execFileSync(bin, args, { cwd, env, encoding: 'utf8', maxBuffer: 64 << 20 })
  const run = (...args) => raw(...args).trim()
  const query = (...args) => JSON.parse(run('--read-only', ...args, '--json')).result
  return { cwd, raw, run, query }
}

module.exports = { projectCLI, cliTestOptions }
