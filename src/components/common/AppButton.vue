<script setup lang="ts">
import { ref, watch } from 'vue'
import AppLoader from '@/components/common/AppLoader.vue'

const props = withDefaults(
  defineProps<{
    variant?: 'primary' | 'secondary' | 'ghost'
    type?: 'button' | 'submit' | 'reset'
    disabled?: boolean
    loading?: boolean
    block?: boolean
  }>(),
  {
    variant: 'primary',
    type: 'button',
    disabled: false,
    loading: false,
    block: false,
  },
)

const emit = defineEmits<{
  click: [event: MouseEvent]
}>()

const held = ref(false)
const blocked = () => props.disabled || props.loading || held.value

function onClick(event: MouseEvent) {
  if (blocked()) {
    event.preventDefault()
    event.stopPropagation()
    return
  }

  held.value = true
  emit('click', event)
  queueMicrotask(() => {
    if (!props.loading) held.value = false
  })
}

watch(
  () => props.loading,
  (loading) => {
    if (!loading) held.value = false
  },
)
</script>

<template>
  <button
    :type="type"
    class="button"
    :class="[`button-${variant}`, { 'button-block': block }]"
    :disabled="disabled || loading"
    :aria-busy="loading || undefined"
    @click="onClick"
  >
    <span v-if="loading" class="button-icon" aria-hidden="true">
      <AppLoader size="sm" />
    </span>
    <span v-else-if="$slots.icon" class="button-icon">
      <slot name="icon" />
    </span>
    <span v-if="$slots.default" class="button-label">
      <slot />
    </span>
  </button>
</template>

<style scoped lang="scss">
@use '@/assets/styles/abstracts/variables' as *;
@use '@/assets/styles/abstracts/mixins' as *;

.button {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 0.5rem;
  padding-inline: 1rem;
  font-size: 1rem;
  line-height: 1;
  cursor: pointer;
  transition:
    transform $duration-fast,
    box-shadow $duration-fast,
    filter $duration-fast,
    background $duration-fast,
    opacity $duration-fast;

  &:focus-visible {
    outline: $border-width solid $color-ink;
    outline-offset: 0.125rem;
  }
}

.button-primary {
  @include button-accent;
  margin-bottom: $button-edge;
  @include button-press;
}

.button-secondary {
  @include button-accent;
  margin-bottom: $button-edge;
  background: $color-surface;
  @include button-press;
}

.button-ghost {
  min-height: $size-button;
  padding-inline: 0.75rem;
  border-radius: $radius-button;
  background: transparent;
  color: $color-ink;
  font-weight: 700;

  &:hover:not(:disabled) {
    background: $color-card;
  }

  &:active:not(:disabled) {
    opacity: 0.7;
  }

  &:disabled {
    cursor: not-allowed;
    opacity: 0.55;
  }
}

.button-block {
  width: 100%;
}

.button-icon {
  display: inline-flex;
  flex-shrink: 0;
  width: 1.25rem;
  height: 1.25rem;
  color: inherit;

  :deep(svg) {
    width: 1.25rem;
    height: 1.25rem;
    stroke: currentColor;
  }
}
</style>
