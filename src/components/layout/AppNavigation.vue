<script setup lang="ts">
import { House, Tags, User, Users } from 'lucide-vue-next'
import type { Component } from 'vue'
import { tabRoutes } from '@/router'

const icons: Record<(typeof tabRoutes)[number]['name'], Component> = {
  home: House,
  tariffs: Tags,
  profile: User,
  referrals: Users,
}
</script>

<template>
  <nav class="nav" aria-label="Разделы">
    <RouterLink
      v-for="tab in tabRoutes"
      :key="tab.name"
      class="tab"
      :to="{ name: tab.name }"
    >
      <span class="tab-icon">
        <component :is="icons[tab.name]" />
      </span>
      <span class="tab-label">{{ tab.title }}</span>
    </RouterLink>
  </nav>
</template>

<style scoped lang="scss">
@use '@/assets/styles/abstracts/variables' as *;

.nav {
  display: flex;
  flex-shrink: 0;
  z-index: $z-nav;
  height: calc(#{$size-nav} + var(--inset-bottom));
  padding-bottom: var(--inset-bottom);
  background: $color-surface;
  border-top: 0.0625rem solid $color-outline;
}

.tab {
  display: flex;
  flex: 1;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 0.25rem;
  min-width: 0;
  color: $color-ink;

  &:focus-visible {
    outline: $border-width solid $color-ink;
    outline-offset: -0.125rem;
  }
}

.tab-icon {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  min-width: 2.75rem;
  height: 1.875rem;
  border-radius: 1rem;

  :deep(svg) {
    width: 1.25rem;
    height: 1.25rem;
    stroke: currentColor;
  }
}

.tab.router-link-exact-active .tab-icon {
  background: $color-accent;
}

.tab.router-link-exact-active .tab-label {
  font-weight: 700;
}

.tab-label {
  font-size: 0.75rem;
  font-weight: 500;
  line-height: 1.1;
  white-space: nowrap;
}
</style>
