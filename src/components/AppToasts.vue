<script setup>
import { toastState, next } from '@/composables/toast';

function onUpdate(v) {
  if (!v) setTimeout(next, 150);
}
function act() {
  toastState.current?.action?.onClick();
  toastState.open = false;
  onUpdate(false);
}
</script>

<template>
  <v-snackbar
    :model-value="toastState.open"
    :timeout="toastState.current?.timeout || 3500"
    location="bottom"
    color="surface-bright"
    rounded="lg"
    elevation="12"
    style="margin-bottom: calc(var(--tabbar-space, 0px) + 12px)"
    @update:model-value="(v) => { toastState.open = v; onUpdate(v); }"
  >
    <div class="d-flex align-center ga-3">
      <v-icon v-if="toastState.current?.icon" :icon="toastState.current.icon" color="primary" />
      <span class="font-weight-medium">{{ toastState.current?.text }}</span>
    </div>
    <template v-if="toastState.current?.action" #actions>
      <v-btn color="primary" variant="text" @click="act">{{ toastState.current.action.label }}</v-btn>
    </template>
  </v-snackbar>
</template>
