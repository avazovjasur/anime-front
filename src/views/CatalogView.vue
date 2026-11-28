<script setup>
import { ref, reactive, computed, watch, onMounted, onBeforeUnmount } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import { useDisplay } from 'vuetify';
import { api } from '@/api';
import { plural } from '@/utils';
import AnimeCard from '@/components/AnimeCard.vue';
import ErrorState from '@/components/ErrorState.vue';
import CatalogFilters from '@/components/CatalogFilters.vue';
import ScrollTop from '@/components/ScrollTop.vue';

defineOptions({ name: 'CatalogView' });

const route = useRoute();
const router = useRouter();
const { smAndDown } = useDisplay();

const refs = ref(null);
const items = ref([]);
const total = ref(0);
const page = ref(1);
const pages = ref(1);
const loading = ref(false);
const error = ref('');
const sheet = ref(false);

const DEFAULTS = { search: '', genres: [], types: [], from: null, to: null, seasons: [], status: 'all', sort: 'RATING_DESC' };
const f = reactive({ ...DEFAULTS, genres: [], types: [], seasons: [] });

const csv = (v) => String(v || '').split(',').filter(Boolean);
function readQuery() {
  const q = route.query;
  Object.assign(f, {
    search: q.search || '',
    genres: csv(q.genres).map(Number),
    types: csv(q.types),
    seasons: csv(q.seasons),
    from: q.from ? Number(q.from) : null,
    to: q.to ? Number(q.to) : null,
    status: q.status || (q.ongoing === '1' ? 'ongoing' : 'all'),
    sort: q.sort || 'RATING_DESC',
  });
}

function toQuery() {
  const q = {};
  if (f.search.trim()) q.search = f.search.trim();
  if (f.genres.length) q.genres = f.genres.join(',');
  if (f.types.length) q.types = f.types.join(',');
  if (f.seasons.length) q.seasons = f.seasons.join(',');
  if (f.from) q.from = f.from;
  if (f.to) q.to = f.to;
  if (f.status !== 'all') q.status = f.status;
  if (f.sort !== 'RATING_DESC') q.sort = f.sort;
  return q;
}
const writeQuery = () => router.replace({ path: '/catalog', query: toQuery() });

// ---------- загрузка ----------
let gen = 0;
let io;
const sentinel = ref(null);

async function load(reset = true) {
  if (reset) page.value = 1;
  else if (loading.value) return;
  const my = ++gen;
  loading.value = true;
  error.value = '';
  const q = new URLSearchParams({ page: page.value, ...toQuery() });
  if (!q.has('sort')) q.set('sort', f.sort);
  try {
    const d = await api.get('/api/catalog?' + q, { ttl: 300 });
    if (my !== gen) return;
    items.value = reset ? d.items : [...items.value, ...d.items];
    total.value = d.total;
    pages.value = d.pages;
  } catch (e) {
    if (my === gen) error.value = e.message;
  } finally {
    if (my === gen) {
      loading.value = false;
      const el = sentinel.value;
      if (el && io) { io.unobserve(el); io.observe(el); } // короткая страница — перепроверить датчик
    }
  }
}
function loadMore() {
  if (loading.value || error.value || page.value >= pages.value || !items.value.length) return;
  page.value++;
  load(false);
}
const refreshing = computed(() => loading.value && page.value === 1 && items.value.length > 0);

// ---------- фильтры ----------
let st;
watch(() => f.search, () => { clearTimeout(st); st = setTimeout(writeQuery, 400); });
watch(() => route.query, () => {
  if (route.name !== 'catalog') return;
  readQuery();
  load(true);
});

function reset() {
  Object.assign(f, { ...DEFAULTS, genres: [], types: [], seasons: [], sort: f.sort });
  writeQuery();
}

const genreName = (id) => refs.value?.genres.find((g) => g.id === id)?.name || id;
const typeName = (v) => refs.value?.types.find((t) => t.value === v)?.description || v;
const seasonName = (v) => refs.value?.seasons?.find((s) => s.value === v)?.description || v;

