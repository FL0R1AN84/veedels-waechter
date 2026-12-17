import { execFileSync } from 'node:child_process'
import { readFileSync, writeFileSync } from 'node:fs'
import { fileURLToPath, pathToFileURL } from 'node:url'

const root = fileURLToPath(new URL('../', import.meta.url))
const git = (...args) => execFileSync('git', args, { cwd: root, encoding: 'utf8' }).trim()

export function bumpType(subject, author = '', email = '') {
  if (/renovate\[bot\]|dependabot\[bot\]/i.test(`${author} ${email}`)) return null
  const match = /^([a-z][a-z0-9_-]*)(?:\(([^)\n]+)\))?!?:/.exec(subject)
  if (!match || /^(deps(?:-dev)?|dependencies|github-actions|version)$/i.test(match[2] ?? '')) return null
  return match[1] === 'feat' ? 'minor' : 'patch'
}

export function bumpVersion(version, type) {
  if (!/^(0|[1-9]\d*)\.[0-9]\.[0-9]$/.test(version)) {
    throw new Error(`Invalid version for decimal rollover: ${version}`)
  }
  const [majorPart, minorPart, patchPart] = version.split('.')
  let major = BigInt(majorPart)
  let minor = Number(minorPart)
  let patch = Number(patchPart)
  if (type === 'minor') {
    minor++
    patch = 0
  } else {
    patch++
  }
  if (patch > 9) {
    patch = 0
    minor++
  }
  if (minor > 9) {
    minor = 0
    major += 1n
  }
  return `${major}.${minor}.${patch}`
}

function packageVersion(ref) {
  const version = JSON.parse(git('show', `${ref}:package.json`)).version
  if (typeof version !== 'string') throw new Error(`Missing package version in ${ref}`)
  return version
}

function nextReleaseVersion() {
  const baseVersion = packageVersion('refs/remotes/origin/main')
  const log = git('log', '--no-merges', '--format=%s%x00%an%x00%ae', 'refs/remotes/origin/main..HEAD')
  const types = log ? log.split('\n').map((line) => bumpType(...line.split('\0'))) : []
  if (types.includes('minor')) return bumpVersion(baseVersion, 'minor')
  if (types.includes('patch')) return bumpVersion(baseVersion, 'patch')
  return null
}

function updateVersion(next) {
  if (git('status', '--porcelain', '--untracked-files=all', '--', 'package.json', 'package-lock.json')) {
    throw new Error('Commit or stash changes to package.json and package-lock.json before updating the version')
  }
  const packagePath = fileURLToPath(new URL('../package.json', import.meta.url))
  const lockPath = fileURLToPath(new URL('../package-lock.json', import.meta.url))
  const raw = readFileSync(packagePath, 'utf8')
  const current = JSON.parse(raw).version
  const match = /"version"\s*:\s*"([^"]+)"/.exec(raw)
  const lock = JSON.parse(readFileSync(lockPath, 'utf8'))
  if (typeof current !== 'string' || !match || match[1] !== current) throw new Error('Could not locate the package version')
  if (lock.version !== current || lock.packages?.['']?.version !== current) {
    throw new Error('Package and lockfile versions do not match')
  }
  if (current === next) return false
  lock.version = next
  lock.packages[''].version = next
  writeFileSync(packagePath, raw.replace(match[0], match[0].replace(`"${current}"`, `"${next}"`)))
  writeFileSync(lockPath, `${JSON.stringify(lock, null, 2)}\n`)
  console.log(`[version] ${current} -> ${next}`)
  return true
}

function main() {
  const mode = process.argv[2]
  if (!['check-rc', 'prepare-release', 'validate-release'].includes(mode)) {
    throw new Error('Usage: node scripts/bump-version.mjs check-rc|prepare-release|validate-release')
  }
  if (mode === 'prepare-release') {
    if (!git('branch', '--show-current').startsWith('release/')) {
      throw new Error('Create and switch to a release/* branch first')
    }
    if (git('status', '--porcelain', '--untracked-files=all')) {
      throw new Error('Commit or stash all changes before preparing a release')
    }
  }
  execFileSync('git', ['fetch', '--no-tags', 'origin', '+refs/heads/main:refs/remotes/origin/main'], { cwd: root, stdio: 'inherit' })
  const next = nextReleaseVersion()
  if (mode === 'validate-release') {
    const expected = next ?? packageVersion('refs/remotes/origin/main')
    const current = packageVersion('HEAD')
    const lock = JSON.parse(git('show', 'HEAD:package-lock.json'))
    if (current !== expected || lock.version !== expected || lock.packages?.['']?.version !== expected) {
      throw new Error(`Expected final release version ${expected} in package.json and package-lock.json`)
    }
    return
  }
  if (!next) {
    if (mode === 'prepare-release') throw new Error('No releasable Conventional Commits since origin/main')
    return
  }
  if (mode === 'prepare-release' && packageVersion('HEAD') !== `${next}-rc`) {
    throw new Error(`Expected ${next}-rc on the release branch; update and commit the dev RC first`)
  }
  const changed = updateVersion(mode === 'check-rc' ? `${next}-rc` : next)
  if (mode === 'check-rc' && changed) {
    throw new Error('RC updated. Commit package.json and package-lock.json as chore(version): prepare release candidate, then push again')
  }
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  try {
    main()
  } catch (error) {
    console.error(`[version] ${error instanceof Error ? error.message : error}`)
    process.exitCode = 1
  }
}
