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
  const git = (...args) => execFileSync('git', args, {
    cwd: dir,
    encoding: 'utf8',
    env: { ...process.env, GIT_CONFIG_GLOBAL: '/dev/null', GIT_CONFIG_NOSYSTEM: '1' },
  }).trim()
  git('init', '-q', '-b', 'main')
  git('config', 'user.name', 'Version Test')
  git('config', 'user.email', 'version-test@example.invalid')
  git('config', 'core.hooksPath', '.githooks')
  mkdirSync(join(dir, '.githooks'))
  mkdirSync(join(dir, 'scripts'))
  copyFileSync('.githooks/post-commit', join(dir, '.githooks/post-commit'))
  chmodSync(join(dir, '.githooks/post-commit'), 0o755)
  copyFileSync('scripts/bump-version.mjs', join(dir, 'scripts/bump-version.mjs'))
  writeFileSync(join(dir, 'package.json'), '{\n  "version": "0.0.1"\n}\n')
  writeFileSync(join(dir, 'package-lock.json'), JSON.stringify({
    version: '0.0.1',
    packages: { '': { version: '0.0.1' } },
  }, null, 2) + '\n')
  writeFileSync(join(dir, 'tracked.txt'), 'initial\n')
  git('add', '.')
  git('commit', '-qm', 'chore: initialize')
  const version = () => JSON.parse(readFileSync(join(dir, 'package.json'), 'utf8')).version
  return { dir, git, version }
}

afterEach(() => {
  for (const dir of repositories.splice(0)) rmSync(dir, { recursive: true, force: true })
})

describe('version numbering', () => {
  it('recognizes Conventional Commit types and rolls both digits over', () => {
    expect(bumpType('feat(map)!: add a map')).toBe('minor')
    expect(bumpType('fix: correct an error')).toBe('patch')
    expect(bumpType('ci-build2: update checks')).toBe('patch')
    expect(bumpType('ordinary message')).toBeNull()
    expect(bumpVersion('1.2.3', 'minor')).toBe('1.3.0')
    expect(bumpVersion('1.9.9', 'patch')).toBe('2.0.0')
    expect(bumpVersion('1.9.9', 'minor')).toBe('2.0.0')
    expect(() => bumpVersion('1.10.0', 'patch')).toThrow()
    expect(bumpVersion('9007199254740991.9.9', 'patch')).toBe('9007199254740992.0.0')
  })
})

describe('hook setup', () => {
  const setupScript = resolve('scripts/setup-hooks.mjs')

  it('skips deployment directories without changing an enclosing repository', () => {
    const { dir, git } = createRepository()
    git('config', '--unset', 'core.hooksPath')
    const deployment = join(dir, 'deployment')
    mkdirSync(deployment)
    const result = spawnSync(process.execPath, [setupScript], { cwd: deployment, encoding: 'utf8' })
    expect(result.status).toBe(0)
    expect(result.stdout).toContain('skipping hook setup')
    expect(spawnSync('git', ['config', '--local', '--get', 'core.hooksPath'], { cwd: dir }).status).toBe(1)
  })

  it('configures hooks in a repository and reports invalid Git metadata', () => {
    const { dir, git } = createRepository()
    git('config', '--unset', 'core.hooksPath')
    const result = spawnSync(process.execPath, [setupScript], { cwd: dir, encoding: 'utf8' })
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

describe('post-commit hook', () => {
  it('amends only the committed files and preserves unrelated staged changes', () => {
    const { dir, git, version } = createRepository()
    writeFileSync(join(dir, 'tracked.txt'), 'feature\n')
    git('add', 'tracked.txt')
    git('commit', '-qm', 'feat: add feature')
    expect(version()).toBe('0.1.0')
    expect(JSON.parse(git('show', 'HEAD:package.json')).version).toBe('0.1.0')
    const lock = JSON.parse(git('show', 'HEAD:package-lock.json'))
    expect(lock.version).toBe('0.1.0')
    expect(lock.packages[''].version).toBe('0.1.0')

    writeFileSync(join(dir, 'pending.txt'), 'pending\n')
    git('add', 'pending.txt')
    writeFileSync(join(dir, 'tracked.txt'), 'fix\n')
    git('commit', '-qm', 'fix: repair feature', '--only', 'tracked.txt')
    expect(version()).toBe('0.1.1')
    expect(git('diff', '--cached', '--name-only')).toBe('pending.txt')
    expect(git('ls-tree', '-r', '--name-only', 'HEAD')).not.toContain('pending.txt')
  })

  it('does not overwrite uncommitted lockfile changes', () => {
    const { dir, git, version } = createRepository()
    const lockPath = join(dir, 'package-lock.json')
    const modified = readFileSync(lockPath, 'utf8').replace('"0.0.1"', '"0.0.2"')
    writeFileSync(lockPath, modified)
    writeFileSync(join(dir, 'tracked.txt'), 'fix\n')
    git('commit', '-qm', 'fix: update tracked file', '--only', 'tracked.txt')
    expect(version()).toBe('0.0.1')
    expect(readFileSync(lockPath, 'utf8')).toBe(modified)
  })

  it('preserves manual version bumps and uncommitted package changes', () => {
    const { dir, git, version } = createRepository()
    writeFileSync(join(dir, 'package.json'), '{\n  "version": "1.2.3"\n}\n')
    git('add', 'package.json')
    git('commit', '-qm', 'chore: set version')
    expect(version()).toBe('1.2.3')

    writeFileSync(join(dir, 'package.json'), '{\n  "version": "1.2.4"\n}\n')
    writeFileSync(join(dir, 'tracked.txt'), 'fix\n')
    git('commit', '-qm', 'fix: update tracked file', '--only', 'tracked.txt')
    expect(version()).toBe('1.2.4')
    expect(JSON.parse(git('show', 'HEAD:package.json')).version).toBe('1.2.3')

    git('add', 'package.json')
    writeFileSync(join(dir, 'tracked.txt'), 'another fix\n')
    git('commit', '-qm', 'fix: update tracked file again', '--only', 'tracked.txt')
    expect(version()).toBe('1.2.4')
    expect(git('diff', '--cached', '--name-only')).toBe('package.json')
    expect(JSON.parse(git('show', 'HEAD:package.json')).version).toBe('1.2.3')
  })

  it('ignores merge commits even with a Conventional Commit subject', () => {
    const { dir, git, version } = createRepository()
    git('checkout', '-qb', 'feature')
    writeFileSync(join(dir, 'feature.txt'), 'feature\n')
    git('add', 'feature.txt')
    git('commit', '-qm', 'ordinary message')
    git('checkout', '-q', 'main')
    writeFileSync(join(dir, 'main.txt'), 'main\n')
    git('add', 'main.txt')
    git('commit', '-qm', 'ordinary message')
    git('merge', '--no-ff', '-q', 'feature', '-m', 'feat: merge feature')
    expect(version()).toBe('0.0.1')
    expect(git('rev-list', '--parents', '-n', '1', 'HEAD').split(' ')).toHaveLength(3)
  })
})
