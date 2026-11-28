<script setup>
import { computed } from 'vue';
import { useUserStore } from '@/stores/user';
import { ECCHI } from '@/utils';

// Выбор жанров: поиск по названию, галочки, счётчик тайтлов; «Этти» — через подтверждение 18+
const props = defineProps({
  modelValue: { type: [Array, Number], default: () => [] },
  genres: { type: Array, default: () => [] },
  multiple: { type: Boolean, default: true },
  hideEcchi: Boolean,
  placeholder: { type: String, default: 'Все жанры' },
});
const emit = defineEmits(['update:modelValue']);
const user = useUserStore();

const items = computed(() => props.genres.filter((g) => !props.hideEcchi || g.id !== ECCHI));
const selected = computed(() => (props.multiple ? props.modelValue || [] : props.modelValue));
const isOn = (id) => (props.multiple ? selected.value.includes(id) : selected.value === id);

async function onUpdate(v) {
  const had = props.multiple ? (props.modelValue || []).includes(ECCHI) : props.modelValue === ECCHI;
  const has = props.multiple ? (v || []).includes(ECCHI) : v === ECCHI;
  if (has && !had && !(await user.requireAdult())) {
    v = props.multiple ? v.filter((x) => x !== ECCHI) : props.modelValue;
  }
  emit('update:modelValue', props.multiple ? v || [] : v);
}
</script>

<template>
  <v-autocomplete
    :model-value="selected"
    :items="items"
    item-title="name"
    item-value="id"
    :multiple="multiple"
    :chips="multiple"
    :closable-chips="multiple"
    :clearable="multiple ? !!selected.length : false"
    :placeholder="placeholder"
    prepend-inner-icon="mdi-shape-outline"
    no-data-text="Жанр не найден"
    :menu-props="{ maxHeight: 440, contentClass: 'genre-menu' }"
    hide-details
    @update:model-value="onUpdate"
  >
    <template v-if="multiple" #chip="{ props: chipProps, item, index }">
      <v-chip v-if="index < 2" v-bind="chipProps" size="small" color="primary" variant="tonal" class="font-weight-bold">{{ item.title }}</v-chip>
      <span v-else-if="index === 2" class="muted text-body-2 ml-1 text-no-wrap">+{{ selected.length - 2 }}</span>
    </template>

    <template #item="{ props: itemProps, item }">
      <v-list-item v-bind="itemProps" :title="item.raw.name" density="compact" class="genre-item">
        <template #prepend>
          <v-checkbox-btn v-if="multiple" :model-value="isOn(item.raw.id)" density="compact" color="primary" tabindex="-1" class="mr-1" />
        </template>
        <template #append>
          <v-icon v-if="item.raw.id === ECCHI" size="16" color="error" class="mr-2">mdi-fire</v-icon>
          <span v-if="item.raw.count" class="muted text-caption">{{ item.raw.count }}</span>
        </template>
      </v-list-item>
    </template>
  </v-autocomplete>
</template>
