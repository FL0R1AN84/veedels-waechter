import { readFile, writeFile } from 'node:fs/promises'
import { createServer } from 'vite'
import { createSSRApp } from 'vue'
import { renderToString } from 'vue/server-renderer'

const server = await createServer({ server: { middlewareMode: true }, appType: 'custom' })
try {
  for (const [path, component] of [
    ['impressum', 'Impressum'],
    ['datenschutz', 'Datenschutz'],
  ]) {
    const { default: Page } = await server.ssrLoadModule(`/src/pages/${component}.vue`)
    const markup = await renderToString(createSSRApp(Page))
    const file = `dist/${path}/index.html`
    const html = await readFile(file, 'utf8')
    const placeholder = '<div id="app"></div>'
    if (html.split(placeholder).length !== 2) {
      throw new Error(`Expected exactly one app container in ${file}`)
    }
    await writeFile(file, html.replace(placeholder, `<div id="app">${markup}</div>`))
  }
} finally {
  await server.close()
}
