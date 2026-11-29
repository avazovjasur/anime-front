<script setup>
import PosterImg from './PosterImg.vue';
import { computed } from 'vue';
import { fmtTime, ago } from '@/utils';

const props = defineProps({ item: { type: Object, required: true } });
const emit = defineEmits(['dismiss']);

const p = computed(() => props.item.progress);
const hasNext = computed(
  () => !!p.value.nextOrdinal && (!props.item.episodes_total || p.value.nextOrdinal <= props.item.episodes_total || props.item.is_ongoing)
);
const ordinal = computed(() => (hasNext.value ? p.value.nextOrdinal : p.value.ordinal));
const to = computed(() => `/watch/${props.item.alias}/${ordinal.value}`);
const pct = computed(() => (hasNext.value || !p.value.d ? 0 : Math.min(100, (p.value.t / p.value.d) * 100)));
const label = computed(() => (hasNext.value ? `Следующая: ${ordinal.value} серия` : `${ordinal.value} серия · осталось ${fmtTime(p.value.d - p.value.t)}`));
const meta = computed(() =>
  [ago(p.value.at), props.item.episodes_total && p.value.watchedCount > 0 && `просмотрено ${p.value.watchedCount} из ${props.item.episodes_total}`].filter(Boolean)
);
</script>

<template>
  <article class="acard">
    <router-link :to="to" class="ccard-thumb" draggable="false" :aria-label="`${item.title}, ${label}`">
      <PosterImg :src="item.poster" :thumb="item.poster_thumb" :ratio="16 / 9" position="center 25%" />
    </router-link>

    <v-progress-linear class="acard-progress" :model-value="pct" color="primary" bg-color="white" bg-opacity="0.12" height="4" />

    <div class="ccard-body">
      <div>
        <router-link :to="to" class="ccard-title ellipsis" draggable="false" tabindex="-1">{{ item.title }}</router-link>
        <div class="ccard-ep">
          <v-icon size="16" color="primary">{{ hasNext ? 'mdi-skip-next' : 'mdi-play' }}</v-icon>
          <span class="ellipsis">{{ label }}</span>
        </div>
        <div class="acard-meta">
          <span v-for="m in meta" :key="m">{{ m }}</span>
        </div>
      </div>
      <v-btn icon variant="text" size="small" density="comfortable" class="acard-fav" aria-label="Убрать из «Продолжить»" @click="emit('dismiss', item)">
        <v-icon>mdi-close</v-icon>
        <v-tooltip activator="parent" text="Убрать из «Продолжить»" />
      </v-btn>
    </div>
  </article>
</template>
