import { readFileSync } from 'node:fs'
import { JSDOM } from 'jsdom'
import { describe, expect, it } from 'vitest'

describe('site icons', () => {
  it.each(['index.html', 'datenschutz/index.html', 'impressum/index.html'])(
    'links browser and Apple icons from %s',
    path => {
      const { document } = new JSDOM(readFileSync(path, 'utf8')).window
      expect(document.querySelector('link[rel="icon"][href="/favicon.ico"]')).not.toBeNull()
      expect(document.querySelector('link[rel="icon"][type="image/svg+xml"][href="/favicon.svg"]')).not.toBeNull()
      expect(document.querySelector('link[rel="icon"][sizes="48x48"][href="/favicon-48.png"]')).not.toBeNull()
      expect(document.querySelector('link[rel="apple-touch-icon"][sizes="180x180"][href="/apple-touch-icon.png"]')).not.toBeNull()
    },
  )

  it.each([
    ['public/favicon-48.png', 48],
    ['public/apple-touch-icon.png', 180],
  ])('provides a valid %s at the declared size', (path, size) => {
    const png = readFileSync(path)
    expect(png.subarray(0, 8)).toEqual(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]))
    expect([png.readUInt32BE(16), png.readUInt32BE(20)]).toEqual([size, size])
  })

  it('provides the traditional favicon in multiple sizes', () => {
    const ico = readFileSync('public/favicon.ico')
    expect(ico.readUInt16LE(0)).toBe(0)
    expect(ico.readUInt16LE(2)).toBe(1)
    const count = ico.readUInt16LE(4)
    expect(Array.from({ length: count }, (_, index) => ico[6 + index * 16])).toEqual([48, 32, 16])
  })
})
