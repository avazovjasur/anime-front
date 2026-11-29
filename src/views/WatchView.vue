<script setup>
import { ref, reactive, computed, watch, onMounted, onBeforeUnmount, nextTick } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import { api } from '@/api';
import { useUserStore } from '@/stores/user';
import { score, scoreColor } from '@/utils';
import VideoPlayer from '@/components/VideoPlayer.vue';
import EpisodeBrowser from '@/components/EpisodeBrowser.vue';
import ErrorState from '@/components/ErrorState.vue';

const route = useRoute();
const router = useRouter();
const user = useUserStore();

const rel = ref(null);
const error = ref('');
const idx = ref(0);
const quality = ref(720);
const startAt = ref(0);
const userEps = reactive({});
const player = ref(null);
const side = ref(null);
const descOpen = ref(false);

const eps = computed(() => rel.value?.episodes || []);
const ep = computed(() => eps.value[idx.value]);
const qualities = computed(() => [480, 720, 1080].filter((q) => ep.value?.hls[q]));
const src = computed(() => ep.value?.hls[quality.value] || null);
const next = computed(() => eps.value[idx.value + 1]);
const prev = computed(() => eps.value[idx.value - 1]);
const theater = computed(() => !!user.settings.theater);
const watchedCount = computed(() => Object.values(userEps).filter((e) => e.d && e.t / e.d > 0.8).length);

// ---------- прогресс ----------
let lastSave = 0;
let pending = null;
const payload = (e, t, d) => ({ releaseId: rel.value.id, episodeId: e.id, ordinal: e.ordinal, t, d });

function onProgress({ t, d, force }) {
  if (!d || !isFinite(d) || !ep.value) return;
  pending = payload(ep.value, t, d);
  if (!force && Date.now() - lastSave < 5000) return;
  flush();
}
function flush() {
  if (!pending) return;
  const p = pending;
  pending = null;
  lastSave = Date.now();
  userEps[p.episodeId] = { t: p.t, d: p.d };
  api.post('/api/me/progress', p).catch(() => {});
  api.invalidate('/api/home');
  api.invalidate('/api/me');
  api.invalidate('/api/release/');
}
function beacon() {
  if (pending) api.beacon('/api/me/progress', pending);
}
const onVisibility = () => document.visibilityState === 'hidden' && (beacon(), flush());

// точка продолжения: если серия не досмотрена — с сохранённого места
function resumePoint(e) {
  const u = userEps[e.id];
  if (!u?.t || !u?.d || u.t / u.d > 0.92 || u.d - u.t < 60 || u.t < 30) return 0;
  return Math.max(0, u.t - 3);
}

function select(ordinal) {
  flush();
  const i = eps.value.findIndex((e) => String(e.ordinal) === String(ordinal));
  idx.value = i < 0 ? 0 : i;
  // без .at(-1): его нет в iOS 15.0–15.3
  if (!qualities.value.includes(quality.value)) quality.value = qualities.value.includes(720) ? 720 : qualities.value[qualities.value.length - 1];
  startAt.value = resumePoint(ep.value);
  document.title = `${ep.value.ordinal} серия · ${rel.value.title}`;
  nextTick(() => {
    const box = side.value;
    const cur = box?.querySelector('[data-current]');
    if (box && cur) box.scrollTop = cur.offsetTop - box.clientHeight / 2 + cur.clientHeight / 2; // только внутри панели, страница не прыгает
  });
}

async function init() {
  rel.value = null;
  error.value = '';
  try {
    await user.load().catch(() => {});
    quality.value = user.settings.quality || 720;
    const r = await api.get(`/api/release/${route.params.alias}`);
    Object.keys(userEps).forEach((k) => delete userEps[k]);
    Object.assign(userEps, r.user.episodes);
    rel.value = r;
    if (r.episodes.length) select(route.params.ordinal);
  } catch (e) {
    error.value = e.message;
  }
}

const go = (e) => e && router.replace(`/watch/${rel.value.alias}/${e.ordinal}`);

function setQuality(q) {
  if (q === quality.value) return;
  startAt.value = player.value?.currentTime() || 0;
  quality.value = q;
  user.setSetting({ quality: q });
}

watch(() => route.params.ordinal, (o) => {
  if (rel.value && o && ep.value && String(ep.value.ordinal) !== String(o)) select(o);
});
watch(() => route.params.alias, (a, old) => a && old && a !== old && init());

// список серий справа — ровно по высоте плеера (в обычном режиме на широком экране)
const playerCol = ref(null);
const sideH = ref(0);
const wide = window.matchMedia('(min-width: 1101px)');
// высоту меняем в следующем кадре: изменение раскладки прямо в обработчике даёт «ResizeObserver loop» (Safari показывает это ошибкой)
let roFrame = 0;
const ro = new ResizeObserver(() => {
  cancelAnimationFrame(roFrame);
  roFrame = requestAnimationFrame(() => {
    const el = playerCol.value?.querySelector('.vp');
    const h = wide.matches && !theater.value && el ? Math.round(el.getBoundingClientRect().height) : 0;
    if (h !== sideH.value) sideH.value = h;
  });
});
watch(playerCol, (el, old) => { old && ro.unobserve(old); el && ro.observe(el); });
watch(theater, () => nextTick(() => playerCol.value && ro.observe(playerCol.value)));

