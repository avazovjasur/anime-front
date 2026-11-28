<script setup>
import { computed } from 'vue';
import GenreSelect from './GenreSelect.vue';
import YearRange from './YearRange.vue';

// Набор фильтров каталога. Мутирует переданный reactive-объект f и сообщает об изменении.
const props = defineProps({
  f: { type: Object, required: true },
  refs: { type: Object, default: null },
  layout: { type: String, default: 'bar' }, // bar | sheet
});
const emit = defineEmits(['change']);

const set = (patch) => {
  Object.assign(props.f, patch);
  emit('change');
};

const types = computed(() => (props.refs?.types || []).map((t) => ({ title: t.description, value: t.value })));
const seasons = computed(() => (props.refs?.seasons || []).map((s) => ({ title: s.description, value: s.value })));
const statuses = [
  { title: 'Все', value: 'all' }, // не пустая строка: группы Vuetify считают '' «нет значения»
  { title: 'Выходит', value: 'ongoing' },
  { title: 'Завершён', value: 'finished' },
];
</script>

<template>
  <div class="cf" :class="`cf--${layout}`">
    <div class="cf-field cf-genres">
      <div v-if="layout === 'sheet'" class="cf-label">Жанры</div>
      <GenreSelect :model-value="f.genres" :genres="refs?.genres || []" @update:model-value="(v) => set({ genres: v })" />
    </div>

    <div class="cf-field">
      <div v-if="layout === 'sheet'" class="cf-label">Тип</div>
      <v-select
        :model-value="f.types"
        :items="types"
        multiple
        placeholder="Любой тип"
        prepend-inner-icon="mdi-television-classic"
        :clearable="!!f.types.length"
        @update:model-value="(v) => set({ types: v || [] })"
      >
        <template #selection="{ item, index }">
          <span v-if="index === 0" class="text-truncate">{{ item.title }}</span>
          <span v-else-if="index === 1" class="muted ml-1 text-no-wrap">+{{ f.types.length - 1 }}</span>
        </template>
      </v-select>
    </div>

    <div class="cf-field">
      <div v-if="layout === 'sheet'" class="cf-label">Годы</div>
      <YearRange :from="f.from" :to="f.to" :years="refs?.years || []" @update="(v) => set(v)" />
    </div>

    <div class="cf-field">
      <div v-if="layout === 'sheet'" class="cf-label">Сезон</div>
      <v-select
        :model-value="f.seasons"
        :items="seasons"
        multiple
        placeholder="Любой сезон"
        prepend-inner-icon="mdi-weather-partly-snowy"
        :clearable="!!f.seasons.length"
        @update:model-value="(v) => set({ seasons: v || [] })"
      >
        <template #selection="{ item, index }">
          <span v-if="index === 0" class="text-truncate">{{ item.title }}</span>
          <span v-else-if="index === 1" class="muted ml-1 text-no-wrap">+{{ f.seasons.length - 1 }}</span>
        </template>
      </v-select>
    </div>

    <div class="cf-field cf-status">
      <div v-if="layout === 'sheet'" class="cf-label">Статус</div>
      <v-btn-toggle :model-value="f.status" mandatory color="primary" variant="tonal" divided rounded="lg" class="cf-toggle" @update:model-value="(v) => set({ status: v })">
        <v-btn v-for="s in statuses" :key="s.value" :value="s.value">{{ s.title }}</v-btn>
      </v-btn-toggle>
    </div>
  </div>
</template>
