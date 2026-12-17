import { readFile, writeFile } from 'node:fs/promises'
import { createServer } from 'vite'
import { createSSRApp } from 'vue'
import { renderToString } from 'vue/server-renderer'

const mode = process.argv[2] ?? 'production'
const server = await createServer({ mode, server: { middlewareMode: true }, appType: 'custom' })
const prerenderedAt = new Date()

try {
  for (const [path, source] of [
    ['', '/src/App.vue'],
    ['impressum', '/src/pages/Impressum.vue'],
    ['datenschutz', '/src/pages/Datenschutz.vue'],
  ]) {
    const { default: Page } = await server.ssrLoadModule(source)
    const app = createSSRApp(Page)
    if (!path) app.provide('prerenderedAt', prerenderedAt)
    const markup = await renderToString(app)
    const file = path ? `dist/${path}/index.html` : 'dist/index.html'
    let html = await readFile(file, 'utf8')
    const appPlaceholder = '<div id="app"></div>'
    if (html.split(appPlaceholder).length !== 2) {
      throw new Error(`Expected exactly one app container in ${file}`)
    }
    html = html.replace(appPlaceholder, `<div id="app">${markup}</div>`)
    if (!path) {
      const timestampPlaceholder = '<meta name="prerendered-at" content="__PRERENDERED_AT__" />'
      if (html.split(timestampPlaceholder).length !== 2) {
        throw new Error(`Expected exactly one prerender timestamp in ${file}`)
      }
      html = html.replace(timestampPlaceholder, `<meta name="prerendered-at" content="${prerenderedAt.toISOString()}" />`)
    }
    await writeFile(file, html)
  }
} finally {
  await server.close()
}
