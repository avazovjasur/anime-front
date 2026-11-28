import { createRouter, createWebHistory } from 'vue-router';
import HomeView from './views/HomeView.vue';

const router = createRouter({
  history: createWebHistory(),
  routes: [
    { path: '/', name: 'home', component: HomeView, meta: { title: 'Главная' } },
    { path: '/catalog', name: 'catalog', component: () => import('./views/CatalogView.vue'), meta: { title: 'Каталог' } },
    { path: '/top', name: 'top', component: () => import('./views/TopView.vue'), meta: { title: 'Топ' } },
    { path: '/schedule', name: 'schedule', component: () => import('./views/ScheduleView.vue'), meta: { title: 'Расписание' } },
    { path: '/me', name: 'me', component: () => import('./views/MeView.vue'), meta: { title: 'Моё' } },
    { path: '/anime/:alias', name: 'anime', component: () => import('./views/AnimeView.vue') },
    { path: '/watch/:alias/:ordinal', name: 'watch', component: () => import('./views/WatchView.vue') },
    { path: '/:pathMatch(.*)*', name: '404', component: () => import('./views/NotFoundView.vue') },
  ],
  scrollBehavior(to, from, saved) {
    if (saved) return new Promise((r) => setTimeout(() => r(saved), 60));
    if (to.path === from.path) return false; // смена фильтров/табов — не прыгаем наверх
    return { top: 0 };
  },
});

router.afterEach((to) => {
  if (to.meta.title) document.title = `${to.meta.title} · YumeFlix`;
});

export default router;