// активные фильтры чипами — видно, что выбрано, и каждый снимается в один клик
const active = computed(() => {
  const a = [];
  if (f.search.trim()) a.push({ key: 's', icon: 'mdi-magnify', label: `«${f.search.trim()}»`, off: () => (f.search = '') });
  for (const g of f.genres) a.push({ key: 'g' + g, icon: 'mdi-shape-outline', label: genreName(g), off: () => (f.genres = f.genres.filter((x) => x !== g)) });
  for (const t of f.types) a.push({ key: 't' + t, icon: 'mdi-television-classic', label: typeName(t), off: () => (f.types = f.types.filter((x) => x !== t)) });
  if (f.from || f.to) a.push({ key: 'y', icon: 'mdi-calendar-range', label: f.from && f.to ? `${f.from}–${f.to}` : f.from ? `с ${f.from}` : `до ${f.to}`, off: () => { f.from = null; f.to = null; } });
  for (const s of f.seasons) a.push({ key: 'se' + s, icon: 'mdi-weather-partly-snowy', label: seasonName(s), off: () => (f.seasons = f.seasons.filter((x) => x !== s)) });
  if (f.status !== 'all') a.push({ key: 'st', icon: 'mdi-broadcast', label: f.status === 'ongoing' ? 'Выходит' : 'Завершён', off: () => (f.status = 'all') });
  return a;
});
const filterCount = computed(() => active.value.filter((x) => x.key !== 's').length);
function removeChip(c) {
  c.off();
  writeQuery();
}

const SORTS = [
  { title: 'По рейтингу', value: 'RATING_DESC', icon: 'mdi-star' },
  { title: 'Недавно обновлённые', value: 'FRESH_AT_DESC', icon: 'mdi-update' },
  { title: 'Сначала новые', value: 'YEAR_DESC', icon: 'mdi-sort-calendar-descending' },
  { title: 'Сначала старые', value: 'YEAR_ASC', icon: 'mdi-sort-calendar-ascending' },
  { title: 'Низкий рейтинг', value: 'RATING_ASC', icon: 'mdi-star-outline' },
  { title: 'Давно обновлённые', value: 'FRESH_AT_ASC', icon: 'mdi-history' },
];

onMounted(async () => {
  readQuery();
  load(true);
  io = new IntersectionObserver((e) => e[0].isIntersecting && loadMore(), { rootMargin: '900px' });
  watch(sentinel, (el, old) => { old && io.unobserve(old); el && io.observe(el); }, { immediate: true });
  refs.value = await api.get('/api/references', { ttl: 3600 });
});
onBeforeUnmount(() => io?.disconnect());
</script>

