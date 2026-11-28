<script setup lang="ts">
import { computed } from 'vue'
import AppButton from '@/components/common/AppButton.vue'
import RefreshButton from '@/components/common/RefreshButton.vue'
import AppCard from '@/components/common/AppCard.vue'
import { useToast } from '@/composables/useToast'
import { useAccountStore } from '@/stores/account'
import { openBot } from '@/services/bot'
import { copyText } from '@/utils/clipboard'

const store = useAccountStore()
const toast = useToast()
const key = computed(() => store.snapshot?.subscription.vpnKey ?? null)
async function copyKey() {
  if (key.value) toast.show(await copyText(key.value) ? 'Ключ скопирован' : 'Не удалось скопировать. Выделите ключ вручную.')
}
</script>

<template>
  <section id="connect">
    <AppCard class="panel">
      <template v-if="key">
        <h2 class="label">Сохранённый VPN-ключ</h2>
        <p class="value">{{ key }}</p>
        <p class="note">Наличие ключа не подтверждает срок действия подписки. Уточните его в боте.</p>
        <AppButton block @click="copyKey">Скопировать</AppButton>
      </template>
      <template v-else>
        <h2 class="label">VPN-ключ</h2>
        <p v-if="!store.snapshot?.clientFound">Сначала откройте бот и нажмите «Начать».</p>
        <p v-else-if="store.snapshot.subscription.keyState === 'missing'">Сохранённый ключ не найден. Проверьте его выдачу в боте.</p>
        <p v-else>Откройте бот, чтобы получить свой ключ.</p>
      </template>
      <AppButton block variant="secondary" @click="openBot">Открыть бот</AppButton>
      <RefreshButton :loading="store.loading" @click="store.fetch(true)" />
    </AppCard>
  </section>
</template>

<style scoped lang="scss">
.panel { display: flex; flex-direction: column; gap: 0.75rem; min-width: 0; }
.label { font-size: 1.125rem; font-weight: 700; }
.value { max-width: 100%; font-family: ui-monospace, monospace; font-size: 0.875rem; overflow-wrap: anywhere; user-select: text; }
.note { font-size: 0.875rem; line-height: 1.4; }
</style>
