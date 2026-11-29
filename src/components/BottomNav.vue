<script setup>
import { ref, computed, watch, onMounted, onBeforeUnmount } from 'vue';
import { useRoute } from 'vue-router';
import { useDisplay } from 'vuetify';
import { safe } from '@/composables/safeArea';

const route = useRoute();
const { height } = useDisplay();

// при прокрутке вниз меню уезжает и освобождает экран, при прокрутке вверх возвращается.
// Прячем сдвигом (transform), место под меню в раскладке остаётся — страница не прыгает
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

// 62px кнопок + полоска «домой» на iPhone (на Samsung — 0)
const navHeight = computed(() => 62 + Math.round(safe.bottom));
// телефон в горизонтальном положении на странице просмотра: весь экран отдаём плееру
const hidden = computed(() => away.value || (route.name === 'watch' && height.value < 500));
</script>

<template>
  <v-bottom-navigation grow color="primary" bg-color="surface" :height="navHeight" class="bottom-nav" :class="{ 'bottom-nav--away': hidden }">
    <v-btn to="/" exact><v-icon>mdi-home-variant</v-icon><span>Главная</span></v-btn>
    <v-btn to="/catalog"><v-icon>mdi-view-grid</v-icon><span>Каталог</span></v-btn>
    <v-btn to="/top"><v-icon>mdi-trophy</v-icon><span>Топ</span></v-btn>
    <v-btn to="/schedule"><v-icon>mdi-calendar-clock</v-icon><span>Расписание</span></v-btn>
    <v-btn to="/me"><v-icon>mdi-account-circle</v-icon><span>Профиль</span></v-btn>
  </v-bottom-navigation>
</template>
