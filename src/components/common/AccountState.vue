<script setup lang="ts">
import { onMounted } from 'vue'
import ScreenState from '@/components/common/ScreenState.vue'
import AppButton from '@/components/common/AppButton.vue'
import StateMascot from '@/components/common/StateMascot.vue'
import { useAccountStore } from '@/stores/account'

const account = useAccountStore()
onMounted(() => { void account.fetch() })
</script>

<template>
  <ScreenState
    :loading="account.snapshot === null && account.error === null"
    :error="account.snapshot === null ? account.error?.kind : null"
    :retrying="account.loading"
    @retry="account.fetch(true)"
  >
    <div v-if="account.error && account.snapshot" class="refresh-error" role="alert">
      <StateMascot :mood="account.loading ? 'waiting' : 'sad'" compact />
      <p>Не удалось обновить данные. Показаны ранее загруженные сведения.</p>
      <AppButton variant="secondary" :loading="account.loading" @click="account.fetch(true)">Повторить</AppButton>
    </div>
    <slot v-if="account.snapshot" :account="account.snapshot" />
  </ScreenState>
</template>

<style scoped lang="scss">
.refresh-error { display: flex; flex-direction: column; gap: 0.75rem; font-size: 0.875rem; }
</style>
