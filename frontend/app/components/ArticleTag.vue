<script setup lang="ts">
import type { Article } from '~/types'
defineProps<{ article: Article | null }>()
</script>

<template>
  <span v-if="article" class="article" :class="`article--${article}`">{{ article }}</span>
</template>
