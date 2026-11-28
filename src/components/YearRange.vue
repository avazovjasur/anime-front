<script setup>
import { ref, computed, watch } from 'vue';

// Диапазон годов: поле-кнопка + меню со слайдером и быстрыми пресетами
const props = defineProps({
  from: { type: Number, default: null },
  to: { type: Number, default: null },
  years: { type: Array, default: () => [] },
});
const emit = defineEmits(['update']);

const now = new Date().getFullYear();
const min = computed(() => (props.years.length ? Math.min(...props.years) : 1995));
const max = computed(() => Math.min(props.years.length ? Math.max(...props.years) : now, now + 1));
const open = ref(false);
const range = ref([props.from || min.value, props.to || max.value]);
watch(() => [props.from, props.to, min.value, max.value], () => (range.value = [props.from || min.value, props.to || max.value]));

const label = computed(() => {
  if (!props.from && !props.to) return '';
  if (props.from && props.to) return props.from === props.to ? `${props.from}` : `${props.from}–${props.to}`;
  return props.from ? `с ${props.from}` : `до ${props.to}`;
});

const presets = computed(() => [
  { title: 'Новинки', from: now - 1, to: max.value },
  { title: '2020-е', from: 2020, to: 2029 },
  { title: '2010-е', from: 2010, to: 2019 },
  { title: '2000-е', from: 2000, to: 2009 },
  { title: 'До 2000', from: min.value, to: 1999 },
]);

function apply(f, t) {
  const from = f <= min.value ? null : f;
  const to = t >= max.value ? null : t;
  emit('update', { from, to });
}
function preset(p) {
  range.value = [Math.max(p.from, min.value), Math.min(p.to, max.value)];
  apply(...range.value);
  open.value = false;
}
const isPreset = (p) => props.from === Math.max(p.from, min.value) && (props.to || max.value) === Math.min(p.to, max.value);
</script>

<template>
  <v-menu v-model="open" :close-on-content-click="false" location="bottom start" offset="6">
    <template #activator="{ props: act }">
      <v-text-field
        v-bind="act"
        :model-value="label"
        placeholder="Любой год"
        prepend-inner-icon="mdi-calendar-range"
        :append-inner-icon="open ? 'mdi-menu-up' : 'mdi-menu-down'"
        readonly
        hide-details
        :clearable="!!label"
        class="year-field"
        @click:clear.stop="apply(min, max)"
      />
    </template>
    <v-card min-width="340" class="pa-5" color="surface-bright" rounded="lg">
      <div class="d-flex justify-space-between align-center mb-4">
        <span class="font-weight-bold">Годы выхода</span>
        <span class="text-primary font-weight-bold">{{ range[0] }} – {{ range[1] }}</span>
      </div>
      <v-range-slider v-model="range" :min="min" :max="max" :step="1" color="primary" strict hide-details @end="(v) => apply(...v)" />
      <div class="d-flex flex-wrap ga-2 mt-4">
        <v-chip v-for="p in presets" :key="p.title" size="small" :color="isPreset(p) ? 'primary' : undefined" :variant="isPreset(p) ? 'flat' : 'tonal'" @click="preset(p)">
          {{ p.title }}
        </v-chip>
      </div>
    </v-card>
  </v-menu>
</template>
