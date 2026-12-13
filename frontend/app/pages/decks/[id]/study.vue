<script setup lang="ts">
import type { Card } from '~/types'

const route = useRoute()
const id = route.params.id as string
const api = useApi()

const deckName = ref('')
const queue = ref<Card[]>([])
const flipped = ref(false)
const reverse = ref(false)
const loading = ref(true)
const practiseAll = ref(false)
const stats = reactive({ known: 0, again: 0, seen: new Set<string>() })
const sessionSize = ref(0)

const resumed = ref(false)
const { user } = useAuth()

// ---- Keep the session across page refreshes (per user and deck, for 12 hours)
interface SavedSession {
  ids: string[]
  size: number
  known: number
  again: number
  seen: string[]
  all: boolean
  savedAt: number
}
const SESSION_TTL_MS = 12 * 60 * 60 * 1000
const storageKey = computed(() => `deutsch-karten:study:${user.value?.username}:${id}`)

function saveSession() {
  if (!queue.value.length) return clearSession()
  const data: SavedSession = {
    ids: queue.value.map((c) => c._id),
    size: sessionSize.value,
    known: stats.known,
    again: stats.again,
    seen: [...stats.seen],
    all: practiseAll.value,
    savedAt: Date.now(),
  }
  localStorage.setItem(storageKey.value, JSON.stringify(data))
}

function clearSession() {
  localStorage.removeItem(storageKey.value)
}

function readSession(): SavedSession | null {
  try {
    const data = JSON.parse(localStorage.getItem(storageKey.value) ?? 'null') as SavedSession | null
    if (!data?.ids?.length || Date.now() - data.savedAt > SESSION_TTL_MS) return null
    return data
  } catch {
    return null
  }
}

/** Picks up an unfinished session. Returns false if there was nothing to resume. */
async function resume(): Promise<boolean> {
  const saved = readSession()
  if (!saved) return false
  const [deck, cards] = await Promise.all([
    api.getDeck(id),
    api.cardsByIds(id, [...new Set(saved.ids)]),
  ])
  const byId = new Map(cards.map((c) => [c._id, c]))
  const restored = saved.ids.map((cid) => byId.get(cid)).filter((c): c is Card => !!c)
  if (!restored.length) {
    clearSession()
    return false
  }
  deckName.value = deck.name
  queue.value = restored
  sessionSize.value = saved.size
  practiseAll.value = saved.all
  stats.known = saved.known
  stats.again = saved.again
  stats.seen = new Set(saved.seen)
  flipped.value = false
  resumed.value = true
  loading.value = false
  return true
}

function startOver() {
  clearSession()
  load(practiseAll.value)
}

// Remember the "Show meaning first" choice too.
watch(reverse, (v) => localStorage.setItem('deutsch-karten:reverse', v ? '1' : '0'))

const current = computed(() => queue.value[0])
const done = computed(() => !loading.value && sessionSize.value > 0 && !current.value)

async function load(all = false) {
  loading.value = true
  resumed.value = false
  practiseAll.value = all
  const [deck, cards] = await Promise.all([
    api.getDeck(id),
    api.studyQueue(id, { limit: 20, all }),
  ])
  deckName.value = deck.name
  queue.value = all ? shuffle(cards) : cards
  sessionSize.value = cards.length
  stats.known = 0
  stats.again = 0
  stats.seen = new Set()
  flipped.value = false
  loading.value = false
  saveSession()
}

function shuffle<T>(arr: T[]) {
  const a = [...arr]
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1))
    ;[a[i], a[j]] = [a[j]!, a[i]!]
  }
  return a
}

async function answer(known: boolean) {
  const card = current.value
  if (!card || !flipped.value) return
  flipped.value = false
  queue.value.shift()
  if (known) stats.known++
  else {
    stats.again++
    // See it again later in this session.
    queue.value.splice(Math.min(3, queue.value.length), 0, card)
  }
  stats.seen.add(card._id)
  saveSession()
  await api.reviewCard(card._id, known)
}

function onKey(e: KeyboardEvent) {
  if ((e.target as HTMLElement)?.tagName === 'INPUT') return
  if (e.code === 'Space') {
    e.preventDefault()
    flipped.value = !flipped.value
  } else if (e.key === 'ArrowRight' || e.key === '2') answer(true)
  else if (e.key === 'ArrowLeft' || e.key === '1') answer(false)
}

onMounted(async () => {
  reverse.value = localStorage.getItem('deutsch-karten:reverse') === '1'
  if (!(await resume())) load()
  window.addEventListener('keydown', onKey)
})
onBeforeUnmount(() => window.removeEventListener('keydown', onKey))
</script>

<template>
  <div class="study">
    <div class="hero hero--row">
      <div>
        <NuxtLink :to="`/decks/${id}`" class="muted small">← {{ deckName || 'Deck' }}</NuxtLink>
        <h1>Study</h1>
      </div>
      <label class="toggle">
        <input v-model="reverse" type="checkbox" />
        Show meaning first
      </label>
    </div>

    <p v-if="loading" class="muted">Loading…</p>

    <div v-else-if="!sessionSize" class="panel center">
      <h2>Nothing due right now 🎉</h2>
      <p class="muted">Come back later, or practise the whole deck anyway.</p>
      <button class="btn btn--primary" @click="load(true)">Practise all cards</button>
    </div>

    <div v-else-if="done" class="panel center">
      <h2>Session done!</h2>
      <p>
        {{ stats.seen.size }} cards reviewed · {{ stats.known }} known · {{ stats.again }}
        to repeat
      </p>
      <div class="actions center">
        <button class="btn btn--primary" @click="load(practiseAll)">Another round</button>
        <NuxtLink to="/" class="btn">Back to decks</NuxtLink>
      </div>
    </div>

    <template v-else-if="current">
      <div class="progress">
        <div
          class="progress__bar"
          :style="{ width: `${(stats.seen.size / sessionSize) * 100}%` }"
        />
      </div>
      <p class="small muted center">{{ queue.length }} left in this session</p>
      <p v-if="resumed" class="resume-note small muted">
        Picked up where you left off.
        <button class="btn btn--small" @click="startOver">Start over</button>
      </p>

      <FlipCard
        :key="current._id + queue.length"
        :card="current"
        :flipped="flipped"
        :reverse="reverse"
        @flip="flipped = !flipped"
      />

      <div class="answer">
        <button class="btn btn--again" :disabled="!flipped" @click="answer(false)">
          ✗ Didn't know <kbd>←</kbd>
        </button>
        <button class="btn btn--known" :disabled="!flipped" @click="answer(true)">
          ✓ Knew it <kbd>→</kbd>
        </button>
      </div>
    </template>
  </div>
</template>
