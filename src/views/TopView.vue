<script setup>
import PosterImg from '@/components/PosterImg.vue';
import { ref, computed, watch, onMounted, nextTick } from 'vue';
import { keepTabsInView } from '@/composables/tabs';
import { useRoute, useRouter } from 'vue-router';
import { api } from '@/api';
import { useUserStore } from '@/stores/user';
import { score, scoreColor, ECCHI } from '@/utils';
import ErrorState from '@/components/ErrorState.vue';
import GenreSelect from '@/components/GenreSelect.vue';
import ScrollTop from '@/components/ScrollTop.vue';

defineOptions({ name: 'TopView' });

const route = useRoute();
const router = useRouter();
const user = useUserStore();

const refs = ref(null);
const items = ref([]);
const loading = ref(false);
const error = ref('');
const locked = ref(false);
const shown = ref(30);
const now = new Date().getFullYear();

const TABS = [
  { value: 'hits', title: 'Хиты всех времён', icon: 'mdi-trophy', desc: 'Лучшее за всю историю AniLibria' },
  { value: 'ongoing', title: 'Сейчас в эфире', icon: 'mdi-broadcast', desc: 'Лучшие из выходящих прямо сейчас' },
  { value: 'year', title: 'Лучшее за год', icon: 'mdi-calendar-star', desc: 'Самые сильные тайтлы выбранного года' },
  { value: 'movies', title: 'Фильмы', icon: 'mdi-movie-open-outline', desc: 'Полнометражные аниме' },
  { value: 'genre', title: 'По жанру', icon: 'mdi-drama-masks', desc: 'Топ внутри одного жанра' },
  { value: 'ecchi', title: 'Этти', icon: 'mdi-fire', desc: 'Жанр «Этти» в базе AniLibria', adult: true },
];
const TYPE_GROUPS = [
  { title: 'Все типы', value: '' },
  { title: 'ТВ-сериалы', value: 'TV' },
  { title: 'Фильмы', value: 'MOVIE' },
  { title: 'OVA / ONA', value: 'OVA,ONA,OAD,WEB' },
  { title: 'Спешлы', value: 'SPECIAL' },
];

const tab = computed(() => route.query.tab || 'hits');
const tabInfo = computed(() => TABS.find((t) => t.value === tab.value) || TABS[0]);
const genre = computed(() => Number(route.query.genre) || null);
const year = computed(() => Number(route.query.year) || now);
const types = computed(() => route.query.types || '');
const years = computed(() =>
  refs.value?.years ? [...refs.value.years].reverse().filter((y) => y <= now) : Array.from({ length: 16 }, (_, i) => now - i)
);
const genresNoEcchi = computed(() => (refs.value?.genres || []).filter((g) => g.id !== ECCHI));

const setQuery = (patch) => router.replace({ path: '/top', query: { ...route.query, ...patch } });
const tabsAnchor = ref(null);
watch(() => route.query.tab, () => nextTick(() => keepTabsInView(tabsAnchor.value)));
const setTab = (t) => router.replace({ path: '/top', query: { tab: t, ...(route.query.types && t !== 'movies' ? { types: route.query.types } : {}) } });

const podium = computed(() => (items.value.length >= 3 ? items.value.slice(0, 3) : []));
const rest = computed(() => items.value.slice(podium.value.length, shown.value));

