<script lang="ts">
let scrollLocks = 0

function lockBody() {
  scrollLocks += 1
  document.body.style.overflow = 'hidden'
}

function unlockBody() {
  scrollLocks = Math.max(0, scrollLocks - 1)
  if (scrollLocks === 0) {
    document.body.style.overflow = ''
  }
}
</script>

<script setup lang="ts">
import { nextTick, onBeforeUnmount, useId, useTemplateRef, watch } from 'vue'
import { X } from 'lucide-vue-next'
import AppButton from '@/components/common/AppButton.vue'

const props = withDefaults(
  defineProps<{
    open: boolean
    title: string
    persistent?: boolean
  }>(),
  {
    persistent: false,
  },
)

const emit = defineEmits<{
  close: []
}>()

const titleId = useId()
const dialogRef = useTemplateRef<HTMLElement>('dialog')
let previousFocus: HTMLElement | null = null
let locked = false

const focusableSelector = [
  'a[href]',
  'button:not([disabled])',
  'input:not([disabled])',
  'textarea:not([disabled])',
  'select:not([disabled])',
  '[tabindex]:not([tabindex="-1"])',
].join(', ')

function requestClose() {
  emit('close')
}

function onOverlayClick() {
  if (props.persistent) return
  requestClose()
}

function focusableIn(root: HTMLElement) {
  return [...root.querySelectorAll<HTMLElement>(focusableSelector)].filter((node) => {
    return !node.hasAttribute('disabled') && node.tabIndex !== -1
  })
}

function onDialogKeydown(event: KeyboardEvent) {
  if (event.key === 'Escape') {
    if (!props.persistent) {
      event.preventDefault()
      requestClose()
    }
    return
  }

  if (event.key !== 'Tab') return

  const root = dialogRef.value
  if (!root) return

  const items = focusableIn(root)
  if (items.length === 0) {
    event.preventDefault()
    root.focus()
    return
  }

  const first = items[0]
  const last = items[items.length - 1]
  const active = document.activeElement

  if (!root.contains(active)) {
    event.preventDefault()
    ;(event.shiftKey ? last : first)?.focus()
    return
  }

  if (event.shiftKey && (active === first || active === root)) {
    event.preventDefault()
    last?.focus()
    return
  }

  if (!event.shiftKey && (active === last || active === root)) {
    event.preventDefault()
    first?.focus()
  }
}

function onDocumentKeydown(event: KeyboardEvent) {
  if (!props.open) return
  onDialogKeydown(event)
}

watch(
  () => props.open,
  async (isOpen) => {
    if (isOpen) {
      previousFocus = document.activeElement instanceof HTMLElement ? document.activeElement : null
      if (!locked) {
        lockBody()
        locked = true
      }
      document.addEventListener('keydown', onDocumentKeydown)
      await nextTick()
      dialogRef.value?.focus()
      return
    }

    document.removeEventListener('keydown', onDocumentKeydown)
    if (!locked) return
    unlockBody()
    locked = false
    previousFocus?.focus()
    previousFocus = null
  },
  { immediate: true },
)

onBeforeUnmount(() => {
  document.removeEventListener('keydown', onDocumentKeydown)
  if (!locked) return
  unlockBody()
  locked = false
})
</script>

<template>
  <Teleport to="body">
    <div v-if="open" class="modal" @click.self="onOverlayClick">
      <div
        ref="dialog"
        class="modal-dialog"
        role="dialog"
        aria-modal="true"
        :aria-labelledby="titleId"
        tabindex="-1"
      >
        <header class="modal-header">
          <h2 :id="titleId" class="modal-title">{{ title }}</h2>
          <AppButton variant="ghost" aria-label="Закрыть" @click="requestClose">
            <template #icon>
              <X />
            </template>
          </AppButton>
        </header>
        <div class="modal-body">
          <slot />
        </div>
        <footer v-if="$slots.footer" class="modal-footer">
          <slot name="footer" />
        </footer>
      </div>
    </div>
  </Teleport>
</template>

<style scoped lang="scss">
@use 'sass:color';
@use '@/assets/styles/abstracts/variables' as *;
@use '@/assets/styles/abstracts/mixins' as *;

.modal {
  position: fixed;
  inset: 0;
  z-index: $z-modal;
  display: flex;
  align-items: center;
  justify-content: center;
  padding: $space-screen;
  background: color.change($color-ink, $alpha: 0.45);
}

.modal-dialog {
  width: 100%;
  max-width: $layout-max-width;
  @include card($color-surface);

  &:focus {
    outline: none;
  }
}

.modal-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 0.75rem;
}

.modal-title {
  font-size: 1.125rem;
  font-weight: 700;
}

.modal-body {
  margin-top: 0.75rem;
}

.modal-footer {
  display: flex;
  flex-wrap: wrap;
  gap: 0.75rem;
  margin-top: 1rem;
}
</style>
