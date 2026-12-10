import { createApp, createSSRApp } from 'vue'
import Datenschutz from './pages/Datenschutz.vue'

(import.meta.env.DEV ? createApp : createSSRApp)(Datenschutz).mount('#app')