let gen = 0;
async function load() {
  const my = ++gen;
  loading.value = true;
  error.value = '';
  locked.value = false;
  shown.value = 30;
  const q = new URLSearchParams({ limit: 100 });
  if (tab.value === 'ongoing') q.set('ongoing', '1');
  if (tab.value === 'year') q.set('year', year.value);
  if (tab.value === 'movies') q.set('types', 'MOVIE');
  else if (types.value) q.set('types', types.value);
  if (tab.value === 'genre') q.set('genre', genre.value || genresNoEcchi.value[0]?.id || 1);
  if (tab.value === 'ecchi') {
    // не дёргаем сервер ради заведомого 403 — сразу показываем экран подтверждения
    await user.load().catch(() => {});
    if (my !== gen) return;
    if (!user.settings.adult) {
      locked.value = true;
      items.value = [];
      loading.value = false;
      return;
    }
    q.set('genre', ECCHI);
  }
  try {
    const d = await api.get('/api/top?' + q, { ttl: 300 });
    if (my === gen) items.value = d.items;
  } catch (e) {
    if (my !== gen) return;
    if (e.status === 403) locked.value = true;
    else error.value = e.message;
    items.value = [];
  } finally {
    if (my === gen) loading.value = false;
  }
}

async function unlock() {
  if (await user.requireAdult()) load();
}

const meta = (x) => [x.year, x.type, x.episodes_total && `${x.episodes_total} эп.`].filter(Boolean).join(' · ');

watch(() => route.query, () => route.name === 'top' && load());
watch(() => user.settings.adult, () => route.name === 'top' && load());
onMounted(async () => {
  load();
  refs.value = await api.get('/api/references', { ttl: 3600 });
});
</script>

