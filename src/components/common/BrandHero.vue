<script setup lang="ts">
import mascotUrl from '@/assets/images/brand/straus-mascot.webp'
withDefaults(defineProps<{ compact?: boolean }>(), { compact: false })
</script>

<template>
  <div class="brand-hero" :class="{ compact }">
    <div class="copy">
      <p class="eyebrow">STRAUS VPN</p>
      <p class="headline"><slot>Интернет<br /><span class="tagline">без ограничений</span></slot></p>
    </div>
    <img :src="mascotUrl" alt="" class="mascot" draggable="false" />
  </div>
</template>

<style scoped lang="scss">
@use '@/assets/styles/abstracts/variables' as *;
.brand-hero {
  position: relative;
  isolation: isolate;
  display: flex;
  align-items: center;
  min-height: 12rem;
  overflow: hidden;
  padding: 1.25rem;
  border: 0.0625rem solid $color-outline;
  border-radius: $radius-card;
  background: url('@/assets/images/brand/sky-clouds.svg') center bottom / cover, $gradient-sky;
}
.copy { position: relative; z-index: 1; width: 57%; }
.eyebrow { margin-bottom: 0.6rem; font-size: 0.625rem; font-weight: 700; letter-spacing: 0.14em; color: #41647d; }
.headline { font-size: 1.625rem; font-weight: 700; line-height: 1.15; letter-spacing: -0.04em; }
.headline span { color: #2873b2; }
.headline .tagline { font-size: 1.125rem; white-space: nowrap; letter-spacing: -0.04em; }
.mascot { position: absolute; right: -0.65rem; bottom: -0.5rem; width: 10rem; height: 12rem; object-fit: contain; transform: rotate(-5deg); }
.compact { min-height: 8.75rem; }
.compact .headline { font-size: 1.375rem; }
.compact .mascot { right: 0; width: 7.5rem; height: 9rem; bottom: -1rem; }
</style>
