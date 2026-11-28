<script setup lang="ts">
import { RefreshCw } from 'lucide-vue-next'
defineProps<{ loading?: boolean }>()
defineEmits<{ click: [] }>()
</script>

<template>
  <button class="refresh-button" :disabled="loading" :aria-busy="loading || undefined" @click="$emit('click')">
    <RefreshCw aria-hidden="true" :class="{ spinning: loading }" />
    <span>Обновить данные</span>
  </button>
</template>

<style scoped lang="scss">
@use '@/assets/styles/abstracts/variables' as *;
.refresh-button { display: inline-flex; align-items: center; justify-content: center; gap: 0.5rem; width: 100%; min-height: 3.125rem; padding: 0.75rem 1rem; border: 0.0625rem solid #c1dfea; border-radius: 0.875rem; background: #e1f1fb; color: #24577c; font-size: 0.875rem; font-weight: 500; cursor: pointer; transition: background 0.15s, color 0.15s; }
.refresh-button:hover:not(:disabled) { background: #cce8f9; color: $color-ink; }
.refresh-button:focus-visible { outline: $border-width solid $color-ink; outline-offset: 0.125rem; }
.refresh-button:disabled { cursor: wait; opacity: 0.7; }
.refresh-button svg { width: 1rem; height: 1rem; flex-shrink: 0; }
.spinning { animation: refresh-spin 1s linear infinite; }
@keyframes refresh-spin { to { transform: rotate(360deg); } }
@media (prefers-reduced-motion: reduce) { .spinning { animation: none; } }
</style>
