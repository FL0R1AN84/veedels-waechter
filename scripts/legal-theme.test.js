import { readFileSync } from 'node:fs'
import { runInNewContext } from 'node:vm'
import { expect, it, vi } from 'vitest'

it('updates the legal pages when the operating system theme changes', () => {
  let systemDark = false
  let change
  const media = {
    get matches() { return systemDark },
    addEventListener: (_type, listener) => { change = listener },
  }
  const storage = {
    value: JSON.stringify({ theme: 'dark', themeSystemDark: false, radius: 750 }),
    getItem: () => storage.value,
    setItem: (_key, value) => { storage.value = value },
  }
  const toggle = vi.fn()
  runInNewContext(readFileSync('public/legal-theme.js', 'utf8'), {
    window: { matchMedia: () => media }, localStorage: storage, document: { documentElement: { classList: { toggle } } },
  })
  expect(toggle).toHaveBeenLastCalledWith('dark', true)
  systemDark = true
  change()
  expect(JSON.parse(storage.value)).toEqual({ theme: 'system', themeSystemDark: null, radius: 750 })
  systemDark = false
  change()
  expect(toggle).toHaveBeenLastCalledWith('dark', false)
})
