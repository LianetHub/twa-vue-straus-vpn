<script setup lang="ts">
import { useToast } from '@/composables/useToast'

const { message } = useToast()
</script>

<template>
  <Transition name="toast">
    <p v-if="message" class="toast" role="status">{{ message }}</p>
  </Transition>
</template>

<style scoped lang="scss">
@use '@/assets/styles/abstracts/variables' as *;
@use '@/assets/styles/abstracts/mixins' as *;

.toast {
  position: fixed;
  z-index: $z-toast;
  bottom: calc(#{$size-nav} + #{$space-screen} + var(--inset-bottom));
  left: 50%;
  width: calc(100% - 2rem);
  max-width: $layout-max-width;
  margin: 0;
  padding: 0.75rem 1rem;
  border-radius: $radius-button;
  background: $color-surface;
  color: $color-ink;
  font-weight: 700;
  text-align: center;
  transform: translateX(-50%);
  @include neo-stroke;
}

.toast-enter-active,
.toast-leave-active {
  transition: opacity $duration-base;
}

.toast-enter-from,
.toast-leave-to {
  opacity: 0;
}
</style>
