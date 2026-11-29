<script setup lang="ts">
import { nextTick, onMounted, ref } from 'vue'
import AppPreloader from '@/components/common/AppPreloader.vue'
import AppLayout from '@/components/layout/AppLayout.vue'
import { useAccountStore } from '@/stores/account'
import { useTariffsStore } from '@/stores/tariffs'

// Every document launch gets a preloader; client-side tab navigation does not.
const showPreloader = ref(true)
const initialized = ref(false)
const account = useAccountStore()
const tariffs = useTariffsStore()
const holdPreloader = import.meta.env.DEV
  && new URLSearchParams(window.location.search).get('preloader') === '1'

onMounted(async () => {
  await Promise.allSettled([account.fetch(), tariffs.fetch()])
  await nextTick()
  initialized.value = true
})

function hidePreloader(): void {
  showPreloader.value = false
}
</script>

<template>
  <AppLayout :aria-hidden="showPreloader || undefined" :inert="showPreloader || undefined" />
  <AppPreloader v-if="showPreloader" :ready="initialized" :persistent="holdPreloader" @closed="hidePreloader" />
</template>
