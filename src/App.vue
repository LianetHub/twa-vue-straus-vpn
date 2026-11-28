<script setup lang="ts">
import { ref } from 'vue'
import AppPreloader from '@/components/common/AppPreloader.vue'
import AppLayout from '@/components/layout/AppLayout.vue'

// Every document launch gets a preloader; client-side tab navigation does not.
const showPreloader = ref(true)
const holdPreloader = (__VISUAL_PREVIEW__ || import.meta.env.DEV)
  && new URLSearchParams(window.location.search).get('preloader') === '1'

function hidePreloader(): void {
  showPreloader.value = false
}
</script>

<template>
  <AppLayout :aria-hidden="showPreloader || undefined" :inert="showPreloader || undefined" />
  <AppPreloader v-if="showPreloader" :persistent="holdPreloader" @closed="hidePreloader" />
</template>
