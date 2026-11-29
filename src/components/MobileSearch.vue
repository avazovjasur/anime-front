<script setup>
import PosterImg from './PosterImg.vue';
import { ref, watch, nextTick } from 'vue';
import { useRouter } from 'vue-router';
import { api } from '@/api';
import { score } from '@/utils';

// Поиск на телефоне: на весь экран — поле сверху, ниже недавние запросы и популярное, затем результаты
const open = defineModel({ type: Boolean, default: false });
const router = useRouter();
const q = ref('');
const items = ref([]);
const loading = ref(false);
const popular = ref([]);
const field = ref(null);

const RECENT_KEY = 'yf_recent_search';
const readRecent = () => { try { return JSON.parse(localStorage.getItem(RECENT_KEY) || '[]'); } catch { return []; } };
const recent = ref(readRecent());
function remember(s) {
  const v = s.trim();
  if (!v) return;
  recent.value = [v, ...recent.value.filter((x) => x.toLowerCase() !== v.toLowerCase())].slice(0, 8);
  try { localStorage.setItem(RECENT_KEY, JSON.stringify(recent.value)); } catch {}
}
function forget(s) {
  recent.value = recent.value.filter((x) => x !== s);
  try { localStorage.setItem(RECENT_KEY, JSON.stringify(recent.value)); } catch {}
}

let timer;
watch(q, (val) => {
  clearTimeout(timer);
  const s = (val || '').trim();
  if (s.length < 2) { items.value = []; loading.value = false; return; }
  loading.value = true;
  timer = setTimeout(async () => {
    try {
      const r = await api.get('/api/search?q=' + encodeURIComponent(s), { ttl: 300 });
      if ((q.value || '').trim() === s) items.value = r.items;
    } finally {
      if ((q.value || '').trim() === s) loading.value = false;
    }
  }, 220);
});

watch(open, async (v) => {
  if (!v) return;
  recent.value = readRecent();
  if (!popular.value.length) api.get('/api/top?limit=8', { ttl: 600 }).then((r) => (popular.value = r.items || [])).catch(() => {});
  await nextTick();
  setTimeout(() => field.value?.focus(), 250); // после анимации открытия — иначе iOS не показывает клавиатуру
});

function go(item) {
  remember(q.value || item.title);
  open.value = false;
  q.value = '';
  router.push('/anime/' + item.alias);
}
function submit() {
  const s = q.value.trim();
  if (!s) return;
  remember(s);
  open.value = false;
  q.value = '';
  router.push({ path: '/catalog', query: { search: s } });
}
</script>

<template>
  <v-dialog v-model="open" fullscreen transition="dialog-bottom-transition" :scrim="false" class="msearch-dialog">
    <div class="msearch">
      <div class="msearch-bar">
        <v-btn icon="mdi-arrow-left" variant="text" aria-label="Закрыть поиск" @click="open = false" />
        <v-text-field
          ref="field"
          v-model="q"
          placeholder="Поиск аниме"
          prepend-inner-icon="mdi-magnify"
          variant="solo"
          flat
          rounded="pill"
          density="comfortable"
          hide-details
          clearable
          autocomplete="off"
          enterkeyhint="search"
          :loading="loading"
          class="msearch-field"
          @keydown.enter="submit"
        />
      </div>

      <div class="msearch-body">
        <!-- результаты -->
        <template v-if="q.trim().length >= 2">
          <div v-if="items.length" class="msearch-list">
            <button v-for="it in items" :key="it.id" class="msearch-row" @click="go(it)">
              <PosterImg class="msearch-img" :src="it.poster_small || it.poster" :thumb="it.poster_thumb" :ratio="0.7" />
              <span class="msearch-text">
                <b class="clamp-2">{{ it.title }}</b>
                <small>
                  {{ [it.year, it.type].filter(Boolean).join(' · ') }}
                  <template v-if="score(it)"> · <v-icon size="12" color="warning">mdi-star</v-icon> {{ score(it) }}</template>
                </small>
              </span>
              <v-icon size="20" class="msearch-go">mdi-chevron-right</v-icon>
            </button>
            <button class="msearch-all" @click="submit"><v-icon size="18">mdi-view-grid-outline</v-icon>Все результаты в каталоге</button>
          </div>
          <div v-else-if="!loading" class="msearch-empty">
            <v-icon size="40">mdi-magnify-close</v-icon>
            <div>Ничего не нашлось по «{{ q.trim() }}»</div>
          </div>
        </template>

        <!-- пока ничего не ввели -->
        <template v-else>
          <template v-if="recent.length">
            <div class="msearch-title">Недавние запросы</div>
            <div class="msearch-chips">
              <span v-for="s in recent" :key="s" class="msearch-chip">
                <button class="msearch-chip-q" @click="q = s">{{ s }}</button>
                <button class="msearch-chip-x" :aria-label="`Удалить «${s}»`" @click="forget(s)"><v-icon size="16">mdi-close</v-icon></button>
              </span>
            </div>
          </template>
          <template v-if="popular.length">
            <div class="msearch-title">Популярное</div>
            <div class="msearch-list">
              <button v-for="(it, i) in popular" :key="it.id" class="msearch-row" @click="go(it)">
                <span class="msearch-rank">{{ i + 1 }}</span>
                <PosterImg class="msearch-img" :src="it.poster_small || it.poster" :thumb="it.poster_thumb" :ratio="0.7" />
                <span class="msearch-text">
                  <b class="clamp-2">{{ it.title }}</b>
                  <small>{{ [it.year, it.type].filter(Boolean).join(' · ') }}</small>
                </span>
              </button>
            </div>
          </template>
        </template>
      </div>
    </div>
  </v-dialog>
</template>
