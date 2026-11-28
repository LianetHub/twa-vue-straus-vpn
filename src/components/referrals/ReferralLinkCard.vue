<script setup lang="ts">
import { computed } from 'vue'
import AppButton from '@/components/common/AppButton.vue'
import RefreshButton from '@/components/common/RefreshButton.vue'
import AppCard from '@/components/common/AppCard.vue'
import { useToast } from '@/composables/useToast'
import { useAccountStore } from '@/stores/account'
import { openBot } from '@/services/bot'
import { copyText } from '@/utils/clipboard'

const account = useAccountStore()
const toast = useToast()
const link = computed(() => account.snapshot?.referrals.link ?? null)
async function copyLink() {
  if (link.value) toast.show(await copyText(link.value) ? 'Ссылка скопирована' : 'Не удалось скопировать. Выделите ссылку вручную.')
}
</script>

<template>
  <AppCard class="panel">
    <h2 class="label">Реферальная ссылка</h2>
    <template v-if="link">
      <p class="value">{{ link }}</p>
      <AppButton block @click="copyLink">Скопировать ссылку</AppButton>
    </template>
    <template v-else>
      <p>Сначала откройте бот и нажмите «Начать». Затем обновите данные.</p>
      <AppButton block @click="openBot">Открыть бот</AppButton>
    </template>
    <RefreshButton :loading="account.loading" @click="account.fetch(true)" />
  </AppCard>
</template>

<style scoped lang="scss">
.panel { display: flex; flex-direction: column; gap: 0.75rem; min-width: 0; }
.label { font-size: 1.125rem; font-weight: 700; }
.value { max-width: 100%; overflow-wrap: anywhere; font-size: 0.875rem; user-select: text; }
</style>
