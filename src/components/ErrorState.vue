<script setup>
defineProps({ message: String, icon: { type: String, default: 'mdi-cloud-alert-outline' }, title: { type: String, default: 'Не удалось загрузить' } });
defineEmits(['retry']);
</script>

<template>
  <v-empty-state :icon="icon" :headline="title" :text="message" class="my-12">
    <template #actions>
      <v-btn color="primary" prepend-icon="mdi-refresh" @click="$emit('retry')">Повторить</v-btn>
    </template>
  </v-empty-state>
</template>
