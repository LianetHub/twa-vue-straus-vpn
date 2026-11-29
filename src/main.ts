import { createPinia } from 'pinia'
import { createApp } from 'vue'
import App from '@/App.vue'
import router from '@/router'
import '@/assets/styles/main.scss'
import { initTelegram, getInitData } from '@/services/telegram'
import { launchPath } from '@/utils/launch-route'

initTelegram()

const app = createApp(App)

app.use(createPinia())
app.use(router)
void router.isReady().then(async () => {
  const path = launchPath(new URLSearchParams(getInitData()).get('start_param'))
  if (path) await router.replace(path)
  app.mount('#app')
})
