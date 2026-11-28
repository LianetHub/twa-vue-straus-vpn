import { readonly, ref } from 'vue'

const message = ref<string | null>(null)
const visibleMs = 2500
let timer = 0

function hide() {
  window.clearTimeout(timer)
  timer = 0
  message.value = null
}

function show(text: string) {
  message.value = text
  window.clearTimeout(timer)
  timer = window.setTimeout(hide, visibleMs)
}

export function useToast() {
  return {
    message: readonly(message),
    show,
    hide,
  }
}
