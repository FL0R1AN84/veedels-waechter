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
  for (const hook of ['post-commit', 'pre-push']) {
    copyFileSync(`.githooks/${hook}`, join(work, `.githooks/${hook}`))
    chmodSync(join(work, `.githooks/${hook}`), 0o755)
  }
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

  it('automatically commits the version after a change and releases directly to main', () => {
    const { work, git, run, version, commit } = createRepository()
    commit('feat: add feature')
    expect(version()).toBe('1.5.0')
    const lock = JSON.parse(readFileSync(join(work, 'package-lock.json'), 'utf8'))
    expect([lock.version, lock.packages[''].version]).toEqual(['1.5.0', '1.5.0'])
    expect(JSON.parse(git('show', 'HEAD:package.json')).version).toBe('1.5.0')
    expect(JSON.parse(git('show', 'HEAD:package-lock.json')).packages[''].version).toBe('1.5.0')
    expect(git('log', '-1', '--format=%s')).toBe('chore(version): update version')
    expect(git('log', '-1', '--format=%s', 'HEAD^')).toBe('feat: add feature')
    expect(git('status', '--porcelain')).toBe('')
    git('push', '-q', 'origin', 'dev')
    expect(run(process.execPath, ['scripts/bump-version.mjs', 'validate-release']).status).toBe(0)
    commit('fix: correct feature')
    expect(git('log', '-1', '--format=%s')).toBe('fix: correct feature')
    git('push', '-q', 'origin', 'dev')
    expect(version()).toBe('1.5.0')
    git('switch', '-q', 'main')
    git('merge', '--no-ff', '-q', 'dev', '-m', 'Merge release')
    git('push', '-q', 'origin', 'main')
    git('switch', '-q', 'dev')
    expect(version()).toBe('1.5.0')
    commit('fix: new release fix')
    expect(version()).toBe('1.5.1')
    git('push', '-q', 'origin', 'dev')
    expect(run(process.execPath, ['scripts/bump-version.mjs', 'validate-release']).status).toBe(0)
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

  it('updates an anticipated patch release to a minor release when a feature is added', () => {
    const { git, version, commit } = createRepository()
    commit('fix: correct an error')
    expect(version()).toBe('1.4.5')
    git('push', '-q', 'origin', 'dev')
    commit('feat: add feature')
    expect(version()).toBe('1.5.0')
  })

  it('preserves unstaged package changes and prevents publishing an incorrect version', () => {
    const { work, git, run, version } = createRepository()
    writeFileSync(join(work, 'tracked.txt'), 'feature\n')
    git('add', 'tracked.txt')
    writeFileSync(join(work, 'package-lock.json'), 'pending changes\n')
    const result = run('git', ['commit', '-m', 'feat: add feature'])
    expect(result.status).toBe(0)
    expect(result.stderr).toContain('Automatic version update failed')
    expect(version()).toBe('1.4.4')
    expect(readFileSync(join(work, 'package-lock.json'), 'utf8')).toBe('pending changes\n')
    expect(run('git', ['push', 'origin', 'dev']).status).not.toBe(0)
  })

  it('handles a commit limited to specific paths', () => {
    const { work, git, version } = createRepository()
    writeFileSync(join(work, 'tracked.txt'), 'feature\n')
    writeFileSync(join(work, 'other.txt'), 'keep staged\n')
    git('add', 'other.txt')
    git('commit', '-qm', 'feat: add feature', '--', 'tracked.txt')
    expect(version()).toBe('1.5.0')
    expect(JSON.parse(git('show', 'HEAD:package.json')).version).toBe('1.5.0')
    expect(git('diff', '--cached', '--name-only')).toBe('other.txt')
  })

  it('reports an unavailable origin without modifying the version', () => {
    const { work, git, run, version } = createRepository()
    git('remote', 'set-url', 'origin', join(work, 'missing.git'))
    writeFileSync(join(work, 'tracked.txt'), 'feature\n')
    git('add', 'tracked.txt')
    const result = run('git', ['commit', '-m', 'feat: add feature'])
    expect(result.status).toBe(0)
    expect(result.stderr).toContain('Automatic version update failed')
    expect(version()).toBe('1.4.4')
    expect(run('git', ['push', 'origin', 'dev']).status).not.toBe(0)
    git('remote', 'set-url', 'origin', join(work, '..', 'origin.git'))
    expect(run(process.execPath, ['scripts/bump-version.mjs', 'auto-commit']).status).toBe(0)
    expect(version()).toBe('1.5.0')
    git('push', '-q', 'origin', 'dev')
  })

  it('rejects a release whose package or lockfile version is not the expected version', () => {
    const { work, git, run, commit } = createRepository()
    commit('feat: add feature')
    expect(run(process.execPath, ['scripts/bump-version.mjs', 'validate-release']).status).toBe(0)
    writeFileSync(join(work, 'package-lock.json'), JSON.stringify({
      version: '1.5.0',
      packages: { '': { version: '1.4.4' } },
    }, null, 2) + '\n')
    git('add', 'package.json', 'package-lock.json')
    git('commit', '-qm', 'chore(version): prepare release')
    expect(run(process.execPath, ['scripts/bump-version.mjs', 'validate-release']).stderr).toContain('Expected final release version 1.5.0')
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
