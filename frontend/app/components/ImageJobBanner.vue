<script setup lang="ts">
const { job, stop } = useImageGen()
</script>

<template>
  <div v-if="job" class="job-banner" role="status" aria-live="polite">
    <span v-if="job.running" class="spinner" aria-hidden="true" />
    <span>
      <template v-if="job.running">Drawing pictures for “{{ job.deckName }}”:</template>
      <template v-else-if="job.done < job.total">Stopped pictures for “{{ job.deckName }}”:</template>
      <template v-else>Pictures done for “{{ job.deckName }}”:</template>
      {{ job.done - job.failed }} of {{ job.total }} made<template v-if="job.failed">, {{ job.failed }} failed</template>.
      <span v-if="job.failed && job.lastError" class="muted small"> Last error: {{ job.lastError }}</span>
    </span>
    <button v-if="job.running" class="btn btn--small" @click="stop">Stop</button>
    <button v-else class="btn btn--small" @click="job = null">Close</button>
  </div>
</template>
