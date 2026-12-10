import { readFileSync, writeFileSync } from 'node:fs'
import { fileURLToPath, pathToFileURL } from 'node:url'

export function bumpType(subject) {
  const match = /^([a-z][a-z0-9_-]*)(?:\([^)\n]+\))?!?:/.exec(subject)
  return match ? (match[1] === 'feat' ? 'minor' : 'patch') : null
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

function main() {
  const type = bumpType(process.argv[2] ?? '')
  if (!type) return

  const path = fileURLToPath(new URL('../package.json', import.meta.url))
  const raw = readFileSync(path, 'utf8')
  const version = JSON.parse(raw).version
  const match = /"version"\s*:\s*"([^"]+)"/.exec(raw)
  if (typeof version !== 'string' || !match || match[1] !== version) {
    throw new Error('Could not locate the package version')
  }
  const lockPath = fileURLToPath(new URL('../package-lock.json', import.meta.url))
  const lock = JSON.parse(readFileSync(lockPath, 'utf8'))
  if (lock.version !== version || lock.packages?.['']?.version !== version) {
    throw new Error('Package and lockfile versions do not match')
  }
  const next = bumpVersion(version, type)
  lock.version = next
  lock.packages[''].version = next
  writeFileSync(path, raw.replace(match[0], match[0].replace(`"${version}"`, `"${next}"`)))
  writeFileSync(lockPath, `${JSON.stringify(lock, null, 2)}\n`)
  console.log(`[version] ${version} -> ${next}`)
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) main()
