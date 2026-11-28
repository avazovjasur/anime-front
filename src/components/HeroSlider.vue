<script setup>
import { ref, computed, watch } from 'vue';
import { useUserStore } from '@/stores/user';
import { fmtTime, score, scoreColor } from '@/utils';

// Слайдер без автопрокрутки: листается только стрелками, миниатюрами, клавиатурой или свайпом
const props = defineProps({
  items: { type: Array, required: true },
  mode: { type: String, default: 'continue' }, // continue | featured
});
const user = useUserStore();
const cur = ref(0);

watch(() => props.items.length, (n) => { if (cur.value >= n) cur.value = 0; });

const it = computed(() => props.items[cur.value]);
const total = computed(() => props.items.length);
const go = (i) => (cur.value = (i + total.value) % total.value);

function info(x) {
  const p = x.progress;
  if (!p) return { to: `/anime/${x.alias}`, btn: 'Смотреть', pct: 0 };
  const hasNext = !!p.nextOrdinal && (!x.episodes_total || p.nextOrdinal <= x.episodes_total || x.is_ongoing);
  const ord = hasNext ? p.nextOrdinal : p.ordinal;
  const started = !hasNext && p.t >= 30; // меньше 30 с — считаем, что серия ещё не начата
  return {
    to: `/watch/${x.alias}/${ord}`,
    btn: started ? `Продолжить ${ord} серию` : `Смотреть ${ord} серию`,
    ord,
    hasNext,
    pct: hasNext || !p.d ? 0 : Math.min(100, (p.t / p.d) * 100),
    left: hasNext ? '' : `осталось ${fmtTime(p.d - p.t)}`,
    at: started ? `с ${fmtTime(p.t)}` : '',
  };
}
const cur_ = computed(() => info(it.value));

function onKey(e) {
  if (e.key === 'ArrowRight') { e.preventDefault(); go(cur.value + 1); }
  else if (e.key === 'ArrowLeft') { e.preventDefault(); go(cur.value - 1); }
}

// свайп на тач-экранах
let sx = null;
const onDown = (e) => { if (e.pointerType !== 'mouse') sx = e.clientX; };
const onUp = (e) => {
  if (sx == null) return;
  const dx = e.clientX - sx;
  sx = null;
  if (Math.abs(dx) > 50) go(cur.value + (dx < 0 ? 1 : -1));
};
</script>

<template>
  <section class="hs" tabindex="0" aria-roledescription="carousel" @keydown="onKey" @pointerdown="onDown" @pointerup="onUp">
    <!-- фоны всех слайдов лежат стопкой и плавно сменяются прозрачностью — без сдвигов -->
    <div v-for="(x, i) in items" :key="x.id" class="hs-bg" :class="{ on: i === cur }" :style="{ backgroundImage: `url('${x.poster}')` }" />
    <div class="hs-shade" />

    <div class="hs-inner">
      <div class="hs-main">
        <Transition name="hs-fade" mode="out-in">
          <div :key="it.id" class="hs-content">
            <div class="d-flex align-center ga-3 mb-4">
              <v-chip color="primary" variant="flat" size="small" class="font-weight-bold" :prepend-icon="mode === 'continue' ? 'mdi-history' : 'mdi-auto-fix'">
                {{ mode === 'continue' ? 'Продолжить просмотр' : 'Рекомендуем' }}
              </v-chip>
              <span v-if="total > 1" class="muted text-body-2 font-weight-medium">{{ cur + 1 }} / {{ total }}</span>
            </div>

            <h1 class="hs-title clamp-2">{{ it.title }}</h1>

            <div class="hs-meta">
              <span v-if="score(it)" class="d-inline-flex align-center ga-1 font-weight-bold" style="color: rgb(var(--v-theme-on-surface))">
                <v-icon :color="scoreColor(+score(it))" size="18">mdi-star</v-icon>{{ score(it) }}
              </span>
              <span v-if="it.year">{{ it.year }}</span>
              <span v-if="it.type">{{ it.type }}</span>
              <span v-if="it.episodes_total">{{ it.episodes_total }} эп.</span>
              <span v-if="it.genres?.length">{{ it.genres.slice(0, 3).map((g) => g.name).join(', ') }}</span>
            </div>

            <!-- прогресс по сериалу / серии -->
            <div v-if="it.progress" class="hs-progress">
              <div class="d-flex justify-space-between mb-2" style="font-size: 0.95rem">
                <span class="font-weight-bold">
                  <v-icon size="18" color="primary" class="mr-1">{{ cur_.hasNext ? 'mdi-skip-next-circle' : 'mdi-play-circle' }}</v-icon>
                  {{ cur_.ord }} серия{{ it.episodes_total ? ` из ${it.episodes_total}` : '' }}
                </span>
                <span class="muted">{{ cur_.hasNext ? 'предыдущая досмотрена' : cur_.left }}</span>
              </div>
              <v-progress-linear :model-value="cur_.pct" color="primary" bg-color="white" bg-opacity="0.15" height="6" rounded />
            </div>
            <p v-else class="hs-desc clamp-3">{{ it.description }}</p>

            <div class="hs-actions d-flex flex-wrap ga-3 mt-6">
              <v-btn color="primary" size="x-large" prepend-icon="mdi-play" :to="cur_.to" class="px-7">
                {{ cur_.btn }}<span v-if="cur_.at" class="ml-2 font-weight-medium" style="opacity: 0.8">{{ cur_.at }}</span>
              </v-btn>
              <v-btn variant="tonal" size="x-large" prepend-icon="mdi-information-outline" :to="`/anime/${it.alias}`">О тайтле</v-btn>
              <!-- обычная кнопка той же высоты (icon-кнопка в Vuetify выше x-large) -->
              <v-btn
                variant="tonal"
                size="x-large"
                class="square-btn"
                :color="user.isFav(it.id) ? 'primary' : undefined"
                :aria-label="user.isFav(it.id) ? 'Убрать из избранного' : 'В избранное'"
                @click="user.toggleFav(it.id)"
              >
                <v-icon size="24">{{ user.isFav(it.id) ? 'mdi-heart' : 'mdi-heart-outline' }}</v-icon>
              </v-btn>
            </div>
          </div>
        </Transition>
      </div>

      <!-- навигация: стрелки + миниатюры (листается только вручную) -->
      <div v-if="total > 1" class="hs-nav">
        <v-btn icon="mdi-chevron-left" variant="tonal" aria-label="Предыдущий" @click="go(cur - 1)" />
        <div class="hs-thumbs d-none d-md-flex">
          <button
            v-for="(x, i) in items"
            :key="x.id"
            class="hs-thumb"
            :class="{ on: i === cur }"
            :aria-label="x.title"
            :title="x.title"
            @click="go(i)"
          >
            <img :src="x.poster_small || x.poster" alt="" draggable="false" />
            <i v-if="x.progress" class="hs-thumb-bar" :style="{ width: info(x).pct + '%' }" />
          </button>
        </div>
        <div class="hs-dots d-flex d-md-none">
          <button v-for="(x, i) in items" :key="x.id" class="hs-dot" :class="{ on: i === cur }" :aria-label="x.title" @click="go(i)" />
        </div>
        <v-btn icon="mdi-chevron-right" variant="tonal" aria-label="Следующий" @click="go(cur + 1)" />
      </div>
    </div>
  </section>
</template>
