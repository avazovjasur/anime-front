<script setup>
import { ref, onMounted, onBeforeUnmount, onActivated, onUpdated, nextTick } from 'vue';
import { useDisplay } from 'vuetify';

defineProps({
  title: String,
  subtitle: String,
  icon: String,
  more: [String, Object],
  wide: Boolean,
  loading: Boolean,
});

const { mdAndUp } = useDisplay();
const track = ref(null);
const atStart = ref(true);
const atEnd = ref(false);
const pos = ref({ from: 1, to: 1, total: 0 });

// геометрия ленты: шаг = ширина карточки + gap
function metrics() {
  const t = track.value;
  const first = t?.firstElementChild;
  if (!first) return null;
  const cs = getComputedStyle(t);
  const gap = parseFloat(cs.columnGap) || 16;
  const pad = parseFloat(cs.paddingLeft) || 0;
  const step = first.getBoundingClientRect().width + gap;
  const perPage = Math.max(1, Math.floor((t.clientWidth - pad * 2 + gap) / step));
  return { t, step, perPage, total: t.children.length };
}

// ВАЖНО: пишем в реактивные значения только при реальном изменении,
// иначе onUpdated → update → новая перерисовка → бесконечный цикл
function update() {
  const m = metrics();
  if (!m) return;
  const { t, step, perPage, total } = m;
  const s = t.scrollLeft <= 4;
  const e = t.scrollLeft + t.clientWidth >= t.scrollWidth - 4;
  if (atStart.value !== s) atStart.value = s;
  if (atEnd.value !== e) atEnd.value = e;
  const from = Math.min(total, Math.round(t.scrollLeft / step) + 1);
  const to = Math.min(total, from + perPage - 1);
  const p = pos.value;
  if (p.from !== from || p.to !== to || p.total !== total) pos.value = { from, to, total };
}

// листаем ровно по целым карточкам, выравнивая по краю
function page(dir) {
  const m = metrics();
  if (!m) return;
  const idx = Math.round(m.t.scrollLeft / m.step) + dir * m.perPage;
  m.t.scrollTo({ left: Math.max(0, idx * m.step), behavior: 'smooth' });
}

function onKey(e) {
  if (e.key === 'ArrowRight') { e.preventDefault(); page(1); }
  else if (e.key === 'ArrowLeft') { e.preventDefault(); page(-1); }
}

// перетаскивание мышью (тач и тачпад скроллят нативно)
let drag = null;
let moved = false;
function onDown(e) {
  if (e.pointerType !== 'mouse' || e.button !== 0 || e.target.closest('button')) return;
  drag = { x: e.clientX, left: track.value.scrollLeft, id: e.pointerId };
  moved = false;
}
function onMove(e) {
  if (!drag) return;
  const dx = e.clientX - drag.x;
  if (!moved && Math.abs(dx) > 6) {
    moved = true;
    track.value.classList.add('dragging');
    track.value.setPointerCapture(drag.id);
  }
  if (moved) track.value.scrollLeft = drag.left - dx;
}
function onUp() {
  if (!drag) return;
  drag = null;
  track.value?.classList.remove('dragging');
}
function onClickCapture(e) {
  if (moved) { e.preventDefault(); e.stopPropagation(); moved = false; }
}

let ro;
let roFrame = 0;
onMounted(() => {
  nextTick(update);
  // пересчёт в следующем кадре: иначе Safari пишет «ResizeObserver loop» (счётчик в заголовке меняет раскладку)
  ro = new ResizeObserver(() => {
    cancelAnimationFrame(roFrame);
    roFrame = requestAnimationFrame(update);
  });
  if (track.value) ro.observe(track.value);
});
onActivated(() => nextTick(update));
onUpdated(update); // карточки догрузились / удалились
onBeforeUnmount(() => {
  ro?.disconnect();
  cancelAnimationFrame(roFrame);
});
</script>

<template>
  <section class="rail">
    <div class="rail-head">
      <v-icon v-if="icon" :icon="icon" color="primary" size="26" />
      <template v-if="!loading">
        <h2>{{ title }}</h2>
        <span v-if="subtitle" class="muted d-none d-md-inline" style="font-size: 0.9rem">{{ subtitle }}</span>
      </template>
      <div v-else class="sk" style="width: 240px; height: 26px; border-radius: 8px" />
      <v-spacer />

      <template v-if="!loading">
        <!-- на телефоне коротко «Все», чтобы заголовок ленты не переносился на 2–3 строки -->
        <v-btn v-if="more" :to="more" variant="text" append-icon="mdi-chevron-right" class="muted rail-more">
          <span class="d-sm-none">Все</span><span class="d-none d-sm-inline">Смотреть все</span>
        </v-btn>
        <template v-if="mdAndUp && pos.total > pos.to - pos.from + 1">
          <span class="muted text-no-wrap mx-1" style="font-size: 0.85rem; min-width: 64px; text-align: right">
            {{ pos.from }}–{{ pos.to }} из {{ pos.total }}
          </span>
          <v-btn icon="mdi-chevron-left" variant="tonal" size="small" :disabled="atStart" aria-label="Назад" @click="page(-1)" />
          <v-btn icon="mdi-chevron-right" variant="tonal" size="small" :disabled="atEnd" aria-label="Вперёд" @click="page(1)" />
        </template>
      </template>
    </div>

    <div
      ref="track"
      class="rail-track"
      :class="{ wide }"
      tabindex="0"
      role="list"
      :aria-label="title"
      @scroll.passive="update"
      @keydown="onKey"
      @pointerdown="onDown"
      @pointermove="onMove"
      @pointerup="onUp"
      @pointercancel="onUp"
      @click.capture="onClickCapture"
      @dragstart.prevent
    >
      <template v-if="loading">
        <div v-for="i in 8" :key="i">
          <div class="sk" :class="wide ? 'sk-wide' : 'sk-poster'" />
          <div class="sk sk-line" />
          <div class="sk sk-line short" />
        </div>
      </template>
      <slot v-else />
    </div>
  </section>
</template>