onMounted(() => {
  init();
  document.addEventListener('visibilitychange', onVisibility);
  window.addEventListener('pagehide', beacon);
});
onBeforeUnmount(() => {
  ro.disconnect();
  cancelAnimationFrame(roFrame);
  flush();
  document.removeEventListener('visibilitychange', onVisibility);
  window.removeEventListener('pagehide', beacon);
});
</script>

<template>
  <ErrorState v-if="error" :message="error" @retry="init" />

  <div v-else-if="!rel" class="watch">
    <div class="watch-main"><div class="sk" style="aspect-ratio: 16 / 9" /><div class="sk mt-4" style="height: 28px; width: 50%" /></div>
    <div class="sk" style="height: 420px" />
  </div>

  <v-empty-state v-else-if="!eps.length" icon="mdi-movie-open-off-outline" headline="Серии ещё не загружены" text="Загляните позже — обычно серии появляются в день выхода.">
    <template #actions><v-btn :to="`/anime/${rel.alias}`" prepend-icon="mdi-arrow-left">К аниме</v-btn></template>
  </v-empty-state>

  <div v-else class="watch" :class="{ 'watch--theater': theater }">
    <div ref="playerCol" class="watch-main">
      <VideoPlayer
        ref="player"
        :src="src"
        :start-at="startAt"
        :opening="ep.opening"
        :ending="ep.ending"
        :title="rel.title"
        :subtitle="`${ep.ordinal} серия${ep.name ? ' — ' + ep.name : ''}`"
        :poster="ep.preview || rel.poster"
        :has-next="!!next"
        :has-prev="!!prev"
        :next="next ? { ordinal: next.ordinal, name: next.name, preview: next.preview } : null"
        :qualities="qualities"
        :quality="quality"
        :settings="user.settings"
        @progress="onProgress"
        @next="go(next)"
        @prev="go(prev)"
        @quality="setQuality"
        @settings="(p) => user.setSetting(p)"
      />

      <!-- под плеером: серия и действия -->
      <div class="watch-head">
        <div style="min-width: 0" class="flex-grow-1">
          <div class="watch-ep">{{ ep.ordinal }} серия<span v-if="ep.name" class="muted font-weight-medium"> · {{ ep.name }}</span></div>
          <router-link :to="`/anime/${rel.alias}`" class="watch-anime">{{ rel.title }} <v-icon size="16">mdi-chevron-right</v-icon></router-link>
        </div>
        <div class="d-flex ga-2 flex-wrap">
          <v-btn variant="tonal" :disabled="!prev" prepend-icon="mdi-skip-previous" @click="go(prev)">Пред.</v-btn>
          <v-btn :variant="next ? 'flat' : 'tonal'" :color="next ? 'primary' : undefined" :disabled="!next" append-icon="mdi-skip-next" @click="go(next)">Следующая</v-btn>
          <v-btn
            variant="tonal"
            class="square-btn"
            height="40"
            style="width: 40px; min-width: 40px !important"
            :color="user.isFav(rel.id) ? 'primary' : undefined"
            :aria-label="user.isFav(rel.id) ? 'Убрать из избранного' : 'В избранное'"
            @click="user.toggleFav(rel.id)"
          >
            <v-icon>{{ user.isFav(rel.id) ? 'mdi-heart' : 'mdi-heart-outline' }}</v-icon>
          </v-btn>
        </div>
      </div>

      <!-- карточка тайтла -->
      <div class="watch-info">
        <router-link :to="`/anime/${rel.alias}`" class="watch-info-poster"><img :src="rel.poster_small || rel.poster" alt="" draggable="false" /></router-link>
        <div style="min-width: 0">
          <div class="d-flex flex-wrap align-center ga-3 mb-2">
            <span v-if="score(rel)" class="d-inline-flex align-center ga-1 font-weight-bold"><v-icon :color="scoreColor(+score(rel))" size="18">mdi-star</v-icon>{{ score(rel) }}</span>
            <span class="muted">{{ [rel.year, rel.type, rel.episodes_total && `${rel.episodes_total} эп.`, rel.age].filter(Boolean).join(' · ') }}</span>
            <v-chip v-if="watchedCount" size="small" color="success" variant="tonal" prepend-icon="mdi-check-all">просмотрено {{ watchedCount }} из {{ eps.length }}</v-chip>
          </div>
          <div class="d-flex flex-wrap ga-2 mb-3">
            <v-chip v-for="g in rel.genres" :key="g.id" size="small" variant="outlined" :to="{ path: '/catalog', query: { genres: g.id } }">{{ g.name }}</v-chip>
          </div>
          <p class="watch-desc" :class="{ 'clamp-3': !descOpen }">{{ rel.description }}</p>
          <button v-if="rel.description?.length > 200" class="ah-more" @click="descOpen = !descOpen">
            {{ descOpen ? 'Свернуть' : 'Показать полностью' }} <v-icon size="16">{{ descOpen ? 'mdi-chevron-up' : 'mdi-chevron-down' }}</v-icon>
          </button>
        </div>
      </div>
    </div>

    <!-- серии -->
    <aside class="watch-side" :style="sideH ? { height: sideH + 'px' } : null">
      <div class="watch-side-head">
        <v-icon color="primary">mdi-playlist-play</v-icon>
        <span class="font-weight-bold">Серии</span>
        <v-spacer />
        <span class="text-caption muted">{{ idx + 1 }} из {{ eps.length }}</span>
      </div>
      <div ref="side" class="watch-side-body">
        <EpisodeBrowser :alias="rel.alias" :episodes="eps" :progress="userEps" :current-id="ep.id" compact />
      </div>
    </aside>
  </div>
</template>
