<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import sadUrl from '@/assets/images/brand/straus-sad.webp'
import waitingUrl from '@/assets/images/brand/straus-waiting.webp'
import happyUrl from '@/assets/images/brand/straus-mascot.webp'

const props = defineProps<{ mood: 'sad' | 'waiting' | 'happy'; compact?: boolean }>()
const source = computed(() => props.mood === 'sad' ? sadUrl : props.mood === 'happy' ? happyUrl : waitingUrl)
const failed = ref(false)
watch(source, () => { failed.value = false })
</script>

<template>
  <div class="state-mascot" :class="[{ compact }, mood]" aria-hidden="true">
    <img v-if="!failed" :key="source" :src="source" alt="" draggable="false" @error="failed = true" />
  </div>
</template>

<style scoped lang="scss">
.state-mascot {
  display: flex;
  align-items: center;
  justify-content: center;
  width: 12rem;
  height: 13rem;
  max-width: 100%;
  background: radial-gradient(ellipse at center, #e4f5ff 0 55%, transparent 56%);
}
.state-mascot img { display: block; width: 100%; height: 100%; object-fit: contain; }
.waiting img { animation: waiting-sway 3s ease-in-out infinite; transform-origin: center bottom; }
.compact { width: 4.5rem; height: 5rem; align-self: center; }
@keyframes waiting-sway { 0%, 100% { transform: rotate(-2deg); } 50% { transform: rotate(2deg); } }
@media (prefers-reduced-motion: reduce) { .waiting img { animation: none; } }
</style>