<template>
  <div class="page catalog">
    <div class="cat-head">
      <div>
        <h1 class="page-title mb-1">Каталог</h1>
        <div class="muted">Аниме с русской озвучкой AniLibria</div>
      </div>
    </div>

    <!-- десктоп: панель фильтров -->
    <v-card v-if="!smAndDown" class="filter-card" color="surface" variant="flat">
      <v-text-field
        v-model="f.search"
        placeholder="Название аниме"
        prepend-inner-icon="mdi-magnify"
        clearable
        hide-details
        class="filter-search"
        @click:clear="f.search = ''"
      />
      <CatalogFilters :f="f" :refs="refs" layout="bar" @change="writeQuery" />
    </v-card>

    <!-- мобильный: поиск + кнопка фильтров в шторке -->
    <div v-else class="d-flex ga-2">
      <v-text-field v-model="f.search" placeholder="Название аниме" prepend-inner-icon="mdi-magnify" clearable hide-details @click:clear="f.search = ''" />
      <v-btn height="48" variant="tonal" :color="filterCount ? 'primary' : undefined" class="px-4" @click="sheet = true">
        <v-icon start>mdi-tune-variant</v-icon>Фильтры
        <v-badge v-if="filterCount" :content="filterCount" color="primary" inline />
      </v-btn>
    </div>

    <!-- активные фильтры -->
    <div v-if="active.length" class="active-row">
      <v-chip v-for="c in active" :key="c.key" closable :prepend-icon="c.icon" color="primary" variant="tonal" @click:close="removeChip(c)">{{ c.label }}</v-chip>
      <v-btn variant="text" size="small" prepend-icon="mdi-filter-remove-outline" class="muted" @click="reset">Сбросить всё</v-btn>
    </div>

    <!-- шапка результатов -->
    <div class="results-head">
      <div class="results-count">
        <template v-if="total || !loading">
          <b>{{ total.toLocaleString('ru') }}</b> {{ plural(total, 'тайтл', 'тайтла', 'тайтлов') }}
        </template>
        <span v-else class="sk d-inline-block" style="width: 110px; height: 18px; vertical-align: middle" />
      </div>
      <v-spacer />
      <v-menu location="bottom end">
        <template #activator="{ props }">
          <v-btn v-bind="props" variant="text" append-icon="mdi-chevron-down" class="sort-btn">
            <v-icon start size="18">mdi-sort</v-icon>{{ SORTS.find((s) => s.value === f.sort)?.title }}
          </v-btn>
        </template>
        <v-list density="comfortable" min-width="240" bg-color="surface-bright" class="py-1">
          <v-list-item
            v-for="s in SORTS"
            :key="s.value"
            :active="s.value === f.sort"
            :prepend-icon="s.icon"
            :title="s.title"
            color="primary"
            rounded="lg"
            class="mx-1"
            @click="f.sort = s.value; writeQuery()"
          />
        </v-list>
      </v-menu>
    </div>
    <v-progress-linear :active="refreshing" indeterminate color="primary" height="3" rounded class="mb-3" />

    <ErrorState v-if="error && !items.length" :message="error" @retry="load(true)" />

    <div v-else-if="loading && !items.length" class="grid">
      <div v-for="i in 18" :key="i"><div class="sk sk-poster" /><div class="sk sk-line" /><div class="sk sk-line short" /></div>
    </div>

    <v-empty-state v-else-if="!items.length" icon="mdi-magnify-close" headline="Ничего не найдено" text="Попробуйте убрать часть фильтров или изменить запрос">
      <template #actions>
        <v-btn v-if="active.length" color="primary" prepend-icon="mdi-undo" @click="removeChip(active[active.length - 1])">Убрать «{{ active[active.length - 1].label }}»</v-btn>
        <v-btn variant="tonal" @click="reset">Сбросить всё</v-btn>
      </template>
    </v-empty-state>

    <template v-else>
      <div class="grid" :class="{ refreshing }">
        <AnimeCard v-for="it in items" :key="it.id" :item="it" />
      </div>
      <div ref="sentinel" class="d-flex justify-center align-center" style="height: 96px">
        <v-progress-circular v-if="loading && page > 1" indeterminate color="primary" />
        <span v-else-if="page >= pages && items.length > 30" class="muted">Это всё — {{ total }} {{ plural(total, 'тайтл', 'тайтла', 'тайтлов') }}</span>
      </div>
    </template>

    <!-- мобильная шторка фильтров: изменения применяются сразу, кнопка показывает итог -->
    <v-bottom-sheet v-model="sheet" scrollable>
      <v-card color="surface" class="filter-sheet">
        <div class="d-flex align-center px-5 pt-4 pb-2">
          <span class="text-h6 font-weight-bold">Фильтры</span>
          <v-spacer />
          <v-btn icon="mdi-close" variant="text" aria-label="Закрыть" @click="sheet = false" />
        </div>
        <v-card-text class="px-5">
          <CatalogFilters :f="f" :refs="refs" layout="sheet" @change="writeQuery" />
        </v-card-text>
        <div class="d-flex ga-3 pa-4" style="border-top: 1px solid var(--line)">
          <v-btn variant="tonal" size="large" :disabled="!filterCount" @click="reset">Сбросить</v-btn>
          <v-btn color="primary" size="large" class="flex-grow-1" :loading="loading" @click="sheet = false">
            Показать {{ total.toLocaleString('ru') }} {{ plural(total, 'тайтл', 'тайтла', 'тайтлов') }}
          </v-btn>
        </div>
      </v-card>
    </v-bottom-sheet>

    <ScrollTop />
  </div>
</template>
