<script setup lang="ts">
withDefaults(
  defineProps<{
    tone?: 'default' | 'accent' | 'info'
  }>(),
  {
    tone: 'default',
  },
)
</script>

<template>
  <div class="card" :class="`card-${tone}`">
    <slot />
  </div>
</template>

<style scoped lang="scss">
@use '@/assets/styles/abstracts/variables' as *;
@use '@/assets/styles/abstracts/mixins' as *;

.card-default {
  @include card($color-surface);
}

.card-accent,
.card-info {
  @include card($color-card);
}
</style>
