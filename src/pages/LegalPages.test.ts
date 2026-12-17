// @vitest-environment jsdom
import { createApp, createSSRApp, nextTick } from 'vue'
import { renderToString } from 'vue/server-renderer'
import { describe, expect, it, vi } from 'vitest'
import ContactEmail from '../components/ContactEmail.vue'
import { legalContact } from '../legal-contact'
import Datenschutz from './Datenschutz.vue'
import Impressum from './Impressum.vue'

describe.each([
  ['Datenschutz', Datenschutz, 'Datenschutzerklärung', '/datenschutz/', 'Bereitstellung und Hosting'],
  ['Impressum', Impressum, 'Impressum', '/impressum/', 'Angaben zum Anbieter'],
])('%s', (_name, page, heading, path, section) => {
  it('renders its content and navigation on the server and hydrates it', async () => {
    const html = await renderToString(createSSRApp(page))
    const root = document.createElement('div')
    root.innerHTML = html
    document.body.appendChild(root)
    expect(root.querySelector('h1')?.textContent).toBe(heading)
    expect(root.querySelector('.legal-brand')?.textContent).toBe('veedels.wächter')
    expect(root.textContent).toContain(section)
    expect(root.textContent).toContain(legalContact.name)
    expect(root.querySelector(`a[href="${path}"]`)?.getAttribute('aria-current')).toBe('page')
    expect(root.querySelectorAll('footer a[rel="nofollow"]')).toHaveLength(2)

    const originalHeading = root.querySelector('h1')
    const app = createSSRApp(page)
    app.mount(root)
    expect(root.querySelector('h1')).toBe(originalHeading)
    app.unmount()
    root.remove()
  })
})

it('keeps the configured email readable without JavaScript and assembles a link after hydration', async () => {
  const originalEmail = { ...legalContact.email }
  legalContact.email.localPart = 'kontakt'
  legalContact.email.domain = 'example.test'
  const root = document.createElement('div')
  const app = createSSRApp(ContactEmail)
  try {
    const html = await renderToString(app)
    expect(html).toContain('kontakt [at] example.test')
    expect(html).not.toContain('kontakt@example.test')
    root.innerHTML = html
    document.body.appendChild(root)
    app.mount(root)
    await nextTick()
    expect(root.querySelector('a')?.getAttribute('href')).toBe('mailto:kontakt@example.test')
    expect(root.textContent).toBe('kontakt@example.test')
  } finally {
    app.unmount()
    root.remove()
    Object.assign(legalContact.email, originalEmail)
  }
})

it.each(['success', 'denied', 'unavailable'])('reports clipboard %s', async outcome => {
  const originalEmail = { ...legalContact.email }
  legalContact.email.localPart = 'kontakt'
  legalContact.email.domain = 'example.test'
  const writeText = vi.fn(() => outcome === 'denied' ? Promise.reject(new Error('Denied')) : Promise.resolve())
  vi.stubGlobal('navigator', { clipboard: outcome === 'unavailable' ? undefined : { writeText } })
  const root = document.createElement('div')
  document.body.appendChild(root)
  const app = createApp(ContactEmail)
  try {
    app.mount(root)
    await nextTick()
    root.querySelector<HTMLButtonElement>('button[aria-label="E-Mail-Adresse kopieren"]')!.click()
    await new Promise(resolve => setTimeout(resolve, 0))
    await nextTick()
    if (outcome === 'success') {
      expect(writeText).toHaveBeenCalledWith('kontakt@example.test')
      expect(root.querySelector('[role="status"]')?.textContent).toBe('E-Mail-Adresse kopiert.')
    } else {
      expect(root.querySelector('[role="status"]')?.textContent).toContain('Bitte die E-Mail-Adresse manuell kopieren')
    }
  } finally {
    app.unmount()
    root.remove()
    vi.unstubAllGlobals()
    Object.assign(legalContact.email, originalEmail)
  }
})

it('links the server-side providers and marks external links consistently', async () => {
  const root = document.createElement('div')
  root.innerHTML = await renderToString(createSSRApp(Datenschutz))
  const links = [...root.querySelectorAll<HTMLAnchorElement>('a[href^="https://"]')]
  for (const provider of ['Deutscher Wetterdienst', 'PEGELONLINE', 'AWB Köln', 'KölnBäder', 'eaero', 'nextbike', 'MobiData BW', 'Dott', 'MOBIDROM']) {
    expect(links.some(link => link.textContent?.includes(provider))).toBe(true)
  }
  for (const link of links) {
    expect(link.target).toBe('_blank')
    expect(link.rel).toContain('noopener')
    expect(link.querySelector('.external-link-icon[aria-hidden="true"]')).not.toBeNull()
  }
})

it('explains local Veedel matching and attributes its boundary data', async () => {
  const root = document.createElement('div')
  root.innerHTML = await renderToString(createSSRApp(Datenschutz))
  expect(root.textContent).toContain('lokal im Browser')
  expect(root.textContent).toContain('250 m Entfernung')
  expect(root.textContent).toContain('OpenStreetMap-Mitwirkenden')
  expect(root.querySelector('a[href="https://www.openstreetmap.org/copyright"]')).not.toBeNull()
})
