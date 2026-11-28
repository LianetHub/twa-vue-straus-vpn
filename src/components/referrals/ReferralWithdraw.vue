<script setup lang="ts">
import { computed, ref } from 'vue'
import AppButton from '@/components/common/AppButton.vue'
import AppModal from '@/components/common/AppModal.vue'
import { useToast } from '@/composables/useToast'
import { useReferralStore } from '@/stores/referral'
import { useUserStore } from '@/stores/user'
import { formatRub } from '@/utils/format'
import { errorMessage } from '@/utils/error-messages'

const referralStore = useReferralStore()
const userStore = useUserStore()
const toast = useToast()
const confirmOpen = ref(false)

const available = computed(() => referralStore.stats?.availableRub ?? 0)
const canWithdraw = computed(() => available.value > 0)

function openConfirm() {
  if (!canWithdraw.value || referralStore.withdrawLoading) return
  confirmOpen.value = true
}

function closeConfirm() {
  if (referralStore.withdrawLoading) return
  confirmOpen.value = false
}

async function confirm() {
  if (!canWithdraw.value || referralStore.withdrawLoading) return
  await referralStore.withdraw()
  if (referralStore.withdrawLoading) return
  if (referralStore.withdrawError) {
    confirmOpen.value = false
    return
  }
  confirmOpen.value = false
  toast.show('Бонусы переведены')
  void userStore.fetch()
  void referralStore.fetch()
}
</script>

<template>
  <section class="withdraw">
    <p v-if="referralStore.withdrawError" class="message">
      {{ errorMessage(referralStore.withdrawError.kind) }}
    </p>
    <AppButton
      v-if="referralStore.withdrawError"
      block
      :disabled="!canWithdraw"
      :loading="referralStore.withdrawLoading"
      @click="confirm"
    >
      Повторить
    </AppButton>
    <template v-else>
      <AppButton
        block
        :disabled="!canWithdraw"
        :loading="referralStore.withdrawLoading"
        @click="openConfirm"
      >
        Вывести на баланс
      </AppButton>
      <p v-if="!canWithdraw" class="hint">Выводить нечего</p>
    </template>
    <AppModal :open="confirmOpen" title="Подтвердите вывод" persistent @close="closeConfirm">
      <p class="summary">Перевести {{ formatRub(available) }} на баланс</p>
      <template #footer>
        <AppButton variant="secondary" :disabled="referralStore.withdrawLoading" @click="closeConfirm">
          Отмена
        </AppButton>
        <AppButton :loading="referralStore.withdrawLoading" @click="confirm">Подтвердить</AppButton>
      </template>
    </AppModal>
  </section>
</template>

<style scoped lang="scss">
.withdraw {
  display: flex;
  flex-direction: column;
  gap: 0.75rem;
  min-width: 0;
}

.message,
.hint,
.summary {
  margin: 0;
  font-weight: 700;
  line-height: 1.3;
}

.hint {
  font-weight: 500;
}
</style>
