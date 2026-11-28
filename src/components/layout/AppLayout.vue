<script setup lang="ts">
import { computed, nextTick, onMounted, onUnmounted, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import OfflineBanner from '@/components/common/OfflineBanner.vue'
import AppToast from '@/components/common/AppToast.vue'
import AppHeader from '@/components/layout/AppHeader.vue'
import AppNavigation from '@/components/layout/AppNavigation.vue'
import StateMascot from '@/components/common/StateMascot.vue'
import ScreenState from '@/components/common/ScreenState.vue'
import { useOnline } from '@/composables/useOnline'
import { sessionRejected } from '@/services/session'
import { bindBackButton, getLaunchFirstName, setBackButtonVisible } from '@/services/telegram'
import { useAccountStore } from '@/stores/account'
import { consumeBotReturn } from '@/services/bot'
import { errorMessage } from '@/utils/error-messages'

const account = useAccountStore()
const headerName = computed(() => {
  if (account.snapshot) return account.snapshot.user.firstName
  return getLaunchFirstName() ?? ''
})
const online = useOnline()
const sessionMessage = errorMessage('unauthorized')
const router = useRouter()
const route = useRoute()
const screen = ref<HTMLElement | null>(null)
const waitingForAccount = computed(() => account.snapshot === null && account.error === null)
const isNotFound = computed(() => route.name === 'not-found')
const showAccountState = computed(() => route.name !== 'ui' && !isNotFound.value && account.snapshot === null)

function refreshAfterBot() {
  if (document.visibilityState === 'visible' && consumeBotReturn()) void account.refreshAfterReturn()
}
onMounted(() => {
  void account.fetch()
  window.addEventListener('focus', refreshAfterBot)
  document.addEventListener('visibilitychange', refreshAfterBot)
})
onUnmounted(() => {
  window.removeEventListener('focus', refreshAfterBot)
  document.removeEventListener('visibilitychange', refreshAfterBot)
})

function goBack(): void {
  const back = (window.history.state as { back?: string | null } | null)?.back
  if (back) router.back()
  else void router.replace({ name: 'home' })
}

bindBackButton(goBack)

watch(
  () => route.meta.telegramBack === true,
  (visible) => setBackButtonVisible(visible),
  { immediate: true },
)

watch(
  () => route.fullPath,
  async () => {
    await nextTick()
    if (route.hash) return
    screen.value?.scrollTo({ top: 0, left: 0 })
  },
)
</script>

<template>
  <div class="layout">
    <main ref="screen" class="layout-screen">
      <AppHeader :name="headerName" :balance-stars="account.balanceStars" :balance-loading="account.loading || waitingForAccount" />
      <OfflineBanner v-if="!online || account.error?.kind === 'timeout'" :loading="account.loading" @retry="account.fetch(true)" />
      <div v-if="sessionRejected && !isNotFound" class="session">
        <StateMascot mood="sad" />
        <p class="session-message">{{ sessionMessage }}</p>
      </div>
      <div v-else class="page-content">
        <ScreenState v-if="showAccountState" fill :loading="waitingForAccount" :error="account.error?.kind" :retrying="account.loading" @retry="account.fetch(true)" />
        <RouterView v-else />
      </div>
    </main>
    <AppNavigation />
    <AppToast />
  </div>
</template>

<style scoped lang="scss">
@use '@/assets/styles/abstracts/variables' as *;

.layout {
  display: flex;
  flex-direction: column;
  height: 100%;
  min-width: 0;
  overflow: hidden;
  background: url('@/assets/images/brand/sky-clouds.svg') center bottom / 100% auto no-repeat, $color-bg;
}

.layout-screen {
  display: flex;
  flex-direction: column;
  position: relative;
  flex: 1;
  min-width: 0;
  min-height: 0;
  overflow-x: hidden;
  overflow-y: auto;
  padding: 0 $space-screen $space-screen;
  scroll-padding-top: calc(#{$size-header} + #{$space-screen} + var(--inset-top) + 0.25rem);
  overscroll-behavior: contain;
}
.page-content { display: flex; flex-direction: column; flex: 1 0 auto; min-width: 0; }
.page-content > :deep(.screen), .page-content > :deep(.home) { flex: 1; }

.session {
  flex: 1;
  display: flex;
  flex-direction: column;
  gap: 1rem;
  align-items: center;
  justify-content: center;
  min-height: 12rem;
  text-align: center;
}

.session-message {
  margin: 0;
  font-weight: 700;
  line-height: 1.3;
}
</style>
