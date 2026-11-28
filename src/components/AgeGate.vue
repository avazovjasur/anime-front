<script setup>
import { computed } from 'vue';
import { useUserStore } from '@/stores/user';

const user = useUserStore();
const open = computed({
  get: () => !!user.gate,
  set: (v) => { if (!v) user.answerGate(false); },
});
</script>

<template>
  <v-dialog v-model="open">
    <v-card class="pa-6 text-center" color="surface">
      <v-avatar color="primary" variant="tonal" size="72" class="mx-auto mb-4">
        <v-icon size="38">mdi-alert-octagon-outline</v-icon>
      </v-avatar>
      <div class="text-h5 font-weight-bold mb-2">Только для взрослых</div>
      <div class="muted mb-6">
        Раздел содержит откровенные сцены (этти, 18+). Подтвердите, что вам исполнилось 18 лет.
      </div>
      <div class="d-flex ga-3 justify-center">
        <v-btn variant="tonal" size="large" @click="user.answerGate(false)">Мне нет 18</v-btn>
        <v-btn color="primary" size="large" prepend-icon="mdi-check" @click="user.answerGate(true)">Мне есть 18</v-btn>
      </div>
    </v-card>
  </v-dialog>
</template>
