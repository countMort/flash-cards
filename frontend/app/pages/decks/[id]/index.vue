<script setup lang="ts">
import type { Card, CardInput } from '~/types'

const route = useRoute()
const id = route.params.id as string
const api = useApi()

const { data: deck, error } = await useAsyncData(`deck-${id}`, () => api.getDeck(id), {
  server: false,
})
const { data: cards, refresh } = await useAsyncData(`cards-${id}`, () => api.listCards(id), {
  server: false,
})

const busy = ref(false)
const message = ref('')
const editing = ref<string | null>(null)
const search = ref('')

const filtered = computed(() => {
  const q = search.value.trim().toLowerCase()
  if (!q) return cards.value ?? []
  return (cards.value ?? []).filter((c) =>
    [c.german, c.meaning, c.plural].some((s) => s.toLowerCase().includes(q)),
  )
})

async function add(input: CardInput) {
  busy.value = true
  message.value = ''
  try {
    const c = await api.createCard(id, input)
    message.value = `Added “${c.article ? c.article + ' ' : ''}${c.german}”.`
    await refresh()
  } catch (e) {
    message.value = apiError(e)
  } finally {
    busy.value = false
  }
}

async function save(card: Card, input: CardInput) {
  await api.updateCard(card._id, input)
  editing.value = null
  await refresh()
}

async function remove(card: Card) {
  if (!confirm(`Delete “${card.german}”?`)) return
  await api.deleteCard(card._id)
  await refresh()
}

async function removeDeck() {
  if (!confirm(`Delete the deck “${deck.value?.name}” and all its cards?`)) return
  await api.deleteDeck(id)
  await navigateTo('/')
}

async function exportJson() {
  const data = await api.exportDeck(id)
  downloadFile(`${safeFilename(data.deck.name)}.json`, JSON.stringify(data, null, 2), 'application/json')
}

function exportCsv() {
  downloadFile(`${safeFilename(deck.value?.name ?? 'deck')}.csv`, cardsToCsv(cards.value ?? []), 'text/csv')
}

function dueLabel(c: Card) {
  const ms = new Date(c.dueAt).getTime() - Date.now()
  if (ms <= 0) return 'due now'
  const days = Math.round(ms / 86_400_000)
  return days < 1 ? 'due today' : `in ${days} day${days === 1 ? '' : 's'}`
}
</script>

<template>
  <div>
    <p v-if="error" class="error">Deck not found.</p>
    <template v-else-if="deck">
      <section class="hero hero--row">
        <div>
          <NuxtLink to="/" class="muted small">← All decks</NuxtLink>
          <h1>{{ deck.name }}</h1>
          <p class="muted">{{ deck.description }}</p>
        </div>
        <div class="actions">
          <NuxtLink :to="`/decks/${id}/study`" class="btn btn--primary">Study</NuxtLink>
          <button class="btn" title="Full backup with pictures, for importing again" @click="exportJson">
            Export JSON
          </button>
          <button class="btn" title="For Excel or Google Sheets (no pictures)" @click="exportCsv">
            Export CSV
          </button>
          <button class="btn btn--danger" @click="removeDeck">Delete deck</button>
        </div>
      </section>

      <section class="panel">
        <h2>Add a word</h2>
        <CardForm :busy="busy" @submit="add" />
        <p v-if="message" class="small muted">{{ message }}</p>
      </section>

      <section class="panel">
        <div class="hero--row">
          <h2>Cards ({{ cards?.length ?? 0 }})</h2>
          <input v-model="search" class="search" placeholder="Search…" />
        </div>
        <ul class="card-list">
          <li v-for="c in filtered" :key="c._id">
            <CardForm
              v-if="editing === c._id"
              :initial="c"
              submit-label="Save"
              @submit="(input) => save(c, input)"
              @cancel="editing = null"
            />
            <div v-else class="card-row">
              <div class="card-row__word">
                <img v-if="c.image" :src="c.image" alt="" class="thumb" />
                <div>
                <ArticleTag :article="c.article" />
                <b>{{ c.german }}</b>
                <span v-if="c.plural" class="muted small"> · {{ c.plural }}</span>
                <div class="muted">{{ c.meaning }}</div>
                </div>
              </div>
              <div class="card-row__meta">
                <span class="box" :title="`Box ${c.box} of 5`">
                  <i v-for="n in 5" :key="n" :class="{ on: n <= c.box }" />
                </span>
                <span class="small muted">{{ dueLabel(c) }}</span>
                <button class="btn btn--small" @click="editing = c._id">Edit</button>
                <button class="btn btn--small btn--danger" @click="remove(c)">Delete</button>
              </div>
            </div>
          </li>
        </ul>
      </section>
    </template>
  </div>
</template>
