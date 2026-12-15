<script setup lang="ts">
defineProps<{ busy?: boolean; disabled?: boolean; title?: string }>()
defineEmits<{ click: [] }>()
</script>

<template>
  <button
    type="button"
    class="btn btn--small ai-btn"
    :disabled="disabled"
    :title="title ?? 'Write this with AI'"
    @click.prevent="$emit('click')"
  >
    <span v-if="busy" class="spinner" aria-hidden="true" />
    <template v-else>✨ AI</template>
  </button>
</template>
