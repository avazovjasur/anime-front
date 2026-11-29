<script setup>
import { ref, computed, onMounted, watch, nextTick } from 'vue';
import { keepTabsInView } from '@/composables/tabs';
import { useRoute, useRouter } from 'vue-router';
import { api } from '@/api';
import { useUserStore } from '@/stores/user';
import { toast } from '@/composables/toast';
import { plural } from '@/utils';
import AnimeCard from '@/components/AnimeCard.vue';
import ContinueCard from '@/components/ContinueCard.vue';
import ErrorState from '@/components/ErrorState.vue';
import UserAvatar from '@/components/UserAvatar.vue';
import AccountSecurity from '@/components/AccountSecurity.vue';

const route = useRoute();
const router = useRouter();
const user = useUserStore();
const me = ref(null);
const error = ref('');

const tab = computed({
  get: () => route.query.tab || 'continue',
  set: (t) => router.replace({ query: { tab: t } }),
});

// вкладки переключаются без прыжков страницы (см. composables/tabs.js)
const tabsAnchor = ref(null);
watch(() => route.query.tab, () => nextTick(() => keepTabsInView(tabsAnchor.value)));

async function load() {
  error.value = '';
  try {
    me.value = await api.get('/api/me');
    await user.load(true);
  } catch (e) {
    error.value = e.message;
  }
}
onMounted(load);
watch(() => user.authVersion, load);

const acc = computed(() => user.account);
const methods = computed(() => Object.entries(acc.value?.methods || {}).filter(([, v]) => v).map(([k]) => k));
const stats = computed(() => {
  const s = acc.value?.stats || {};
  return [
    { icon: 'mdi-play-box-multiple-outline', value: s.titles || 0, label: plural(s.titles || 0, 'тайтл начат', 'тайтла начато', 'тайтлов начато') },
    { icon: 'mdi-check-all', value: s.episodes || 0, label: plural(s.episodes || 0, 'серия просмотрена', 'серии просмотрено', 'серий просмотрено') },
    // меньше часа — показываем минуты; дробные часы по-русски — «часа»
    (s.hours || 0) < 1
      ? { icon: 'mdi-clock-outline', value: Math.round((s.hours || 0) * 60), label: plural(Math.round((s.hours || 0) * 60), 'минута просмотра', 'минуты просмотра', 'минут просмотра') }
      : { icon: 'mdi-clock-outline', value: s.hours, label: Number.isInteger(s.hours) ? plural(s.hours, 'час просмотра', 'часа просмотра', 'часов просмотра') : 'часа просмотра' },
    { icon: 'mdi-heart-outline', value: user.favIds.size, label: 'в избранном' },
  ];
});
// с днём месяц ставится в родительный падеж: «с 28 ноября 2026 г.»
const since = computed(() => (acc.value?.createdAt ? new Date(acc.value.createdAt).toLocaleDateString('ru', { day: 'numeric', month: 'long', year: 'numeric' }) : ''));

// избранное показываем из актуального состояния стора (снятие ♥ сразу убирает карточку)
const favorites = computed(() => (me.value?.favorites || []).filter((f) => f && user.isFav(f.id)));

async function dismiss(item) {
  await api.post('/api/me/dismiss', { releaseId: item.id });
  me.value.continue = me.value.continue.filter((x) => x.id !== item.id);
  api.invalidate('/api/home');
}
async function setAdult(v) {
  if (v) await user.requireAdult();
  else await user.setSetting({ adult: false });
  api.invalidate();
}
async function set(patch) {
  await user.setSetting(patch);
  toast('Сохранено', { icon: 'mdi-check' });
}
</script>

