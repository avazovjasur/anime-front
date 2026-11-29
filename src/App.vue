<script setup>
import { onMounted } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import { useDisplay } from 'vuetify';
import AppHeader from '@/components/AppHeader.vue';
import BottomNav from '@/components/BottomNav.vue';
import AgeGate from '@/components/AgeGate.vue';
import AuthDialog from '@/components/AuthDialog.vue';
import InstallDialog from '@/components/InstallDialog.vue';
import AppToasts from '@/components/AppToasts.vue';
import { useUserStore } from '@/stores/user';
import { toast } from '@/composables/toast';

const { smAndDown } = useDisplay();
const user = useUserStore();
const route = useRoute();
const router = useRouter();

// результат входа через Google/Apple приходит параметрами в адресе после редиректа
const NAMES = { google: 'Google', apple: 'Apple' };
const ERRORS = {
  cancelled: 'Вход отменён',
  already_linked: 'Этот аккаунт уже привязан к другому профилю. Войдите в тот профиль или используйте другой аккаунт',
  google_disabled: 'Вход через Google пока не настроен на сервере',
  apple_disabled: 'Вход через Apple пока не настроен на сервере',
  state: 'Сессия входа устарела — попробуйте ещё раз',
  provider: 'Не удалось войти — попробуйте ещё раз',
};
async function handleAuthReturn() {
  await router.isReady();
  const { auth, linked, auth_error: err, ...rest } = route.query;
  if (!auth && !linked && !err) return;
  if (auth === 'new') toast('Аккаунт создан — история просмотра сохранена', { icon: 'mdi-account-check', timeout: 5000 });
  else if (auth === 'ok') toast(`С возвращением${user.account?.name ? ', ' + user.account.name : ''}!`, { icon: 'mdi-hand-wave' });
  if (linked) toast(`${NAMES[linked] || linked} привязан — теперь можно входить и так`, { icon: 'mdi-link-variant', timeout: 5000 });
  if (err) toast(ERRORS[err] || ERRORS.provider, { icon: 'mdi-alert-circle-outline', timeout: 6000 });
  router.replace({ query: rest });
}

onMounted(async () => {
  await user.load().catch(() => {});
  handleAuthReturn();
});
</script>

<template>
  <!-- has-tabbar: на телефоне снизу плавающее меню — резервируем под него место -->
  <v-app :class="{ 'has-tabbar': smAndDown }">
    <AppHeader />
    <v-main>
      <router-view v-slot="{ Component }">
        <!-- при входе/выходе кэш страниц сбрасывается — они перерисуются с данными нового аккаунта -->
        <keep-alive :key="user.authVersion" include="HomeView,CatalogView,TopView">
          <component :is="Component" />
        </keep-alive>
      </router-view>
    </v-main>
    <BottomNav v-if="smAndDown" />
    <AgeGate />
    <AuthDialog />
    <InstallDialog />
    <AppToasts />
  </v-app>
</template>
