<script setup>
import { ref, watch, onMounted } from 'vue';

// Картинка, которая «проявляется» (как BlurHash в Wolt): пока грузится, на её месте размытая крошечная
// версия постера (~250 байт, приходит мгновенно) — цветное пятно в тех же цветах; загрузилась — плавно
// выходит из размытия. Уже загруженная (из кэша) показывается сразу, без анимации.
const props = defineProps({
  src: String,
  thumb: String, // крошечная версия; если нет — просто плавное появление
  ratio: { type: Number, default: 0.7 }, // ширина / высота; 0 — высоту задаёт родитель
  position: { type: String, default: 'center' },
  eager: Boolean,
  alt: { type: String, default: '' },
});

const img = ref(null);
const loaded = ref(false);
const instant = ref(false);
const failed = ref(false);

function onLoad() { loaded.value = true; }
function check() {
  const el = img.value;
  if (el?.complete && el.naturalWidth) { instant.value = true; loaded.value = true; }
}
onMounted(check);
watch(() => props.src, () => { loaded.value = false; instant.value = false; failed.value = false; requestAnimationFrame(check); });
</script>

<template>
  <div class="pimg" :class="{ 'pimg--on': loaded, 'pimg--instant': instant, 'pimg--fail': failed }" :style="ratio ? { aspectRatio: String(ratio) } : null">
    <img v-if="thumb && !instant" class="pimg-ph" :src="thumb" alt="" aria-hidden="true" draggable="false" :style="{ objectPosition: position }" />
    <img
      v-if="src && !failed"
      ref="img"
      class="pimg-main"
      :src="src"
      :alt="alt"
      :loading="eager ? 'eager' : 'lazy'"
      decoding="async"
      draggable="false"
      :style="{ objectPosition: position }"
      @load="onLoad"
      @error="failed = true"
    />
  </div>
</template>