<template>
  <div class="page">
    <!-- ===== шапка профиля ===== -->
    <section class="profile-head">
      <UserAvatar :account="acc" :size="96" class="profile-avatar" />
      <div class="flex-grow-1" style="min-width: 0">
        <template v-if="acc && !acc.guest">
          <h1 class="profile-name">{{ acc.name || 'Мой профиль' }}</h1>
          <div class="profile-sub">
            <span v-if="acc.email || acc.methods.password">{{ acc.email || acc.methods.password.login }}</span>
            <span v-if="since">с нами с {{ since }}</span>
          </div>
          <div class="profile-methods">
            <span v-for="k in methods" :key="k" class="profile-method" :title="k">
              <v-icon size="16">{{ k === 'google' ? 'mdi-google' : k === 'apple' ? 'mdi-apple' : 'mdi-key-variant' }}</v-icon>
              {{ k === 'google' ? 'Google' : k === 'apple' ? 'Apple' : 'Пароль' }}
            </span>
            <button v-if="methods.length < 3" class="profile-method add" @click="tab = 'account'">
              <v-icon size="16">mdi-plus</v-icon>способ входа
            </button>
          </div>
        </template>
        <template v-else>
          <h1 class="profile-name">Гость</h1>
          <div class="profile-sub">История и избранное сейчас хранятся только в этом браузере</div>
          <div class="d-flex flex-wrap ga-2 mt-4">
            <v-btn color="primary" prepend-icon="mdi-account-plus" @click="user.openAuth('register', 'Создайте аккаунт — история просмотра сохранится')">Создать аккаунт</v-btn>
            <v-btn variant="tonal" prepend-icon="mdi-login" @click="user.openAuth('login')">Войти</v-btn>
          </div>
        </template>
      </div>
    </section>

    <!-- предупреждение для гостя с историей -->
    <v-alert v-if="acc?.guest && acc.stats.titles" type="warning" variant="tonal" class="mb-6" icon="mdi-cloud-off-outline">
      У вас {{ acc.stats.titles }} {{ plural(acc.stats.titles, 'тайтл', 'тайтла', 'тайтлов') }} в истории. Если очистить браузер или зайти с другого устройства — история пропадёт.
      <b class="cursor-pointer text-decoration-underline" @click="user.openAuth('register')">Сохранить в аккаунт</b>
    </v-alert>

    <!-- статистика -->
    <div class="profile-stats">
      <div v-for="s in stats" :key="s.label" class="stat">
        <v-icon color="primary" size="22">{{ s.icon }}</v-icon>
        <div class="stat-value">{{ s.value.toLocaleString('ru') }}</div>
        <div class="stat-label">{{ s.label }}</div>
      </div>
    </div>

    <div ref="tabsAnchor" />
    <v-tabs v-model="tab" class="ah-tabs tabs-sticky" show-arrows>
      <v-tab value="continue" prepend-icon="mdi-history">Продолжить</v-tab>
      <v-tab value="favorites" prepend-icon="mdi-heart-outline">Избранное</v-tab>
      <v-tab value="history" prepend-icon="mdi-clock-outline">История</v-tab>
      <v-tab value="settings" prepend-icon="mdi-tune-variant">Настройки</v-tab>
      <v-tab value="account" prepend-icon="mdi-shield-account-outline">Аккаунт</v-tab>
    </v-tabs>

    <div class="tab-body">
    <ErrorState v-if="error" :message="error" @retry="load" />
    <div v-else-if="!me" class="grid wide"><div v-for="i in 3" :key="i" class="sk sk-wide" /></div>

    <template v-else-if="tab === 'continue'">
      <div v-if="me.continue.length" class="grid wide">
        <ContinueCard v-for="it in me.continue" :key="it.id" :item="it" @dismiss="dismiss" />
      </div>
      <v-empty-state v-else icon="mdi-play-circle-outline" headline="Пока пусто" text="Здесь появится то, что вы начали смотреть">
        <template #actions><v-btn color="primary" to="/top" prepend-icon="mdi-trophy">Открыть топ</v-btn></template>
      </v-empty-state>
    </template>

    <template v-else-if="tab === 'favorites'">
      <div v-if="favorites.length" class="grid">
        <AnimeCard v-for="it in favorites" :key="it.id" :item="it" />
      </div>
      <v-empty-state v-else icon="mdi-heart-outline" headline="Избранное пусто" text="Нажимайте ♥ на карточках, чтобы сохранять аниме">
        <template #actions><v-btn color="primary" to="/catalog" prepend-icon="mdi-view-grid">В каталог</v-btn></template>
      </v-empty-state>
    </template>

    <template v-else-if="tab === 'history'">
      <div v-if="me.history.length" class="grid">
        <AnimeCard
          v-for="it in me.history"
          :key="it.id"
          :item="{ ...it, latest_episode: null }"
          :progress="it.progress.d ? (it.progress.t / it.progress.d) * 100 : 0"
          :subtitle="`${it.progress.ordinal} серия · ${new Date(it.progress.at).toLocaleDateString('ru')}`"
        />
      </div>
      <v-empty-state v-else icon="mdi-clock-outline" headline="История пуста" />
    </template>

    <v-card v-else-if="tab === 'settings'" color="surface" variant="flat" max-width="760" class="pa-2" border>
      <v-list bg-color="transparent" lines="two">
        <v-list-item prepend-icon="mdi-skip-next-circle-outline" title="Автовоспроизведение" subtitle="Следующая серия через 8 секунд после окончания">
          <template #append><v-switch :model-value="user.settings.autoplay" @update:model-value="(v) => set({ autoplay: v })" /></template>
        </v-list-item>
        <v-divider />
        <v-list-item prepend-icon="mdi-skip-forward-outline" title="Пропускать опенинг" subtitle="Автоматически, если у серии размечен опенинг">
          <template #append><v-switch :model-value="user.settings.autoskip" @update:model-value="(v) => set({ autoskip: v })" /></template>
        </v-list-item>
        <v-divider />
        <v-list-item prepend-icon="mdi-page-next-outline" title="Пропускать эндинг" subtitle="Сразу переходить к следующей серии">
          <template #append><v-switch :model-value="user.settings.autoskipEnding" @update:model-value="(v) => set({ autoskipEnding: v })" /></template>
        </v-list-item>
        <v-divider />
        <v-list-item prepend-icon="mdi-high-definition" title="Качество по умолчанию" subtitle="Если доступно для серии">
          <template #append>
            <v-btn-toggle :model-value="user.settings.quality" mandatory density="compact" color="primary" variant="tonal" rounded="lg" divided @update:model-value="(q) => set({ quality: q })">
              <v-btn :value="480">480</v-btn><v-btn :value="720">720</v-btn><v-btn :value="1080">1080</v-btn>
            </v-btn-toggle>
          </template>
        </v-list-item>
        <v-divider />
        <v-list-item prepend-icon="mdi-alert-octagon-outline" title="Контент 18+" subtitle="Этти-подборки и тайтлы 18+. Только для совершеннолетних">
          <template #append><v-switch :model-value="user.settings.adult" @update:model-value="setAdult" /></template>
        </v-list-item>
      </v-list>
      <div v-if="acc && !acc.guest" class="px-4 pb-3 text-caption muted">
        <v-icon size="14">mdi-cloud-check-outline</v-icon> Настройки сохраняются в аккаунте и действуют на всех устройствах
      </div>
    </v-card>

    <template v-else-if="tab === 'account'">
      <AccountSecurity v-if="acc && !acc.guest" :key="acc.id" />
      <div v-else class="guest-account">
        <v-icon size="48" color="primary">mdi-shield-account-outline</v-icon>
        <div class="text-h6 font-weight-bold mt-3">Создайте аккаунт, чтобы ничего не потерять</div>
        <div class="muted mt-1 mb-5">Войдите любым удобным способом — потом в профиле можно привязать остальные</div>
        <div style="max-width: 380px; width: 100%">
          <v-btn color="primary" size="large" block class="mb-3" prepend-icon="mdi-account-plus" @click="user.openAuth('register')">Создать аккаунт</v-btn>
          <v-btn variant="tonal" size="large" block prepend-icon="mdi-login" @click="user.openAuth('login')">У меня уже есть аккаунт</v-btn>
        </div>
      </div>
    </template>
    </div>
  </div>
</template>
