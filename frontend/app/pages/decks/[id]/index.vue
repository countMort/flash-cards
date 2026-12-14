<script setup lang="ts">
import type { Card, CardInput } from '~/types'

const route = useRoute()
const id = route.params.id as string
const api = useApi()

const { data: deck, error } = await useAsyncData(`deck-${id}`, () => api.getDeck(id), {
  server: false,
})
const PAGE_SIZE = 30

// Cards load a page at a time as you scroll (see the sentinel below the list).
const cards = ref<Card[]>([])
const total = ref(0)
const page = ref(0)
const loadingMore = ref(false)
const listError = ref('')
const search = ref('')
const onlyDifficult = ref(false)
const difficultCount = ref(0)
const allLoaded = computed(() => page.value > 0 && cards.value.length >= total.value)
let requestId = 0

async function loadMore() {
  if (loadingMore.value || allLoaded.value) return
  loadingMore.value = true
  listError.value = ''
  const myRequest = requestId
  try {
    const res = await api.listCardsPage(id, {
      page: page.value + 1,
      limit: PAGE_SIZE,
      search: search.value.trim(),
      difficult: onlyDifficult.value,
    })
    if (myRequest !== requestId) return // a newer search started meanwhile
    cards.value.push(...res.items)
    total.value = res.total
    page.value = res.page
  } catch (e) {
    listError.value = apiError(e)
  } finally {
    if (myRequest === requestId) loadingMore.value = false
  }
}

function resetList() {
  requestId++
  cards.value = []
  total.value = 0
  page.value = 0
  loadingMore.value = false
  loadMore()
}

let searchTimer: ReturnType<typeof setTimeout> | undefined
watch(search, () => {
  clearTimeout(searchTimer)
  searchTimer = setTimeout(resetList, 300)
})
watch(onlyDifficult, resetList)

async function countDifficult() {
  const res = await api.listCardsPage(id, { page: 1, limit: 1, difficult: true }).catch(() => null)
  difficultCount.value = res?.total ?? 0
}

const sentinel = ref<HTMLElement>()
let observer: IntersectionObserver | undefined
onMounted(() => {
  loadMore()
  countDifficult()
  imageGen.checkEnabled()
  observer = new IntersectionObserver(
    (entries) => {
      if (entries.some((e) => e.isIntersecting)) loadMore()
    },
    { rootMargin: '400px' },
  )
  watch(sentinel, (el, prev) => {
    if (prev) observer?.unobserve(prev)
    if (el) observer?.observe(el)
  }, { immediate: true })
})
onBeforeUnmount(() => {
  observer?.disconnect()
  clearTimeout(searchTimer)
})

const busy = ref(false)
const message = ref('')
const editing = ref<string | null>(null)

async function add(input: CardInput) {
  busy.value = true
  message.value = ''
  try {
    const c = await api.createCard(id, input)
    message.value = `Added “${c.article ? c.article + ' ' : ''}${c.german}”.`
    total.value++
    // New cards sort last, so only show it now if the end of the list is loaded.
    if (cards.value.length === total.value - 1 && !search.value.trim()) cards.value.push(c)
  } catch (e) {
    message.value = apiError(e)
  } finally {
    busy.value = false
  }
}

async function save(card: Card, input: CardInput) {
  replaceCard(await api.updateCard(card._id, input))
  editing.value = null
}

function replaceCard(updated: Card) {
  const i = cards.value.findIndex((c) => c._id === updated._id)
  if (i >= 0) cards.value[i] = updated
}

async function toggleDifficult(card: Card) {
  const updated = await api.updateCard(card._id, { difficult: !card.difficult })
  difficultCount.value += updated.difficult ? 1 : -1
  if (onlyDifficult.value && !updated.difficult) {
    cards.value = cards.value.filter((c) => c._id !== card._id)
    total.value--
  } else replaceCard(updated)
}

const imageGen = useImageGen()
const imagesRunning = computed(() => !!imageGen.job.value?.running)

async function generateMissing() {
  const missing = await api.listCards(id).then((all) => all.filter((c) => !c.image).length)
  if (!missing) {
    alert('Every card in this deck already has a picture.')
    return
  }
  const ok = confirm(
    `Draw AI pictures for ${missing} card${missing === 1 ? '' : 's'} without one? ` +
      'Each picture counts against your Gemini quota. You can stop at any time.',
  )
  if (ok) imageGen.fillMissing(id, deck.value?.name ?? 'deck', replaceCard)
}

function record(c: Card) {
  if (!c.reviewCount) return ''
  return `✓ ${c.correctCount} ✗ ${c.wrongCount ?? c.reviewCount - c.correctCount}`
}

async function remove(card: Card) {
  if (!confirm(`Delete “${card.german}”?`)) return
  await api.deleteCard(card._id)
  cards.value = cards.value.filter((c) => c._id !== card._id)
  total.value--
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

async function exportCsv() {
  const data = await api.exportDeck(id)
  downloadFile(`${safeFilename(data.deck.name)}.csv`, cardsToCsv(data.cards as Card[]), 'text/csv')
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
          <NuxtLink
            :to="{ path: `/decks/${id}/study`, query: { mode: 'difficult' } }"
            class="btn"
            :class="{ 'is-disabled': !difficultCount }"
            title="Practise only the words you flagged as difficult"
          >
            ⚑ Difficult ({{ difficultCount }})
          </NuxtLink>
          <button
            v-if="imageGen.enabled.value"
            class="btn"
            :disabled="imagesRunning"
            title="Draw AI pictures for cards that have none"
            @click="generateMissing"
          >
            ✨ Pictures for missing
          </button>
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
          <h2>Cards ({{ total }})</h2>
          <div class="list-tools">
            <label class="toggle small">
              <input v-model="onlyDifficult" type="checkbox" />
              Difficult only
            </label>
            <input v-model="search" class="search" placeholder="Search…" />
          </div>
        </div>
        <ul class="card-list">
          <li v-for="c in cards" :key="c._id">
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
                <span v-if="record(c)" class="small muted" title="Right and wrong answers">{{ record(c) }}</span>
                <button
                  class="btn btn--small flag-btn"
                  :class="{ 'is-on': c.difficult }"
                  :aria-pressed="c.difficult"
                  :title="c.difficult ? 'Unflag as difficult' : 'Flag as difficult'"
                  @click="toggleDifficult(c)"
                >
                  ⚑
                </button>
                <button class="btn btn--small" @click="editing = c._id">Edit</button>
                <button class="btn btn--small btn--danger" @click="remove(c)">Delete</button>
              </div>
            </div>
          </li>
        </ul>
        <div ref="sentinel" class="list-status small muted">
          <span v-if="listError" class="error">
            {{ listError }} <button class="btn btn--small" @click="loadMore">Retry</button>
          </span>
          <span v-else-if="loadingMore">Loading…</span>
          <span v-else-if="page > 0 && !total">{{ search.trim() ? 'No matching cards.' : 'No cards yet.' }}</span>
          <span v-else-if="allLoaded && total > PAGE_SIZE">All {{ total }} cards shown.</span>
          <button v-else-if="!allLoaded && page > 0" class="btn btn--small" @click="loadMore">
            Show more ({{ cards.length }} of {{ total }})
          </button>
        </div>
      </section>
    </template>
  </div>
</template>
