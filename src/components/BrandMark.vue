<script setup>
// Знак YumeFlix: тёмная «Y» с белой звёздочкой на фиолетовом (#8B7CFF) фоне
defineProps({ size: { type: Number, default: 40 }, radius: { type: Number, default: 230 } });
</script>

<template>
  <svg class="brand-mark" :width="size" :height="size" viewBox="0 0 1024 1024" role="img" aria-label="YumeFlix">
    <rect width="1024" height="1024" :rx="radius" fill="#8B7CFF" />
    <path d="M284 247H431L527.5 420L624 247H771L592 550V757H463V550Z" fill="#110F2A" />
    <path d="M750 165C755 215 780 240 831 246C780 252 755 277 750 327C745 277 720 252 669 246C720 240 745 215 750 165Z" fill="#FFFFFF" />
  </svg>
</template>
