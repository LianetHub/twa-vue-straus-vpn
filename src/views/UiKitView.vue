<script setup lang="ts">
import { ref } from 'vue'
import { Copy } from 'lucide-vue-next'
import AppBadge from '@/components/common/AppBadge.vue'
import AppButton from '@/components/common/AppButton.vue'
import AppCard from '@/components/common/AppCard.vue'
import AppField from '@/components/common/AppField.vue'
import AppLoader from '@/components/common/AppLoader.vue'
import AppModal from '@/components/common/AppModal.vue'
import EmptyState from '@/components/common/EmptyState.vue'
import { useToast } from '@/composables/useToast'

const clicks = ref(0)
const loading = ref(false)
const amount = ref('500')
const username = ref('')
const modalOpen = ref(false)
const persistentOpen = ref(false)
const { show } = useToast()

function countClick() {
  clicks.value += 1
}

async function loadClick() {
  loading.value = true
  clicks.value += 1
  await new Promise((resolve) => {
    window.setTimeout(resolve, 1200)
  })
  loading.value = false
}
</script>

<template>
  <main class="kit">
    <header class="kit-section">
      <h1 class="kit-title">Компоненты</h1>
      <p>Нажатий: {{ clicks }}</p>
    </header>

    <section class="kit-section">
      <h2 class="kit-heading">Кнопки</h2>
      <div class="kit-row">
        <AppButton @click="countClick">Основная</AppButton>
        <AppButton variant="secondary" @click="countClick">
          <template #icon>
            <Copy />
          </template>
          Светлая
        </AppButton>
        <AppButton variant="ghost" @click="countClick">Прозрачная</AppButton>
      </div>
      <div class="kit-row">
        <AppButton disabled @click="countClick">Недоступна</AppButton>
        <AppButton :loading="loading" @click="loadClick">
          {{ loading ? 'Ждём' : 'Загрузка' }}
        </AppButton>
      </div>
      <AppButton block @click="countClick">На всю ширину</AppButton>
    </section>

    <section class="kit-section">
      <h2 class="kit-heading">Карточки</h2>
      <AppCard>Белая поверхность</AppCard>
      <AppCard tone="accent">Голубая карточка</AppCard>
      <AppCard tone="info">Информационный блок</AppCard>
    </section>

    <section class="kit-section">
      <h2 class="kit-heading">Лоадер</h2>
      <div class="kit-row">
        <AppLoader size="sm" />
        <AppLoader size="md" />
      </div>
    </section>

    <section class="kit-section">
      <h2 class="kit-heading">Пустое состояние</h2>
      <EmptyState title="Платежей пока нет" description="Здесь появится история операций.">
        <AppButton @click="countClick">Выбрать тариф</AppButton>
      </EmptyState>
    </section>

    <section class="kit-section">
      <h2 class="kit-heading">Поля</h2>
      <AppField v-model="amount" label="Сумма" placeholder="0" inputmode="decimal" name="amount">
        <template #suffix>₽</template>
      </AppField>
      <p>В поле: {{ amount }}</p>
      <AppField
        v-model="username"
        label="Username"
        placeholder="username"
        name="username"
        error="Введите имя получателя"
      />
    </section>

    <section class="kit-section">
      <h2 class="kit-heading">Бейджи</h2>
      <div class="kit-row">
        <AppBadge tone="success">Оплачено</AppBadge>
        <AppBadge tone="warning">Ожидание</AppBadge>
        <AppBadge tone="danger">Ошибка</AppBadge>
        <AppBadge tone="neutral">Отменён</AppBadge>
      </div>
    </section>

    <section class="kit-section">
      <h2 class="kit-heading">Модалка и тост</h2>
      <div class="kit-row">
        <AppButton variant="secondary" @click="modalOpen = true">Открыть</AppButton>
        <AppButton variant="secondary" @click="persistentOpen = true">Не закрывать снаружи</AppButton>
        <AppButton variant="ghost" @click="show('Ключ скопирован')">Ключ скопирован</AppButton>
        <AppButton variant="ghost" @click="show('Ссылка скопирована')">Ссылка скопирована</AppButton>
      </div>
    </section>

    <AppModal :open="modalOpen" title="Обычная модалка" @close="modalOpen = false">
      <AppField v-model="username" label="Комментарий" placeholder="Текст" name="note" />
      <template #footer>
        <AppButton @click="modalOpen = false">Понятно</AppButton>
      </template>
    </AppModal>

    <AppModal
      :open="persistentOpen"
      title="Подтверждение"
      persistent
      @close="persistentOpen = false"
    >
      <p>Оверлей и Escape эту модалку не закрывают. Закрытие — крестиком или кнопкой.</p>
      <template #footer>
        <AppButton variant="secondary" @click="persistentOpen = false">Отмена</AppButton>
        <AppButton @click="persistentOpen = false">Подтвердить</AppButton>
      </template>
    </AppModal>
  </main>
</template>

<style scoped lang="scss">
@use '@/assets/styles/abstracts/variables' as *;

.kit {
  display: flex;
  flex-direction: column;
  gap: 1.5rem;
  padding: $space-screen;
}

.kit-section {
  display: flex;
  flex-direction: column;
  gap: 0.75rem;
}

.kit-title {
  font-size: 1.5rem;
  font-weight: 700;
}

.kit-heading {
  font-size: 1.125rem;
  font-weight: 700;
}

.kit-row {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 0.75rem;
}
</style>
