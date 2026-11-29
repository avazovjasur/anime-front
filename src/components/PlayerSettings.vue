<script setup>
// Настройки плеера для телефона: скорость, качество, экран (заполнить/повернуть), таймер сна,
// картинка в картинке, AirPlay и переключатели. Показывается шторкой снизу или панелью внутри плеера.
defineProps({
  speeds: Array,
  rate: Number,
  qualities: Array,
  quality: Number,
  settings: Object,
  fill: Boolean,
  canFill: Boolean, // «заполнить экран» имеет смысл только на весь экран
  canRotate: Boolean,
  rotated: Boolean,
  pip: Boolean,
  pipSupported: Boolean,
  airplay: Boolean,
  sleep: Number, // 0 — выкл, -1 — до конца серии, иначе минуты, на которые поставлен
  sleepLeft: Number, // осталось минут
  browserTab: Boolean, // iPhone в обычной вкладке браузера
  fsChoice: Boolean, // iPhone: можно выбрать, чем открывать «На весь экран»
  fsMode: String, // 'system' | 'custom'
});
const emit = defineEmits(['rate', 'quality', 'settings', 'fill', 'rotate', 'flip', 'pip', 'airplay', 'sleep', 'hint', 'fsmode']);
const SLEEP = [
  { v: 0, l: 'Выкл' },
  { v: 15, l: '15 мин' },
  { v: 30, l: '30 мин' },
  { v: 60, l: '1 час' },
  { v: -1, l: 'Конец серии' },
];
</script>

<template>
  <div class="ps">
    <!-- iPhone: чем открывать «На весь экран» -->
    <template v-if="fsChoice">
      <div class="ps-title">На весь экран</div>
      <div class="ps-modes">
        <button class="ps-mode" :class="{ on: fsMode !== 'custom' }" @click="emit('fsmode', 'system')">
          <v-icon size="22">mdi-apple-ios</v-icon>
          <span><b>Системный плеер</b><small>Ничего лишнего на экране: ни панелей, ни часов. Горизонтально — автоповоротом телефона</small></span>
          <v-icon v-if="fsMode !== 'custom'" size="20" class="ps-check">mdi-check-circle</v-icon>
        </button>
        <button class="ps-mode" :class="{ on: fsMode === 'custom' }" @click="emit('fsmode', 'custom')">
          <v-icon size="22">mdi-phone-rotate-landscape</v-icon>
          <span><b>Плеер YumeFlix</b><small>Поворот кнопкой без автоповорота, жесты, пропуск опенинга. Строка с часами iPhone остаётся</small></span>
          <v-icon v-if="fsMode === 'custom'" size="20" class="ps-check">mdi-check-circle</v-icon>
        </button>
      </div>
    </template>

    <div class="ps-title">Скорость</div>
    <div class="ps-row">
      <button v-for="s in speeds" :key="s" class="vp-chip" :class="{ on: s === rate }" @click="emit('rate', s)">{{ s === 1 ? 'Обычная' : s + '×' }}</button>
    </div>

    <template v-if="qualities?.length > 1">
      <div class="ps-title">Качество</div>
      <div class="ps-row">
        <button v-for="q in [...qualities].reverse()" :key="q" class="vp-chip" :class="{ on: q === quality }" @click="emit('quality', q)">
          {{ q }}p<span v-if="q >= 1080" class="vp-hd">HD</span>
        </button>
      </div>
    </template>

    <template v-if="canFill || canRotate || pipSupported || airplay || (browserTab && fsMode === 'custom')">
    <div class="ps-title">Экран</div>
    <div class="ps-row">
      <button v-if="canFill" class="vp-chip" :class="{ on: fill }" @click="emit('fill', !fill)">
        <v-icon size="18">{{ fill ? 'mdi-arrow-collapse' : 'mdi-arrow-expand' }}</v-icon>{{ fill ? 'Исходный размер' : 'Заполнить экран' }}
      </button>
      <button v-if="canRotate" class="vp-chip" :class="{ on: rotated }" @click="emit('rotate')">
        <v-icon size="18">mdi-phone-rotate-landscape</v-icon>{{ rotated ? 'Повёрнуто' : 'Повернуть' }}
      </button>
      <button v-if="canRotate && rotated" class="vp-chip" @click="emit('flip')"><v-icon size="18">mdi-swap-horizontal</v-icon>Другой стороной</button>
      <button v-if="pipSupported" class="vp-chip" :class="{ on: pip }" @click="emit('pip')"><v-icon size="18">mdi-picture-in-picture-bottom-right</v-icon>Картинка в картинке</button>
      <button v-if="airplay" class="vp-chip" @click="emit('airplay')"><v-icon size="18">mdi-cast</v-icon>AirPlay</button>
      <button v-if="browserTab && fsMode === 'custom'" class="vp-chip" @click="emit('hint')"><v-icon size="18">mdi-cellphone-arrow-down</v-icon>Без панелей браузера</button>
    </div>
    </template>

    <div class="ps-title">
      Таймер сна<span v-if="sleep > 0 && sleepLeft != null" class="ps-note">· пауза через {{ sleepLeft }} мин</span>
      <span v-else-if="sleep === -1" class="ps-note">· пауза в конце серии</span>
    </div>
    <div class="ps-row">
      <button v-for="o in SLEEP" :key="o.v" class="vp-chip" :class="{ on: o.v === sleep }" @click="emit('sleep', o.v)">
        <v-icon v-if="o.v && o.v === sleep" size="16">mdi-sleep</v-icon>{{ o.l }}
      </button>
    </div>

    <div class="ps-title">Просмотр</div>
    <label class="vp-menu-switch">
      <span>Автовоспроизведение<small>следующая серия через 8 с</small></span>
      <v-switch :model-value="settings.autoplay" density="compact" hide-details color="primary" @update:model-value="(v) => emit('settings', { autoplay: v })" />
    </label>
    <label class="vp-menu-switch">
      <span>Пропускать опенинг<small>если он размечен</small></span>
      <v-switch :model-value="settings.autoskip" density="compact" hide-details color="primary" @update:model-value="(v) => emit('settings', { autoskip: v })" />
    </label>
    <label class="vp-menu-switch">
      <span>Пропускать эндинг<small>сразу к следующей серии</small></span>
      <v-switch :model-value="settings.autoskipEnding" density="compact" hide-details color="primary" @update:model-value="(v) => emit('settings', { autoskipEnding: v })" />
    </label>

    <div class="ps-title">Жесты</div>
    <div class="ps-help">
      <span><v-icon size="16">mdi-gesture-double-tap</v-icon>Двойной тап слева/справа — ±10 с, ещё тап — ещё 10 с</span>
      <span><v-icon size="16">mdi-gesture-swipe-horizontal</v-icon>Проведите влево/вправо — перемотка</span>
      <span><v-icon size="16">mdi-gesture-tap-hold</v-icon>Удерживайте — ускорение 2×</span>
      <span><v-icon size="16">mdi-gesture-pinch</v-icon>Разведите пальцы — заполнить экран</span>
      <span><v-icon size="16">mdi-gesture-swipe-down</v-icon>Проведите вниз на весь экран — свернуть</span>
    </div>
  </div>
</template>
