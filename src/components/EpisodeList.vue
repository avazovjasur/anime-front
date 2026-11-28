<script setup>
import { fmtTime } from '@/utils';

// Список серий. grid — карточки с кадром (страница аниме), compact — строки (боковая панель плеера).
// Кадр ничем не перекрываем: номер, длительность и статус — текстом под/рядом, прогресс — полоской под картинкой.
const props = defineProps({
  alias: String,
  episodes: Array,
  progress: Object, // epId -> { t, d }
  currentId: String,
  compact: Boolean,
});

const pct = (e) => {
  const u = props.progress?.[e.id];
  return u?.d ? Math.min(100, (u.t / u.d) * 100) : 0;
};
const watched = (e) => pct(e) > 80;
</script>

<template>
  <!-- компактный список (плеер) -->
  <div v-if="compact" class="ep-list">
    <router-link
      v-for="e in episodes"
      :key="e.id"
      :to="`/watch/${alias}/${e.ordinal}`"
      replace
      class="ep-row"
      :class="{ current: e.id === currentId, watched: watched(e) }"
      :data-current="e.id === currentId || undefined"
    >
      <div class="ep-row-media">
        <div class="ep-row-thumb">
          <img v-if="e.preview" :src="e.preview" alt="" loading="lazy" draggable="false" />
          <span v-else class="ep-row-num">{{ e.ordinal }}</span>
        </div>
        <div v-if="pct(e) >= 1" class="ep-track"><i :style="{ width: pct(e) + '%' }" /></div>
      </div>
      <div class="ep-row-text">
        <div class="ep-row-title">{{ e.ordinal }}. {{ e.name || `${e.ordinal} серия` }}</div>
        <div class="ep-row-meta">
          <v-icon v-if="e.id === currentId" size="14" color="primary">mdi-equalizer</v-icon>
          <v-icon v-else-if="watched(e)" size="14" color="success">mdi-check-circle</v-icon>
          {{ e.duration ? fmtTime(e.duration) : '' }}
          <template v-if="pct(e) >= 1 && !watched(e)"> · {{ Math.round(pct(e)) }}%</template>
        </div>
      </div>
    </router-link>
  </div>

  <!-- сетка карточек (страница аниме) -->
  <div v-else class="ep-grid">
    <router-link
      v-for="e in episodes"
      :key="e.id"
      :to="`/watch/${alias}/${e.ordinal}`"
      class="ep-card"
      :class="{ current: e.id === currentId, watched: watched(e) }"
    >
      <div class="ep-card-thumb">
        <img v-if="e.preview" :src="e.preview" alt="" loading="lazy" draggable="false" />
        <div v-else class="ep-card-ph">{{ e.ordinal }}</div>
      </div>
      <div class="ep-track" :class="{ empty: pct(e) < 1 }"><i :style="{ width: pct(e) + '%' }" /></div>
      <div class="ep-card-meta">
        <span class="ep-card-ord">{{ e.ordinal }} серия</span>
        <span v-if="e.duration">{{ fmtTime(e.duration) }}</span>
        <span v-if="watched(e)" class="text-success d-inline-flex align-center ga-1"><v-icon size="14">mdi-check-circle</v-icon>просмотрено</span>
        <span v-else-if="e.id === currentId" class="text-primary d-inline-flex align-center ga-1"><v-icon size="14">mdi-play-circle</v-icon>{{ Math.round(pct(e)) }}%</span>
        <span v-else-if="pct(e) >= 1">{{ Math.round(pct(e)) }}%</span>
      </div>
      <div class="ep-card-title">{{ e.name || `${e.ordinal} серия` }}</div>
    </router-link>
  </div>
</template>
