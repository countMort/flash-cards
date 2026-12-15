<script setup lang="ts">
import type { Card, CardInput } from '~/types'

const route = useRoute()
const deckId = route.params.id as string
const cardId = route.params.cardId as string
const api = useApi()
/** Where to go after saving: back to a study session, or to the deck. */
const back = computed(() => {
  const b = route.query.back
  return typeof b === 'string' && b.startsWith(`/decks/${deckId}`) ? b : `/decks/${deckId}`
})

const card = ref<Card | null>(null)
const deckName = ref('')
const error = ref('')
const busy = ref(false)
const saved = ref(false)

onMounted(async () => {
  try {
    const [deck, cards] = await Promise.all([api.getDeck(deckId), api.cardsByIds(deckId, [cardId])])
    deckName.value = deck.name
    card.value = cards[0] ?? null
    if (!card.value) error.value = 'Card not found.'
  } catch (e) {
    error.value = apiError(e)
  }
})

async function save(input: CardInput) {
  if (!card.value) return
  busy.value = true
  error.value = ''
  try {
    card.value = await api.updateCard(card.value._id, input)
    saved.value = true
    await navigateTo(back.value)
  } catch (e) {
    error.value = apiError(e)
  } finally {
    busy.value = false
  }
}

async function remove() {
  if (!card.value || !confirm(`Delete “${card.value.german}”?`)) return
  await api.deleteCard(card.value._id)
  await navigateTo(back.value)
}

async function toggleDifficult() {
  if (!card.value) return
  const updated = await api.updateCard(card.value._id, { difficult: !card.value.difficult })
  card.value = { ...card.value, difficult: updated.difficult }
}

const record = computed(() => {
  const c = card.value
  if (!c?.reviewCount) return 'Not studied yet'
  const wrong = c.wrongCount ?? c.reviewCount - c.correctCount
  return `${c.reviewCount} answers: ✓ ${c.correctCount} · ✗ ${wrong} (${Math.round((wrong / c.reviewCount) * 100)}% wrong)`
})
</script>

<template>
  <div>
    <section class="hero hero--row">
      <div>
        <NuxtLink :to="back" class="muted small">← {{ back.includes('/study') ? 'Back to studying' : deckName || 'Deck' }}</NuxtLink>
        <h1>Edit word</h1>
        <p v-if="card" class="muted small">{{ record }}</p>
      </div>
      <div v-if="card" class="actions">
        <button
          class="btn flag-btn"
          :class="{ 'is-on': card.difficult }"
          :aria-pressed="card.difficult"
          @click="toggleDifficult"
        >
          ⚑ {{ card.difficult ? 'Difficult' : 'Mark difficult' }}
        </button>
        <button class="btn btn--danger" @click="remove">Delete</button>
      </div>
    </section>

    <p v-if="error" class="error">{{ error }}</p>
    <p v-else-if="!card" class="muted">Loading…</p>

    <section v-if="card" class="panel">
      <CardForm
        :key="card._id"
        :initial="card"
        submit-label="Save"
        :busy="busy"
        @submit="save"
        @cancel="navigateTo(back)"
      />
    </section>
  </div>
</template>
