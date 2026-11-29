<script setup>
import PosterImg from './PosterImg.vue';
import { computed } from 'vue';
import { useUserStore } from '@/stores/user';
import { score, scoreColor } from '@/utils';

const props = defineProps({
  item: { type: Object, required: true },
  rank: Number,
  because: Boolean, // показывать «Похоже на …»
  progress: Number, // 0..100
  subtitle: String, // заменяет год/тип/эпизоды (например, в истории)
  note: String, // доп. плашка под мета-строкой (например, «Ждём 5 серию»)
  noteIcon: { type: String, default: 'mdi-clock-outline' },
});
const user = useUserStore();

const to = computed(() => `/anime/${props.item.alias}`);
const s = computed(() => score(props.item));
const fav = computed(() => user.isFav(props.item.id));
const meta = computed(() =>
  props.subtitle
    ? [props.subtitle]
    : [props.item.year, props.item.type, props.item.episodes_total && `${props.item.episodes_total} эп.`].filter(Boolean)
);
</script>

<template>
  <article class="acard">
    <!-- постер: без оверлеев и эффектов — картинку ничего не перекрывает -->
    <router-link :to="to" class="acard-poster" draggable="false" :aria-label="item.title">
      <PosterImg :src="item.poster_small || item.poster" :thumb="item.poster_thumb" :ratio="0.7" />
    </router-link>

    <v-progress-linear v-if="progress" class="acard-progress" :model-value="progress" color="primary" bg-color="white" bg-opacity="0.12" height="4" />

    <!-- название (всегда 2 строки по высоте, чтобы ряды карточек совпадали) + избранное -->
    <div class="acard-head">
      <router-link :to="to" class="acard-title clamp-2" draggable="false" tabindex="-1">
        <span v-if="rank" class="acard-rank">#{{ rank }}</span>{{ item.title }}
      </router-link>
      <v-btn
        class="acard-fav"
        :icon="fav ? 'mdi-heart' : 'mdi-heart-outline'"
        :color="fav ? 'primary' : undefined"
        variant="text"
        size="small"
        density="comfortable"
        :aria-label="fav ? 'Убрать из избранного' : 'В избранное'"
        @click="user.toggleFav(item.id)"
      />
    </div>

    <!-- одна строка, все элементы на одной базовой линии -->
    <div class="acard-meta">
      <span v-if="s && !subtitle" class="acard-score">
        <v-icon :color="scoreColor(+s)" size="14">mdi-star</v-icon>{{ s }}
      </span>
      <span v-for="m in meta" :key="m" class="acard-meta-item" :class="{ 'acard-eps': String(m).endsWith(' эп.') }">{{ m }}</span>
    </div>

    <div v-if="note || item.latest_episode || item.age_value === 'R18_PLUS'" class="acard-tags">
      <v-chip v-if="note" size="small" color="primary" variant="tonal" :prepend-icon="noteIcon">{{ note }}</v-chip>
      <v-chip v-if="item.latest_episode" size="small" color="primary" variant="tonal" prepend-icon="mdi-new-box">{{ item.latest_episode }} серия</v-chip>
      <v-chip v-if="item.age_value === 'R18_PLUS'" size="small" color="error" variant="tonal">18+</v-chip>
    </div>
    <div v-if="because && item.because" class="acard-because">
      <v-icon size="14">mdi-auto-fix</v-icon><span class="ellipsis">Похоже на «{{ item.because }}»</span>
    </div>
  </article>
</template>
