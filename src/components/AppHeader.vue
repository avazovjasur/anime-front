<script setup>
import { ref, computed, onMounted, onBeforeUnmount } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import { useDisplay } from 'vuetify';
import SearchBox from './SearchBox.vue';
import MobileSearch from './MobileSearch.vue';
import UserAvatar from './UserAvatar.vue';
import BrandMark from './BrandMark.vue';
import { api } from '@/api';
import { useUserStore } from '@/stores/user';
import { isStandalone, installOpen } from '@/composables/install';
import { safe } from '@/composables/safeArea';

const route = useRoute();
const router = useRouter();
const user = useUserStore();
const { mdAndUp, width, height } = useDisplay();
// шапка: 76px на компьютере, 64px на телефоне и планшете, 56px на телефоне в горизонтальном положении (экран низкий)
// + строка состояния, когда сайт открыт как приложение (контент рисуется под ней, см. viewport-fit=cover)
const barHeight = computed(() => (mdAndUp.value ? 76 : height.value < 500 ? 56 : 64) + Math.round(safe.top));
// рядом с меню из пяти пунктов открытому полю поиска не хватает места до 1280px,
// а гостю (у него ещё кнопка «Войти») — до 1600px. Тогда поиск сворачивается в кнопку
const compactSearch = computed(() => width.value >= 960 && (width.value < 1280 || (user.isGuest && width.value < 1600)));

const nav = [
  { to: '/', label: 'Главная' },
  { to: '/catalog', label: 'Каталог' },
  { to: '/top', label: 'Топ' },
  { to: '/schedule', label: 'Расписание' },
  { to: { path: '/me', query: { tab: 'favorites' } }, label: 'Избранное' },
];
const isActive = (to) => {
  if (typeof to === 'object') return route.path === to.path && route.query.tab === to.query.tab;
  return to === '/' ? route.path === '/' : route.path.startsWith(to);
};

// на главной шапка прозрачная поверх слайдера, при прокрутке становится сплошной
const scrolled = ref(false);
const onScroll = () => (scrolled.value = window.scrollY > 24);
onMounted(() => { onScroll(); window.addEventListener('scroll', onScroll, { passive: true }); });
onBeforeUnmount(() => window.removeEventListener('scroll', onScroll));
// на телефоне первый блок главной — карточки под шапкой, прозрачная шапка там не нужна
const clear = computed(() => mdAndUp.value && route.name === 'home' && !scrolled.value);
const searchOpen = ref(false);

const rolling = ref(false);
async function random() {
  rolling.value = true;
  try {
    const r = await api.get('/api/random');
    router.push('/anime/' + r.alias);
  } finally {
    rolling.value = false;
  }
}

const menu = [
  { to: '/me', icon: 'mdi-account-circle-outline', title: 'Профиль' },
  { to: '/me?tab=continue', icon: 'mdi-history', title: 'Продолжить просмотр' },
  { to: '/me?tab=favorites', icon: 'mdi-heart-outline', title: 'Избранное' },
  { to: '/me?tab=settings', icon: 'mdi-cog-outline', title: 'Настройки' },
];
const standalone = isStandalone();
const menuOpen = ref(false);
function openInstall() {
  menuOpen.value = false;
  installOpen.value = true;
}
const methodsCount = computed(() => Object.values(user.account?.methods || {}).filter(Boolean).length);
async function toggleAdult(v) {
  if (v) await user.requireAdult();
  else await user.setSetting({ adult: false });
  api.invalidate();
}
</script>

