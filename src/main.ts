import { createApp } from 'vue'
import { createPinia } from 'pinia'

import App from './App.vue'
import router from './router'
import '@vue-flow/core/dist/style.css'
import '@vue-flow/core/dist/theme-default.css'
import './assets/main.css'
import { enableOffline } from './lib/offline'

const app = createApp(App)

app.use(createPinia())
app.use(router)

app.mount('#app')

// During development stored files would hide changes.
if (import.meta.env.PROD) enableOffline()
