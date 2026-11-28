<script setup>
import { computed, ref } from 'vue';

// Аватар: фото (из Google) или инициалы на градиенте; для гостя — иконка
const props = defineProps({ account: Object, size: { type: Number, default: 36 } });
const broken = ref(false);
const initials = computed(() => {
  const n = (props.account?.name || '').trim();
  if (!n) return '';
  const parts = n.split(/\s+/);
  return (parts[0][0] + (parts[1]?.[0] || '')).toUpperCase();
});
</script>

<template>
  <span class="user-avatar" :style="{ width: size + 'px', height: size + 'px', fontSize: size * 0.4 + 'px' }">
    <img v-if="account?.avatar && !broken" :src="account.avatar" alt="" referrerpolicy="no-referrer" @error="broken = true" />
    <template v-else-if="account && !account.guest && initials">{{ initials }}</template>
    <v-icon v-else :size="size * 0.55" color="white">mdi-account</v-icon>
  </span>
</template>
