import { createSSRApp } from 'vue'
import 'leaflet/dist/leaflet.css'
import './style.css'
import App from './App.vue'

const app = createSSRApp(App)
const prerenderedAt = document.querySelector<HTMLMetaElement>('meta[name="prerendered-at"]')?.content
if (prerenderedAt && Number.isFinite(Date.parse(prerenderedAt))) {
  app.provide('prerenderedAt', new Date(prerenderedAt))
}
app.mount('#app')