<template>
  <div class="page top-page">
    <h1 class="page-title mb-1">Топ аниме</h1>
    <div class="muted mb-6">Рейтинг Shikimori с поправкой на число голосов и популярность на AniLibria</div>

    <!-- разделы -->
    <div ref="tabsAnchor" />
    <div class="top-tabs" role="tablist">
      <button
        v-for="t in TABS"
        :key="t.value"
        class="top-tab"
        :class="{ on: tab === t.value }"
        role="tab"
        :aria-selected="tab === t.value"
        @click="setTab(t.value)"
      >
        <v-icon size="18">{{ t.icon }}</v-icon>
        {{ t.title }}
        <span v-if="t.adult" class="top-tab-18">18+</span>
      </button>
    </div>

    <!-- уточняющие фильтры раздела -->
    <div class="top-filters">
      <span v-if="tab !== 'year' && tab !== 'genre'" class="muted d-inline-flex align-center ga-2">
        <v-icon size="18">{{ tabInfo.icon }}</v-icon>{{ tabInfo.desc }}
      </span>
      <div v-if="tab === 'year'" class="year-strip">
        <button v-for="y in years.slice(0, 16)" :key="y" class="year-pill" :class="{ on: y === year }" @click="setQuery({ year: y })">{{ y }}</button>
      </div>
      <GenreSelect
        v-if="tab === 'genre'"
        :model-value="genre || genresNoEcchi[0]?.id"
        :genres="refs?.genres || []"
        :multiple="false"
        hide-ecchi
        placeholder="Жанр"
        style="max-width: 320px; min-width: 240px"
        @update:model-value="(g) => setQuery({ genre: g })"
      />
      <v-spacer />
      <v-select
        v-if="tab !== 'movies' && !locked"
        :model-value="types"
        :items="TYPE_GROUPS"
        prepend-inner-icon="mdi-television-classic"
        style="max-width: 230px; min-width: 200px"
        @update:model-value="(v) => setQuery({ types: v || undefined })"
      />
    </div>

    <v-empty-state v-if="locked" icon="mdi-lock-outline" headline="Только для совершеннолетних" text="Раздел содержит откровенные сцены. Подтвердите, что вам есть 18 лет.">
      <template #actions><v-btn color="primary" prepend-icon="mdi-check" @click="unlock">Подтвердить возраст</v-btn></template>
    </v-empty-state>

    <ErrorState v-else-if="error" :message="error" @retry="load" />

    <template v-else-if="loading && !items.length">
      <div class="podium"><div v-for="i in 3" :key="i" class="sk" style="height: 230px" /></div>
      <div class="d-flex flex-column ga-2 mt-6"><div v-for="i in 6" :key="i" class="sk" style="height: 112px" /></div>
    </template>

    <v-empty-state v-else-if="!items.length" icon="mdi-trophy-broken" headline="Здесь пока пусто" text="Попробуйте другой тип или год" />

    <div v-else :class="{ refreshing: loading }">
      <!-- пьедестал -->
      <div v-if="podium.length" class="podium">
        <router-link v-for="(x, i) in podium" :key="x.id" :to="`/anime/${x.alias}`" class="podium-card" :class="`place-${i + 1}`">
          <div class="pc-bg" :style="{ backgroundImage: `url('${x.poster_small}')` }" />
          <div class="pc-place">{{ i + 1 }}</div>
          <PosterImg class="pc-poster" :src="x.poster_small" :thumb="x.poster_thumb" :ratio="0.7" eager />
          <div class="pc-info">
            <div class="pc-title clamp-2">{{ x.title }}</div>
            <div class="pc-meta">{{ meta(x) }}</div>
            <div class="pc-genres">{{ x.genres.slice(0, 3).map((g) => g.name).join(', ') }}</div>
            <div class="pc-score">
              <v-icon :color="scoreColor(+score(x))" size="22">mdi-star</v-icon>
              <b>{{ score(x) || '—' }}</b>
              <span v-if="x.shiki_votes" class="muted">{{ x.shiki_votes.toLocaleString('ru') }} голосов</span>
            </div>
          </div>
        </router-link>
      </div>

      <!-- остальной список -->
      <div class="d-flex flex-column ga-2 mt-6">
        <div v-for="(x, i) in rest" :key="x.id" class="trow">
          <div class="n">{{ i + podium.length + 1 }}</div>
          <router-link :to="`/anime/${x.alias}`" class="trow-poster" draggable="false">
            <PosterImg :src="x.poster_small" :thumb="x.poster_thumb" :ratio="0.7" />
          </router-link>
          <div style="min-width: 0">
            <router-link :to="`/anime/${x.alias}`" class="trow-title ellipsis">{{ x.title }}</router-link>
            <div class="trow-meta">
              {{ meta(x) }}<template v-if="x.age"> · {{ x.age }}</template>
              <span v-if="x.is_ongoing" class="d-inline-flex align-center ga-1 ml-3 text-success font-weight-bold"><span class="live-dot" />выходит</span>
            </div>
            <div class="d-none d-sm-flex flex-wrap ga-2 mt-2">
              <v-chip v-for="g in x.genres.slice(0, 4)" :key="g.id" size="small" variant="tonal" :to="{ path: '/catalog', query: { genres: g.id } }">{{ g.name }}</v-chip>
            </div>
          </div>
          <div class="trow-score">
            <div class="d-flex align-center justify-end ga-1">
              <v-icon :color="scoreColor(+score(x))" size="20">mdi-star</v-icon>
              <span class="text-h6 font-weight-black">{{ score(x) || '—' }}</span>
            </div>
            <div v-if="x.shiki_votes" class="text-caption muted">{{ x.shiki_votes.toLocaleString('ru') }} голосов</div>
          </div>
          <div class="trow-actions">
            <v-btn
              :icon="user.isFav(x.id) ? 'mdi-heart' : 'mdi-heart-outline'"
              :color="user.isFav(x.id) ? 'primary' : undefined"
              variant="text"
              :aria-label="user.isFav(x.id) ? 'Убрать из избранного' : 'В избранное'"
              @click="user.toggleFav(x.id)"
            />
            <v-btn :to="`/anime/${x.alias}`" color="primary" variant="tonal" prepend-icon="mdi-play" class="d-none d-md-inline-flex">Смотреть</v-btn>
          </div>
        </div>
      </div>

      <div v-if="items.length > shown" class="d-flex justify-center mt-6">
        <v-btn variant="tonal" size="large" prepend-icon="mdi-chevron-down" @click="shown += 30">
          Показать ещё · {{ Math.min(30, items.length - shown) }}
        </v-btn>
      </div>
    </div>

    <ScrollTop />
  </div>
</template>
