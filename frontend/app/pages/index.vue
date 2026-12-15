<script setup lang="ts">
import type { DeckSummary } from '~/types'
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
const importing = ref<string | null>(null)
const imageGen = useImageGen()
onMounted(() => imageGen.checkEnabled())
const drawMissing = ref(false)

async function importFile(e: Event) {
  const file = (e.target as HTMLInputElement).files?.[0]
  if (importInput.value) importInput.value.value = ''
  if (!file || importing.value) return
  importMessage.value = ''
  importError.value = ''
  importing.value = file.name
  try {
    const data = await readDeckFile(file)
    const res = await api.importDeck(data)
    importMessage.value = `Imported “${res.name}” with ${res.imported} cards.`
    await refresh()
    if (drawMissing.value) {
      const missing = data.cards.filter((c) => !c.image).length
      if (missing && !imageGen.job.value?.running) {
        importMessage.value += ` Drawing pictures for ${missing} card${missing === 1 ? '' : 's'} without one.`
        imageGen.fillMissing(res._id, res.name)
      } else if (missing) {
        importMessage.value += ' Pictures are already being drawn for another deck; use “Pictures for missing” on this deck later.'
      }
    }
  } catch (err) {
    importError.value = apiError(err)
  } finally {
    importing.value = null
  }
}

const deleting = ref<string | null>(null)

async function deleteDeck(d: DeckSummary) {
  const cards = d.totalCards === 1 ? '1 card' : `${d.totalCards} cards`
  if (!confirm(`Delete the deck “${d.name}” and its ${cards}? This can't be undone.`)) return
  deleting.value = d._id
  try {
    await api.deleteDeck(d._id)
    await refresh()
  } catch (err) {
    alert(apiError(err))
  } finally {
    deleting.value = null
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
          <span v-if="d.difficultCards"><b>{{ d.difficultCards }}</b> difficult</span>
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
          <button
            class="btn btn--danger btn--icon"
            :disabled="deleting === d._id"
            :title="`Delete ${d.name}`"
            :aria-label="`Delete ${d.name}`"
            @click="deleteDeck(d)"
          >
            <span v-if="deleting === d._id" class="spinner" aria-hidden="true" />
            <svg v-else viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
              <path d="M3 6h18M8 6V4h8v2M19 6l-1 14H6L5 6M10 11v6M14 11v6" />
            </svg>
          </button>
        </div>
      </article>

      <form class="deck deck--new" @submit.prevent="createDeck">
        <h2>New deck</h2>
        <input v-model="name" required placeholder="Deck name, e.g. Kitchen" />
        <input v-model="description" placeholder="Description (optional)" />
        <p v-if="formError" class="error">{{ formError }}</p>
        <button class="btn btn--primary" type="submit">Create deck</button>
        <hr />
        <button class="btn" type="button" :disabled="!!importing" @click="importInput?.click()">
          <span v-if="importing" class="spinner" aria-hidden="true" />
          {{ importing ? 'Importing…' : 'Import deck…' }}
        </button>
        <p v-if="importing" class="small muted" aria-live="polite">
          Importing “{{ importing }}”. Big decks with pictures can take a moment.
        </p>
        <p class="small muted">
          A <b>.json</b> file exported from here, or a <b>.csv</b> with columns
          german, article, meaning, example1 (a header row is optional). With a header you can also
          add plural, wordType and up to three examples: example1, example1Translation, example2…
        </p>
        <label v-if="imageGen.enabled.value" class="toggle small">
          <input v-model="drawMissing" type="checkbox" />
          Draw AI pictures for words without one
        </label>
        <input ref="importInput" type="file" accept=".json,.csv,application/json,text/csv" hidden @change="importFile" />
        <p v-if="importMessage" class="small">{{ importMessage }}</p>
        <p v-if="importError" class="error small">{{ importError }}</p>
      </form>
    </div>
  </div>
</template>
