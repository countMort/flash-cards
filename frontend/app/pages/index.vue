<script setup lang="ts">
const api = useApi()
const { data: decks, refresh, error, status } = await useAsyncData('decks', () => api.listDecks(), {
  server: false,
})

const name = ref('')
const description = ref('')
const formError = ref('')

async function createDeck() {
  formError.value = ''
  try {
    await api.createDeck({ name: name.value, description: description.value })
    name.value = ''
    description.value = ''
    await refresh()
  } catch (e) {
    formError.value = apiError(e)
  }
}

const importInput = ref<HTMLInputElement>()
const importMessage = ref('')
const importError = ref('')

async function importFile(e: Event) {
  const file = (e.target as HTMLInputElement).files?.[0]
  if (importInput.value) importInput.value.value = ''
  if (!file) return
  importMessage.value = ''
  importError.value = ''
  try {
    const data = await readDeckFile(file)
    const res = await api.importDeck(data)
    importMessage.value = `Imported “${res.name}” with ${res.imported} cards.`
    await refresh()
  } catch (err) {
    importError.value = apiError(err)
  }
}

const totals = computed(() => ({
  due: decks.value?.reduce((n, d) => n + d.dueCards, 0) ?? 0,
  total: decks.value?.reduce((n, d) => n + d.totalCards, 0) ?? 0,
}))
</script>

<template>
  <div>
    <section class="hero">
      <h1>Deine Decks</h1>
      <p v-if="decks" class="muted">
        {{ totals.due }} card{{ totals.due === 1 ? '' : 's' }} due today, {{ totals.total }} in total.
      </p>
    </section>

    <p v-if="status === 'pending'" class="muted">Loading…</p>
    <p v-else-if="error" class="error">
      Couldn't reach the API. Is the backend running? ({{ apiError(error) }})
    </p>

    <div class="deck-grid">
      <article v-for="d in decks" :key="d._id" class="deck">
        <NuxtLink :to="`/decks/${d._id}`" class="deck__title">{{ d.name }}</NuxtLink>
        <p class="muted small">{{ d.description }}</p>
        <div class="deck__stats">
          <span><b>{{ d.dueCards }}</b> due</span>
          <span><b>{{ d.learnedCards }}</b> learned</span>
          <span><b>{{ d.totalCards }}</b> cards</span>
        </div>
        <div class="progress" :title="`${d.learnedCards} of ${d.totalCards} learned`">
          <div
            class="progress__bar"
            :style="{ width: d.totalCards ? `${(d.learnedCards / d.totalCards) * 100}%` : '0%' }"
          />
        </div>
        <div class="actions">
          <NuxtLink
            :to="`/decks/${d._id}/study`"
            class="btn btn--primary"
            :class="{ 'is-disabled': !d.totalCards }"
          >
            {{ d.dueCards ? 'Study' : 'Practise' }}
          </NuxtLink>
          <NuxtLink :to="`/decks/${d._id}`" class="btn">Cards</NuxtLink>
        </div>
      </article>

      <form class="deck deck--new" @submit.prevent="createDeck">
        <h2>New deck</h2>
        <input v-model="name" required placeholder="Deck name, e.g. Kitchen" />
        <input v-model="description" placeholder="Description (optional)" />
        <p v-if="formError" class="error">{{ formError }}</p>
        <button class="btn btn--primary" type="submit">Create deck</button>
        <hr />
        <button class="btn" type="button" @click="importInput?.click()">Import deck…</button>
        <p class="small muted">
          A <b>.json</b> file exported from here, or a <b>.csv</b> with columns
          german, article, meaning, example (a header row is optional).
        </p>
        <input ref="importInput" type="file" accept=".json,.csv,application/json,text/csv" hidden @change="importFile" />
        <p v-if="importMessage" class="small">{{ importMessage }}</p>
        <p v-if="importError" class="error small">{{ importError }}</p>
      </form>
    </div>
  </div>
</template>
