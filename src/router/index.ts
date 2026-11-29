import { createRouter, createWebHistory, type RouteRecordRaw } from 'vue-router'

declare module 'vue-router' {
  interface RouteMeta {
    title?: string
    /** Кнопка «Назад» клиента Telegram. На четырёх вкладках её нет. */
    telegramBack?: boolean
  }
}

export const tabRoutes = [
  {
    path: '/',
    name: 'home',
    title: 'Главная',
    component: () => import('@/views/HomeView.vue'),
  },
  {
    path: '/tariffs',
    name: 'tariffs',
    title: 'Тарифы',
    component: () => import('@/views/TariffsView.vue'),
  },
  {
    path: '/profile',
    name: 'profile',
    title: 'Профиль',
    component: () => import('@/views/ProfileView.vue'),
  },
  {
    path: '/referrals',
    name: 'referrals',
    title: 'Партнёрам',
    component: () => import('@/views/ReferralsView.vue'),
  },
] as const

const routes: RouteRecordRaw[] = []

if (import.meta.env.DEV) {
  routes.push({
    path: '/ui',
    name: 'ui',
    component: () => import('@/views/UiKitView.vue'),
  })
}

routes.push(
  ...tabRoutes.map((tab) => ({
    path: tab.path,
    name: tab.name,
    component: tab.component,
    meta: { title: tab.title },
  })),
  {
    path: '/topup',
    name: 'topup',
    component: () => import('@/views/TopupView.vue'),
    meta: { title: 'Пополнение баланса', telegramBack: true },
  },
  {
    path: '/gift',
    name: 'gift',
    component: () => import('@/views/GiftView.vue'),
    meta: { title: 'Подарить подписку', telegramBack: true },
  },
  { path: '/orders/:id', name: 'order', component: () => import('@/views/OrderView.vue'), meta: { title: 'Оплата', telegramBack: true } },
  {
    path: '/:pathMatch(.*)*',
    name: 'not-found',
    component: () => import('@/views/NotFoundView.vue'),
    meta: { title: 'Страница не найдена', telegramBack: true },
  },
)

const router = createRouter({
  history: createWebHistory(import.meta.env.BASE_URL),
  routes,
})

export default router
