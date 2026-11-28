<script setup>
import { ref, watch, onMounted, onBeforeUnmount } from 'vue';
import { useRouter } from 'vue-router';
import { api } from '@/api';
import { score } from '@/utils';

// compact: свернуть в круглую кнопку, которая раскрывается при фокусе
defineProps({ compact: Boolean });

const router = useRouter();
const q = ref('');
const items = ref([]);
const open = ref(false);
const loading = ref(false);
const sel = ref(-1);
const root = ref(null);
const input = ref(null);
let timer;

watch(q, (val) => {
  clearTimeout(timer);
  const s = (val || '').trim();
  if (s.length < 2) { open.value = false; items.value = []; return; }
  loading.value = true;
  timer = setTimeout(async () => {
    try {
      const r = await api.get('/api/search?q=' + encodeURIComponent(s), { ttl: 300 });
      if ((q.value || '').trim() !== s) return;
      items.value = r.items;
      sel.value = -1;
      open.value = true;
    } finally {
      loading.value = false;
    }
  }, 250);
});

function go(item) {
  open.value = false;
  q.value = '';
  input.value?.blur();
  router.push('/anime/' + item.alias);
}

function onKey(e) {
  if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
    if (!items.value.length) return;
    e.preventDefault();
    const n = items.value.length;
    sel.value = (sel.value + (e.key === 'ArrowDown' ? 1 : -1) + n) % n;
  } else if (e.key === 'Enter') {
    if (items.value[sel.value]) go(items.value[sel.value]);
    else if (q.value?.trim()) {
      router.push({ path: '/catalog', query: { search: q.value.trim() } });
      open.value = false;
      input.value?.blur();
    }
  } else if (e.key === 'Escape') {
    open.value = false;
    input.value?.blur();
  }
}

const outside = (e) => root.value && !root.value.contains(e.target) && (open.value = false);
const slash = (e) => {
  if (e.key === '/' && !e.target.closest('input, textarea, select')) {
    e.preventDefault();
    input.value?.focus();
  }
};
onMounted(() => { document.addEventListener('mousedown', outside); document.addEventListener('keydown', slash); });
onBeforeUnmount(() => { document.removeEventListener('mousedown', outside); document.removeEventListener('keydown', slash); });
</script>

<template>
  <div ref="root" class="search" :class="{ 'has-q': !!q, 'search--compact': compact }">
    <v-text-field
      ref="input"
      v-model="q"
      placeholder="Поиск аниме"
      prepend-inner-icon="mdi-magnify"
      density="compact"
      rounded="pill"
      variant="solo"
      flat
      hide-details
      clearable
      :loading="loading"
      autocomplete="off"
      class="search-field"
      @keydown="onKey"
      @focus="items.length && q && (open = true)"
    >
      <template #append-inner>
        <kbd v-if="!q" class="d-none d-md-inline">/</kbd>
      </template>
    </v-text-field>

    <v-card v-if="open" class="search-pop" elevation="16" color="surface">
      <v-list v-if="items.length" density="comfortable" bg-color="surface" class="py-1">
        <v-list-item
          v-for="(it, i) in items"
          :key="it.id"
          :active="i === sel"
          rounded="lg"
          class="mx-1"
          @click="go(it)"
          @mouseenter="sel = i"
        >
          <template #prepend>
            <v-avatar rounded="lg" size="52" class="mr-1" style="height: 64px">
              <v-img :src="it.poster_small" cover />
            </v-avatar>
          </template>
          <v-list-item-title class="font-weight-bold">{{ it.title }}</v-list-item-title>
          <v-list-item-subtitle>
            {{ [it.year, it.type].filter(Boolean).join(' · ') }}
            <span v-if="score(it)"> · <v-icon size="12" color="warning">mdi-star</v-icon> {{ score(it) }}</span>
          </v-list-item-subtitle>
        </v-list-item>
      </v-list>
      <div v-else class="pa-6 text-center muted">
        <v-icon size="32" class="mb-2">mdi-magnify-close</v-icon>
        <div>Ничего не найдено</div>
      </div>
    </v-card>
  </div>
</template>
