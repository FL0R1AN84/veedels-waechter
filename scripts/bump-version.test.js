import { execFileSync, spawnSync } from 'node:child_process'
import { chmodSync, copyFileSync, mkdtempSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
import { bumpType, bumpVersion } from './bump-version.mjs'

const repositories = []

function createRepository() {
  const dir = mkdtempSync(join(tmpdir(), 'veedels-version-test-'))
  repositories.push(dir)
  const work = join(dir, 'work')
  const origin = join(dir, 'origin.git')
  mkdirSync(work)
  const env = { ...process.env, GIT_CONFIG_GLOBAL: '/dev/null', GIT_CONFIG_NOSYSTEM: '1' }
  const run = (command, args) => spawnSync(command, args, { cwd: work, encoding: 'utf8', env })
  const git = (...args) => execFileSync('git', args, { cwd: work, encoding: 'utf8', env }).trim()
  git('init', '-q', '--bare', '-b', 'main', origin)
  git('init', '-q', '-b', 'main')
  git('config', 'user.name', 'Version Test')
  git('config', 'user.email', 'version-test@example.invalid')
  git('config', 'core.hooksPath', '.githooks')
  mkdirSync(join(work, '.githooks'))
  mkdirSync(join(work, 'scripts'))
  copyFileSync('.githooks/pre-push', join(work, '.githooks/pre-push'))
  chmodSync(join(work, '.githooks/pre-push'), 0o755)
  copyFileSync('scripts/bump-version.mjs', join(work, 'scripts/bump-version.mjs'))
  writeFileSync(join(work, 'package.json'), '{\n  "version": "1.4.4"\n}\n')
  writeFileSync(join(work, 'package-lock.json'), JSON.stringify({
    version: '1.4.4',
    packages: { '': { version: '1.4.4' } },
  }, null, 2) + '\n')
  writeFileSync(join(work, 'tracked.txt'), 'initial\n')
  git('add', '.')
  git('commit', '-qm', 'chore: initialize')
  git('remote', 'add', 'origin', origin)
  git('push', '-q', 'origin', 'main')
  git('switch', '-qc', 'dev')
  const version = () => JSON.parse(readFileSync(join(work, 'package.json'), 'utf8')).version
  const commit = (subject) => {
    writeFileSync(join(work, 'tracked.txt'), `${subject}\n`)
    git('add', 'tracked.txt')
    git('commit', '-qm', subject)
  }
  return { dir, work, git, run, version, commit }
}

afterEach(() => {
  for (const dir of repositories.splice(0)) rmSync(dir, { recursive: true, force: true })
})

describe('version numbering', () => {
  it('classifies Conventional Commits while excluding dependency and version updates', () => {
    expect(bumpType('feat(map)!: add a map')).toBe('minor')
    expect(bumpType('fix: correct an error')).toBe('patch')
    expect(bumpType('fix(deps): update vue')).toBeNull()
    expect(bumpType('chore(deps-dev): update vite')).toBeNull()
    expect(bumpType('chore(version): prepare release candidate')).toBeNull()
    expect(bumpType('feat: automated update', 'renovate[bot]')).toBeNull()
    expect(bumpType('fix: automated update', 'dependabot[bot]')).toBeNull()
    expect(bumpType('ordinary message')).toBeNull()
    expect(bumpVersion('1.4.4', 'minor')).toBe('1.5.0')
    expect(bumpVersion('1.9.9', 'patch')).toBe('2.0.0')
    expect(() => bumpVersion('1.10.0', 'patch')).toThrow()
  })

  it('updates the RC only before a dev push and finalizes it on a separate release branch', () => {
    const { work, git, run, version, commit } = createRepository()
    commit('feat: add feature')
    expect(version()).toBe('1.4.4')
    const rejected = run('git', ['push', 'origin', 'dev'])
    expect(rejected.status).not.toBe(0)
    expect(rejected.stderr).toContain('RC updated')
    expect(version()).toBe('1.5.0-rc')
    const lock = JSON.parse(readFileSync(join(work, 'package-lock.json'), 'utf8'))
    expect([lock.version, lock.packages[''].version]).toEqual(['1.5.0-rc', '1.5.0-rc'])
    git('add', 'package.json', 'package-lock.json')
    git('commit', '-qm', 'chore(version): prepare release candidate')
    git('push', '-q', 'origin', 'dev')
    expect(run(process.execPath, ['scripts/bump-version.mjs', 'validate-release']).status).not.toBe(0)
    commit('fix: correct feature')
    git('push', '-q', 'origin', 'dev')
    expect(version()).toBe('1.5.0-rc')

    git('switch', '-qc', 'release/1.5.0')
    const prepared = run(process.execPath, ['scripts/bump-version.mjs', 'prepare-release'])
    expect(prepared.status, prepared.stderr).toBe(0)
    expect(version()).toBe('1.5.0')
    git('add', 'package.json', 'package-lock.json')
    git('commit', '-qm', 'chore(version): prepare release')
    expect(run(process.execPath, ['scripts/bump-version.mjs', 'validate-release']).status).toBe(0)
    git('switch', '-q', 'main')
    git('merge', '--no-ff', '-q', 'release/1.5.0', '-m', 'Merge release')
    git('push', '-q', 'origin', 'main')
    git('switch', '-q', 'dev')
    expect(version()).toBe('1.5.0-rc')
    commit('fix: new release fix')
    expect(run('git', ['push', 'origin', 'dev']).status).not.toBe(0)
    expect(version()).toBe('1.5.1-rc')
  })

  it('does not change versions for dependency or bot-only updates', () => {
    const { work, git, run, version, commit } = createRepository()
    commit('fix(deps): update vue')
    git('push', '-q', 'origin', 'dev')
    expect(version()).toBe('1.4.4')
    expect(run(process.execPath, ['scripts/bump-version.mjs', 'validate-release']).status).toBe(0)
    commit('chore(deps-dev): update vite')
    git('push', '-q', 'origin', 'dev')
    expect(version()).toBe('1.4.4')
    writeFileSync(join(work, 'tracked.txt'), 'bot update\n')
    git('add', 'tracked.txt')
    git('commit', '-qm', 'feat: automated update', '--author', 'dependabot[bot] <bot@example.invalid>')
    git('push', '-q', 'origin', 'dev')
    expect(version()).toBe('1.4.4')
  })

  it('updates a patch RC to a minor RC when a feature is added', () => {
    const { git, run, version, commit } = createRepository()
    commit('fix: correct an error')
    expect(run('git', ['push', 'origin', 'dev']).status).not.toBe(0)
    expect(version()).toBe('1.4.5-rc')
    git('add', 'package.json', 'package-lock.json')
    git('commit', '-qm', 'chore(version): prepare release candidate')
    git('push', '-q', 'origin', 'dev')
    commit('feat: add feature')
    expect(run('git', ['push', 'origin', 'dev']).status).not.toBe(0)
    expect(version()).toBe('1.5.0-rc')
  })

  it('does not overwrite pending package changes', () => {
    const { work, run, version, commit } = createRepository()
    commit('feat: add feature')
    writeFileSync(join(work, 'package-lock.json'), 'pending changes\n')
    const result = run('git', ['push', 'origin', 'dev'])
    expect(result.status).not.toBe(0)
    expect(result.stderr).toContain('Commit or stash changes')
    expect(version()).toBe('1.4.4')
    expect(readFileSync(join(work, 'package-lock.json'), 'utf8')).toBe('pending changes\n')
  })

  it('refuses release preparation outside a release branch or without an RC', () => {
    const { git, run, commit } = createRepository()
    commit('feat: add feature')
    expect(run(process.execPath, ['scripts/bump-version.mjs', 'prepare-release']).stderr).toContain('release/* branch')
    git('switch', '-qc', 'release/1.5.0')
    expect(run(process.execPath, ['scripts/bump-version.mjs', 'prepare-release']).stderr).toContain('Expected 1.5.0-rc')
  })
})

describe('hook setup', () => {
  const setupScript = resolve('scripts/setup-hooks.mjs')

  it('skips deployment directories without changing an enclosing repository', () => {
    const { work, git } = createRepository()
    git('config', '--unset', 'core.hooksPath')
    const deployment = join(work, 'deployment')
    mkdirSync(deployment)
    const result = spawnSync(process.execPath, [setupScript], { cwd: deployment, encoding: 'utf8' })
    expect(result.status).toBe(0)
    expect(result.stdout).toContain('skipping hook setup')
    expect(spawnSync('git', ['config', '--local', '--get', 'core.hooksPath'], { cwd: work }).status).toBe(1)
  })

  it('configures hooks in a repository and reports invalid Git metadata', () => {
    const { work, git } = createRepository()
    git('config', '--unset', 'core.hooksPath')
    const result = spawnSync(process.execPath, [setupScript], { cwd: work, encoding: 'utf8' })
    expect(result.status).toBe(0)
    expect(git('config', '--local', '--get', 'core.hooksPath')).toBe('.githooks')

    const invalidDir = mkdtempSync(join(tmpdir(), 'veedels-invalid-git-test-'))
    repositories.push(invalidDir)
    writeFileSync(join(invalidDir, '.git'), 'gitdir: missing\n')
    const invalid = spawnSync(process.execPath, [setupScript], { cwd: invalidDir, encoding: 'utf8' })
    expect(invalid.status).not.toBe(0)
    expect(invalid.stderr).toContain('fatal:')
  })
})
