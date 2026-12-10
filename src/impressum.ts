import { createApp, createSSRApp } from 'vue'
import Impressum from './pages/Impressum.vue'

(import.meta.env.DEV ? createApp : createSSRApp)(Impressum).mount('#app')
