<script setup lang="ts">
defineProps<{
  title: string
  description: string
}>()
</script>

<template>
  <div class="empty">
    <p class="empty-title">{{ title }}</p>
    <p class="empty-description">{{ description }}</p>
    <div v-if="$slots.default" class="empty-action">
      <slot />
    </div>
  </div>
</template>

<style scoped lang="scss">
@use '@/assets/styles/abstracts/variables' as *;
@use '@/assets/styles/abstracts/mixins' as *;

.empty {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 0.5rem;
  text-align: center;
  @include card($color-surface);
}

.empty-title {
  font-size: 1.125rem;
  font-weight: 700;
}

.empty-description {
  font-size: 0.875rem;
}

.empty-action {
  margin-top: 0.5rem;
}
</style>
