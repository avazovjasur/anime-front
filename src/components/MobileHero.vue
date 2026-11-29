<script setup>
import PosterImg from './PosterImg.vue';
import { ref, computed, onMounted, onBeforeUnmount } from 'vue';
import { useUserStore } from '@/stores/user';
import { score, scoreColor, watchInfo } from '@/utils';

// Первый блок главной на телефоне: крупные карточки листаются пальцем (нативная прокрутка с «примагничиванием»),
// следующая карточка выглядывает сбоку — сразу видно, что можно листать. Вся карточка — ссылка на тайтл,
// кнопка «▶» — сразу к серии.
const props = defineProps({
  items: { type: Array, required: true },
  mode: { type: String, default: 'continue' }, // continue | featured
});
const user = useUserStore();
const track = ref(null);
const cur = ref(0);
const cards = computed(() => props.items.map((x) => ({ x, i: watchInfo(x) })));

function step() {
  const el = track.value;
  const card = el?.querySelector('.mh-card');
  if (!card) return 1;
  return card.getBoundingClientRect().width + parseFloat(getComputedStyle(el).columnGap || '12');
}
let raf = 0;
function onScroll() {
  cancelAnimationFrame(raf);
  raf = requestAnimationFrame(() => {
    const el = track.value;
    if (!el) return;
    const n = Math.round(el.scrollLeft / step());
    cur.value = Math.max(0, Math.min(props.items.length - 1, n));
  });
}
function goTo(n) {
  track.value?.scrollTo({ left: n * step(), behavior: 'smooth' });
}
onMounted(onScroll);
onBeforeUnmount(() => cancelAnimationFrame(raf));
</script>

<template>
  <section class="mh" :aria-label="mode === 'continue' ? 'Продолжить просмотр' : 'Рекомендуем'">
    <div class="mh-head">
      <v-icon :icon="mode === 'continue' ? 'mdi-history' : 'mdi-auto-fix'" color="primary" size="22" />
      <h2>{{ mode === 'continue' ? 'Продолжить просмотр' : 'Рекомендуем' }}</h2>
      <span v-if="items.length > 1" class="mh-count">{{ cur + 1 }} / {{ items.length }}</span>
    </div>

    <div ref="track" class="mh-track" @scroll.passive="onScroll">
      <article v-for="({ x, i }, n) in cards" :key="x.id" class="mh-card">
        <PosterImg class="mh-img" :src="x.poster" :thumb="x.poster_thumb" :ratio="0" position="center 22%" :eager="n < 2" />
        <span class="mh-shade" />
        <!-- вся карточка — ссылка на тайтл; кнопки поверх неё -->
        <router-link :to="`/anime/${x.alias}`" class="mh-link" :aria-label="x.title" draggable="false" />

        <div class="mh-body">
          <div class="mh-tags">
            <span v-if="x.progress" class="mh-tag mh-tag--accent">
              <v-icon size="14">{{ i.hasNext ? 'mdi-skip-next' : 'mdi-play' }}</v-icon>{{ i.ord }} серия<template v-if="x.episodes_total"> из {{ x.episodes_total }}</template>
            </span>
            <span v-else class="mh-tag mh-tag--accent"><v-icon size="14">mdi-auto-fix</v-icon>Для вас</span>
            <span v-if="score(x)" class="mh-tag"><v-icon size="14" :color="scoreColor(+score(x))">mdi-star</v-icon>{{ score(x) }}</span>
          </div>
          <h3 class="mh-title clamp-2">{{ x.title }}</h3>
          <div class="mh-meta">{{ [x.year, x.type, x.genres?.slice(0, 2).map((g) => g.name).join(', ')].filter(Boolean).join(' · ') }}</div>

          <div v-if="x.progress" class="mh-progress">
            <div class="mh-bar"><i :style="{ width: (i.hasNext ? 0 : i.pct) + '%' }" /></div>
            <span>{{ i.hasNext ? 'предыдущая досмотрена' : i.left }}</span>
          </div>

          <div class="mh-actions">
            <v-btn :to="i.to" color="primary" size="large" rounded="pill" prepend-icon="mdi-play" class="mh-play">
              {{ i.btn }}
            </v-btn>
            <button
              class="mh-round"
              :class="{ on: user.isFav(x.id) }"
              :aria-label="user.isFav(x.id) ? 'Убрать из избранного' : 'В избранное'"
              @click="user.toggleFav(x.id)"
            >
              <v-icon size="22">{{ user.isFav(x.id) ? 'mdi-heart' : 'mdi-heart-outline' }}</v-icon>
            </button>
          </div>
        </div>
      </article>
    </div>

    <div v-if="items.length > 1" class="mh-dots" role="tablist">
      <button
        v-for="(c, n) in cards"
        :key="c.x.id"
        class="mh-dot"
        :class="{ on: n === cur }"
        role="tab"
        :aria-selected="n === cur"
        :aria-label="c.x.title"
        @click="goTo(n)"
      />
    </div>
  </section>
</template>
