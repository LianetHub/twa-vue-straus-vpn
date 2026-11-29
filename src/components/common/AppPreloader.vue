<script setup lang="ts">
import { onMounted, onUnmounted, ref, watch } from 'vue'
import RunningOstrich from '@/components/common/RunningOstrich.vue'
import wordmarkUrl from '@/assets/images/brand/straus-wordmark.webp'

const props = withDefaults(defineProps<{ persistent?: boolean; ready?: boolean }>(), { ready: true })

const FADE_MS = 250
const PRELOADER_MS = 1500
const emit = defineEmits<{ done: []; closed: [] }>()
const leaving = ref(false)
const minimumElapsed = ref(false)
let holdTimer = 0
let fadeTimer = 0
onMounted(() => {
  holdTimer = window.setTimeout(() => {
    minimumElapsed.value = true
  }, PRELOADER_MS)
})
watch(() => [minimumElapsed.value, props.ready, props.persistent], () => {
  if (!minimumElapsed.value || !props.ready || props.persistent || leaving.value) return
  leaving.value = true
  emit('done')
  fadeTimer = window.setTimeout(() => emit('closed'), FADE_MS)
})
onUnmounted(() => {
  window.clearTimeout(holdTimer)
  window.clearTimeout(fadeTimer)
})
</script>

<template>
  <div class="preloader" :class="{ 'is-leaving': leaving }" role="status" aria-live="polite" aria-label="Загрузка">
    <div class="clouds" aria-hidden="true" />
    <img class="wordmark" :src="wordmarkUrl" alt="STRAUS VPN" width="1200" height="230" />
    <div class="mascot">
      <RunningOstrich />
    </div>
    <div class="sand" aria-hidden="true"><div class="sand-track" /><div class="sand-base" /></div>
    <p class="loading-label">Загружаем ваш кабинет<span aria-hidden="true">…</span></p>
  </div>
</template>

<style scoped lang="scss">
@use '@/assets/styles/abstracts/variables' as *;
.preloader {
  position: fixed;
  z-index: $z-preloader;
  inset: 0 auto 0 50%;
  display: flex;
  flex-direction: column;
  align-items: center;
  width: min(100%, $layout-max-width);
  padding: calc(3rem + var(--inset-top)) 1.5rem calc(1.75rem + var(--inset-bottom));
  overflow: hidden;
  background: $gradient-sky;
  transform: translateX(-50%);
  transition: opacity $duration-base ease;
}
.is-leaving { opacity: 0; }
.clouds { position: absolute; z-index: 0; inset: 10% -40% 0; background: url('@/assets/images/brand/sky-clouds.svg') center bottom / auto 100% no-repeat; pointer-events: none; }
.wordmark { position: relative; z-index: 2; width: 19rem; max-width: 100%; height: auto; }
.mascot { position: relative; z-index: 1; display: flex; flex: 1; align-items: center; justify-content: center; width: 100%; min-height: 0; padding: 1.5rem 0 3rem; }
.mascot :deep(.running-ostrich) { width: min(100%, 22.5rem); max-height: 100%; aspect-ratio: 1; }
.sand { position: absolute; right: 0; bottom: 0; left: 0; height: calc(5.5rem + var(--inset-bottom)); overflow: hidden; pointer-events: none; }
.sand-track { width: 200%; height: 5.5rem; background: url('@/assets/images/brand/preloader-wave.svg') 0 0 / 100% 100% no-repeat; animation: preloader-sand 5s linear infinite; will-change: transform; }
.sand-base { position: absolute; top: 5.5rem; bottom: 0; left: 0; right: 0; background: #ffda33; }
.loading-label { position: relative; z-index: 2; font-size: 0.75rem; font-weight: 500; }
@media (prefers-reduced-motion: reduce) { .sand-track { animation: none; } }
</style>
