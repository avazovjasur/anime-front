<script setup>
import { ref, computed, watch, onMounted, onBeforeUnmount } from 'vue';
import { useRoute } from 'vue-router';
import { useDisplay } from 'vuetify';
import { useUserStore } from '@/stores/user';
import UserAvatar from './UserAvatar.vue';

// Нижнее меню телефона: плавающая «стеклянная» панель. Место под неё резервирует класс .has-tabbar (App.vue),
// отступ от полоски «домой» iPhone — в CSS (--tabbar-bottom); на Samsung панель просто парит над краем.
const route = useRoute();
const user = useUserStore();
const { height } = useDisplay();

const tabs = [
  { to: '/', label: 'Главная', on: 'mdi-home-variant', off: 'mdi-home-variant-outline' },
  { to: '/catalog', label: 'Каталог', on: 'mdi-view-grid', off: 'mdi-view-grid-outline' },
  { to: '/top', label: 'Топ', on: 'mdi-trophy', off: 'mdi-trophy-outline' },
  { to: '/schedule', label: 'Расписание', on: 'mdi-calendar-clock', off: 'mdi-calendar-clock-outline' },
  { to: '/me', label: 'Профиль', on: 'mdi-account-circle', off: 'mdi-account-circle-outline', me: true },
];
const isOn = (t) => (t.to === '/' ? route.path === '/' : route.path.startsWith(t.to));

// при прокрутке вниз панель уезжает и освобождает экран, при прокрутке вверх возвращается
const away = ref(false);
let lastY = 0;
function onScroll() {
  const y = window.scrollY;
  const d = y - lastY;
  if (y < 80) away.value = false;
  else if (d > 8) away.value = true;
  else if (d < -8) away.value = false;
  if (Math.abs(d) > 8 || y < 80) lastY = y;
}
onMounted(() => { lastY = window.scrollY; window.addEventListener('scroll', onScroll, { passive: true }); });
onBeforeUnmount(() => window.removeEventListener('scroll', onScroll));
watch(() => route.fullPath, () => { away.value = false; lastY = 0; });

// телефон в горизонтальном положении на странице просмотра: весь экран отдаём плееру
const hidden = computed(() => away.value || (route.name === 'watch' && height.value < 500));
</script>

<template>
  <nav class="tabbar bottom-nav" :class="{ 'tabbar--away': hidden }" aria-label="Разделы">
    <router-link
      v-for="t in tabs"
      :key="t.to"
      :to="t.to"
      class="tabbar-item"
      :class="{ on: isOn(t) }"
      :aria-current="isOn(t) ? 'page' : undefined"
      draggable="false"
    >
      <span class="tabbar-ico">
        <UserAvatar v-if="t.me && !user.isGuest" :account="user.account" :size="26" />
        <v-icon v-else size="24">{{ isOn(t) ? t.on : t.off }}</v-icon>
      </span>
      <span class="tabbar-label">{{ t.label }}</span>
    </router-link>
  </nav>
</template>
