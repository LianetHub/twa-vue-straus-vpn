<script setup lang="ts">
import { ChevronDown } from 'lucide-vue-next'
import { connectionGuides } from '@/content/guides'
</script>

<template>
  <section class="guides">
    <h2 class="title">Инструкции</h2>
    <details v-for="guide in connectionGuides" :key="guide.id" class="guide">
      <summary class="summary">
        <span>{{ guide.title }}</span>
        <ChevronDown class="chevron" aria-hidden="true" />
      </summary>
      <p class="body">{{ guide.body }}</p>
    </details>
  </section>
</template>

<style scoped lang="scss">
@use '@/assets/styles/abstracts/variables' as *;
@use '@/assets/styles/abstracts/mixins' as *;

.guides {
  display: flex;
  flex-direction: column;
  gap: 0.5rem;
  min-width: 0;
}

.title {
  font-size: 1rem;
  font-weight: 700;
  line-height: 1.2;
}

.guide {
  min-width: 0;
  @include card($color-surface);
}

.summary {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 0.75rem;
  font-weight: 700;
  line-height: 1.2;
  list-style: none;
  cursor: pointer;

  &::-webkit-details-marker {
    display: none;
  }

  &:focus-visible {
    outline: $border-width solid $color-ink;
    outline-offset: 0.125rem;
  }
}

.summary::marker {
  content: '';
}

.chevron {
  flex-shrink: 0;
  width: 1.25rem;
  height: 1.25rem;
  transition: transform $duration-fast;
}

.guide[open] .chevron {
  transform: rotate(180deg);
}

.body {
  margin: 0.75rem 0 0;
  white-space: pre-line;
}
</style>
