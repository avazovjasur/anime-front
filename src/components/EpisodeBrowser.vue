<script setup>
import { ref, computed, watch } from 'vue';
import { useDisplay } from 'vuetify';
import EpisodeList from './EpisodeList.vue';

// на телефоне длинная подсказка обрезалась («Номер или назв»)
const { xs } = useDisplay();

// Обёртка над списком серий: диапазоны для длинных сериалов, поиск по номеру, сортировка
const props = defineProps({
  alias: String,
  episodes: { type: Array, default: () => [] },
  progress: Object,
  currentId: String,
  compact: Boolean,
});

const CHUNK = 50;
const desc = ref(false);
const query = ref('');

const chunks = computed(() => {
  const out = [];
  for (let i = 0; i < props.episodes.length; i += CHUNK) {
    const part = props.episodes.slice(i, i + CHUNK);
    out.push({ i: out.length, from: part[0].ordinal, to: part[part.length - 1].ordinal });
  }
  return out;
});
const chunkOf = (id) => Math.max(0, Math.floor(props.episodes.findIndex((e) => e.id === id) / CHUNK));
const chunk = ref(chunkOf(props.currentId));
watch(() => props.currentId, (id) => (chunk.value = chunkOf(id)));

const list = computed(() => {
  let l;
  const q = query.value.trim();
  if (q) {
    l = props.episodes.filter((e) => String(e.ordinal).startsWith(q) || (e.name || '').toLowerCase().includes(q.toLowerCase()));
  } else {
    l = chunks.value.length > 1 ? props.episodes.slice(chunk.value * CHUNK, chunk.value * CHUNK + CHUNK) : props.episodes;
  }
  return desc.value ? [...l].reverse() : l;
});
const showTools = computed(() => props.episodes.length > 12);
</script>

<template>
  <div class="ep-browser">
    <div v-if="showTools" class="ep-tools" :class="{ compact }">
      <v-text-field
        v-model="query"
        :placeholder="xs ? 'Найти серию' : 'Номер или название'"
        prepend-inner-icon="mdi-magnify"
        density="compact"
        clearable
        hide-details
        class="ep-search"
      />
      <v-btn
        variant="tonal"
        :icon="compact"
        :prepend-icon="compact ? undefined : desc ? 'mdi-sort-numeric-descending' : 'mdi-sort-numeric-ascending'"
        height="40"
        :aria-label="desc ? 'Сначала первые' : 'Сначала последние'"
        @click="desc = !desc"
      >
        <v-icon v-if="compact">{{ desc ? 'mdi-sort-numeric-descending' : 'mdi-sort-numeric-ascending' }}</v-icon>
        <template v-else>{{ desc ? 'Сначала новые' : 'По порядку' }}</template>
      </v-btn>
    </div>

    <div v-if="chunks.length > 1 && !query" class="ep-chunks">
      <button v-for="c in chunks" :key="c.i" class="year-pill" :class="{ on: c.i === chunk }" @click="chunk = c.i">{{ c.from }}–{{ c.to }}</button>
    </div>

    <EpisodeList v-if="list.length" :alias="alias" :episodes="list" :progress="progress" :current-id="currentId" :compact="compact" />
    <div v-else class="muted text-center py-6">Серия не найдена</div>
  </div>
</template>
