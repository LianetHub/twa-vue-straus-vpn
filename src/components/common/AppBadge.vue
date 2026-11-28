<script setup lang="ts">
withDefaults(
  defineProps<{
    tone?: 'success' | 'warning' | 'danger' | 'neutral'
  }>(),
  {
    tone: 'neutral',
  },
)
</script>

<template>
  <span class="badge" :class="`badge-${tone}`">
    <slot />
  </span>
</template>

<style scoped lang="scss">
@use '@/assets/styles/abstracts/variables' as *;
@use '@/assets/styles/abstracts/mixins' as *;

.badge {
  display: inline-flex;
  align-items: center;
  padding: 0.25rem 0.5rem;
  border-radius: $radius-button;
  color: $color-ink;
  font-size: 0.75rem;
  font-weight: 700;
  line-height: 1.2;
  @include neo-stroke;
}

.badge-success {
  background: $color-success;
}

.badge-warning {
  background: $color-warning;
}

.badge-danger {
  background: $color-danger;
}

.badge-neutral {
  background: $color-neutral;
}
</style>
