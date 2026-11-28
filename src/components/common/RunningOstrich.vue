<script setup lang="ts">
import { onMounted, onUnmounted, ref } from 'vue'
import runningUrl from '@/assets/images/brand/straus-running-12.webp'
import '@/assets/styles/components/running-ostrich.scss'
const ready = ref(false)
const failed = ref(false)
const root = ref<HTMLElement | null>(null)
const frameSize = ref(0)
let observer: ResizeObserver | undefined
onMounted(() => {
  observer = new ResizeObserver(([entry]) => {
    if (!entry) return
    // Whole CSS pixel offsets; never enlarge the original 360px cell.
    frameSize.value = Math.floor(Math.min(entry.contentRect.width, entry.contentRect.height, 360))
  })
  if (root.value) observer.observe(root.value)
})
onUnmounted(() => observer?.disconnect())
const grains = Array.from({ length: 18 }, (_, index) => ({
  '--drift': `${-3 - (index * 7 % 11) / 2}rem`,
  '--lift': `${-0.5 - (index * 5 % 9) / 5}rem`,
  '--delay': `${-(index * 0.071)}s`,
  '--life': `${0.48 + (index % 5) * 0.09}s`,
  '--size': `${0.0625 + (index % 3) * 0.025}rem`,
}))
</script>

<template>
  <div ref="root" class="running-ostrich" :class="{ ready, failed }" :style="{ '--frame-size': frameSize + 'px' }" aria-hidden="true">
    <div class="dust"><i v-for="puff in 4" :key="puff" :style="{ '--puff': puff }" /></div>
    <div class="sand-grains"><i v-for="(grain, index) in grains" :key="index" :style="grain" /></div>
    <div class="foot-shadow" />
    <div class="sprite-window">
      <img v-if="!failed" class="running-sheet" :src="runningUrl" width="1440" height="1080" alt="" draggable="false" @load="ready = true" @error="failed = true" />
    </div>
    <div v-if="!failed" class="runner-body-window">
      <img class="runner-body" :src="runningUrl" width="1440" height="1080" alt="" draggable="false" />
    </div>
  </div>
</template>
