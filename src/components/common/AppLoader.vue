<script setup lang="ts">
withDefaults(
  defineProps<{
    size?: 'sm' | 'md'
  }>(),
  {
    size: 'md',
  },
)
</script>

<template>
  <span class="loader" :class="`loader-${size}`" role="status" aria-label="Загрузка" />
</template>

<style scoped lang="scss">
@use '@/assets/styles/abstracts/variables' as *;

.loader {
  display: inline-block;
  box-sizing: border-box;
  border: $border-width solid currentColor;
  border-right-color: transparent;
  border-radius: 50%;
  animation: loader-spin 0.7s linear infinite;
}

.loader-sm {
  width: 1rem;
  height: 1rem;
}

.loader-md {
  width: 2rem;
  height: 2rem;
}

@keyframes loader-spin {
  to {
    transform: rotate(1turn);
  }
}
</style>