<template>
  <v-app-bar flat :height="barHeight" class="appbar" :class="{ 'appbar--clear': clear, 'appbar--m': !mdAndUp }">
    <div class="appbar-grid">
      <router-link to="/" class="logo" aria-label="YumeFlix — на главную">
        <BrandMark :size="mdAndUp ? 40 : 34" class="logo-mark" />
        <span class="logo-text">Yume<span>Flix</span></span>
      </router-link>

      <nav v-if="mdAndUp" class="nav-pill" aria-label="Основная навигация">
        <router-link v-for="n in nav" :key="n.label" :to="n.to" class="nav-item" :class="{ active: isActive(n.to) }">{{ n.label }}</router-link>
      </nav>

      <div class="appbar-actions">
        <SearchBox v-if="mdAndUp" :compact="compactSearch" />
        <!-- телефон: поиск открывается на весь экран -->
        <v-btn v-else icon variant="text" class="appbar-icon" aria-label="Поиск" @click="searchOpen = true"><v-icon size="26">mdi-magnify</v-icon></v-btn>

        <v-btn v-if="mdAndUp" icon variant="text" class="appbar-icon" :loading="rolling" aria-label="Случайное аниме" @click="random">
          <v-icon>mdi-dice-multiple-outline</v-icon>
          <v-tooltip activator="parent" location="bottom" text="Случайное аниме" />
        </v-btn>

        <!-- гость: заметная кнопка входа -->
        <v-btn v-if="user.isGuest && mdAndUp" color="primary" variant="flat" class="ml-1" prepend-icon="mdi-login" @click="user.openAuth('login')">Войти</v-btn>

        <v-menu v-model="menuOpen" location="bottom end" offset="10" :close-on-content-click="false">
          <template #activator="{ props }">
            <v-btn v-bind="props" icon variant="text" class="appbar-icon" aria-label="Профиль">
              <UserAvatar :account="user.account" :size="38" />
            </v-btn>
          </template>
          <v-card min-width="300" class="pa-2" color="surface" border>
            <!-- шапка меню -->
            <div class="d-flex align-center ga-3 pa-3">
              <UserAvatar :account="user.account" :size="48" />
              <div style="min-width: 0">
                <template v-if="!user.isGuest">
                  <div class="font-weight-bold ellipsis">{{ user.account.name || 'Мой профиль' }}</div>
                  <div class="text-caption muted ellipsis">{{ user.account.email || user.account.methods.password?.login }}</div>
                </template>
                <template v-else>
                  <div class="font-weight-bold">Гость</div>
                  <div class="text-caption muted">История хранится только в этом браузере</div>
                </template>
              </div>
            </div>

            <div v-if="user.isGuest" class="px-3 pb-3 d-flex ga-2">
              <v-btn color="primary" class="flex-grow-1" @click="user.openAuth('login')">Войти</v-btn>
              <v-btn variant="tonal" class="flex-grow-1" @click="user.openAuth('register')">Регистрация</v-btn>
            </div>
            <v-alert
              v-else-if="methodsCount === 1"
              type="warning"
              variant="tonal"
              density="compact"
              class="mx-2 mb-2 text-body-2"
              icon="mdi-shield-alert-outline"
            >
              Привяжите второй способ входа, чтобы не потерять аккаунт.
              <router-link to="/me?tab=account" class="font-weight-bold text-warning">Настроить</router-link>
            </v-alert>

            <v-divider class="my-1" />
            <v-list density="comfortable" bg-color="transparent" nav class="pa-0">
              <!-- :active="false": роутер игнорирует ?tab=, и все ссылки на /me подсвечивались бы как активные -->
              <v-list-item v-for="m in menu" :key="m.to" :to="m.to" :active="false" :prepend-icon="m.icon" :title="m.title" rounded="lg" />
              <v-list-item v-if="!user.isGuest" to="/me?tab=account" :active="false" prepend-icon="mdi-shield-account-outline" title="Аккаунт и вход" rounded="lg" />
              <!-- как приложение: без панелей браузера, видео на весь экран -->
              <v-list-item v-if="!standalone" prepend-icon="mdi-cellphone-arrow-down" title="Установить приложение" rounded="lg" @click="openInstall" />
            </v-list>
            <v-divider class="my-1" />
            <v-list-item prepend-icon="mdi-alert-octagon-outline" title="Контент 18+" rounded="lg">
              <template #append><v-switch :model-value="user.settings.adult" density="compact" @update:model-value="toggleAdult" /></template>
            </v-list-item>
            <template v-if="!user.isGuest">
              <v-divider class="my-1" />
              <v-list-item prepend-icon="mdi-logout" title="Выйти" rounded="lg" class="text-error" @click="user.logout()" />
            </template>
          </v-card>
        </v-menu>
      </div>
    </div>
  </v-app-bar>
  <MobileSearch v-if="!mdAndUp" v-model="searchOpen" />
</template>
