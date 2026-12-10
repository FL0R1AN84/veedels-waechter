import { spawnSync } from 'node:child_process'
import { mkdirSync, mkdtempSync, rmSync, symlinkSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { afterEach, expect, it } from 'vitest'
import { scripts } from '../package.json'

const fixtures = []

afterEach(() => {
  for (const dir of fixtures.splice(0)) rmSync(dir, { recursive: true, force: true })
})

it.each([true, false])('starts both services with the optional PHP environment file present=%s', present => {
  const dir = mkdtempSync(join(tmpdir(), 'veedels-dev-test-'))
  fixtures.push(dir)
  const home = join(dir, 'home')
  const project = join(dir, 'project')
  const bin = join(project, 'node_modules', '.bin')
  mkdirSync(home)
  mkdirSync(bin, { recursive: true })
  writeFileSync(join(project, 'package.json'), JSON.stringify({ scripts }))
  symlinkSync(resolve('node_modules/concurrently'), join(project, 'node_modules', 'concurrently'))
  symlinkSync(resolve('node_modules/.bin/concurrently'), join(bin, 'concurrently'))
  for (const service of ['php', 'vite']) {
    writeFileSync(join(bin, service), `#!/usr/bin/env node
console.log('${service}-secret-present=' + (process.env.MOBIDROM_GBFS_CLIENT_SECRET === 'test-only'))
`, { mode: 0o755 })
  }
  if (present) writeFileSync(join(home, '.veedels-waechter.env'), "MOBIDROM_GBFS_CLIENT_SECRET='test-only'\n")
  const env = { ...process.env, HOME: home }
  delete env.MOBIDROM_GBFS_CLIENT_SECRET
  const result = spawnSync('npm', ['run', 'dev'], { cwd: project, env, encoding: 'utf8', timeout: 15000 })
  expect(result.status, result.stderr).toBe(0)
  expect(result.stdout).toContain(`php-secret-present=${present}`)
  expect(result.stdout).toContain('vite-secret-present=false')
})
