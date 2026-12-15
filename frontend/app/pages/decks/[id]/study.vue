<script setup lang="ts">
import type { Card, StudyMode } from '~/types'

const route = useRoute()
const id = route.params.id as string
const api = useApi()

const deckName = ref('')
const queue = ref<Card[]>([])
const flipped = ref(false)
/** Which side you see first: German, the meaning, or a mix of both. */
type Direction = 'german' | 'mixed' | 'meaning'
const direction = ref<Direction>('mixed')
/** In "mixed", about this share of cards asks for the German word instead. */
const MEANING_FIRST_SHARE = 0.3
const reverse = ref(false)
const loading = ref(true)
const mode = ref<StudyMode>(route.query.mode === 'difficult' ? 'difficult' : 'due')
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
  /** Older saves have `all` instead of `mode`. */
  mode?: StudyMode
  all?: boolean
  savedAt: number
}
const SESSION_TTL_MS = 12 * 60 * 60 * 1000
// Difficult-word sessions are kept apart from normal ones.
const storageKey = computed(
  () => `deutsch-karten:study:${user.value?.username}:${id}${mode.value === 'difficult' ? ':difficult' : ''}`,
)

function saveSession() {
  if (!queue.value.length) return clearSession()
  const data: SavedSession = {
    ids: queue.value.map((c) => c._id),
    size: sessionSize.value,
    known: stats.known,
    again: stats.again,
    seen: [...stats.seen],
    mode: mode.value,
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
  mode.value = saved.mode ?? (saved.all ? 'all' : mode.value)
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
  load(mode.value)
}

// Remember the direction choice too.
watch(direction, (v) => {
  localStorage.setItem('deutsch-karten:direction', v)
  pickSide()
})

const current = computed(() => queue.value[0])
/** Decides, each time a card comes up, which side it shows first. */
function pickSide() {
  reverse.value =
    direction.value === 'meaning' ||
    (direction.value === 'mixed' && Math.random() < MEANING_FIRST_SHARE)
}
watch(() => current.value && current.value._id + ':' + queue.value.length, pickSide)

const done = computed(() => !loading.value && sessionSize.value > 0 && !current.value)

async function load(m: StudyMode = mode.value) {
  loading.value = true
  resumed.value = false
  mode.value = m
  const [deck, cards] = await Promise.all([
    api.getDeck(id),
    api.studyQueue(id, { limit: 20, mode: m }),
  ])
  deckName.value = deck.name
  queue.value = m === 'due' ? cards : shuffle(cards)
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

/** The card you just answered, so you can jump to its edit page. */
const lastAnswered = ref<{ id: string; label: string; known: boolean } | null>(null)
/** Edit page link that comes back to this session afterwards. */
function editLink(cardId: string) {
  return { path: `/decks/${id}/cards/${cardId}`, query: { back: route.fullPath } }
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
  lastAnswered.value = { id: card._id, label: card.article ? `${card.article} ${card.german}` : card.german, known }
  saveSession()
  const saved = await api.reviewCard(card._id, known)
  syncCard(saved)
}

/** Updates every copy of a card in the queue (it can be in there twice). */
function syncCard(saved: Card) {
  queue.value = queue.value.map((c) => (c._id === saved._id ? { ...saved, mixedIn: c.mixedIn } : c))
}

const flagging = ref(false)
async function toggleDifficult() {
  const card = current.value
  if (!card || flagging.value) return
  flagging.value = true
  try {
    syncCard(await api.updateCard(card._id, { difficult: !card.difficult }))
  } finally {
    flagging.value = false
  }
}

/** "✓ 4 · ✗ 2" for the current card. */
const record = computed(() => {
  const c = current.value
  if (!c?.reviewCount) return 'New word'
  return `✓ ${c.correctCount} · ✗ ${c.wrongCount ?? c.reviewCount - c.correctCount}`
})

function onKey(e: KeyboardEvent) {
  if ((e.target as HTMLElement)?.tagName === 'INPUT') return
  if (e.code === 'Space') {
    e.preventDefault()
    flipped.value = !flipped.value
  } else if (e.key === 'f' || e.key === 'F') toggleDifficult()
  else if (e.key === 'ArrowRight' || e.key === '2') answer(true)
  else if (e.key === 'ArrowLeft' || e.key === '1') answer(false)
}

onMounted(async () => {
  const saved = localStorage.getItem('deutsch-karten:direction') as Direction | null
  const oldReverse = localStorage.getItem('deutsch-karten:reverse')
  direction.value =
    saved && ['german', 'mixed', 'meaning'].includes(saved)
      ? saved
      : oldReverse === '1'
        ? 'meaning'
        : 'mixed'
  if (!(await resume())) load(mode.value)
  window.addEventListener('keydown', onKey)
})
onBeforeUnmount(() => window.removeEventListener('keydown', onKey))
</script>

<template>
  <div class="study">
    <div class="hero hero--row">
      <div>
        <NuxtLink :to="`/decks/${id}`" class="muted small">← {{ deckName || 'Deck' }}</NuxtLink>
        <h1>{{ mode === 'difficult' ? 'Difficult words' : 'Study' }}</h1>
      </div>
      <label class="toggle">
        Show first
        <select v-model="direction" class="direction-select">
          <option value="german">German</option>
          <option value="mixed">Mixed (sometimes English)</option>
          <option value="meaning">English</option>
        </select>
      </label>
    </div>

    <p v-if="loading" class="muted">Loading…</p>

    <div v-else-if="!sessionSize && mode === 'difficult'" class="panel center">
      <h2>No difficult words yet</h2>
      <p class="muted">Flag a word with ⚑ while studying, or in the card list, to practise it here.</p>
      <button class="btn btn--primary" @click="load('due')">Study the deck</button>
    </div>

    <div v-else-if="!sessionSize" class="panel center">
      <h2>Nothing due right now 🎉</h2>
      <p class="muted">Come back later, or practise the whole deck anyway.</p>
      <button class="btn btn--primary" @click="load('all')">Practise all cards</button>
    </div>

    <div v-else-if="done" class="panel center">
      <h2>Session done!</h2>
      <p>
        {{ stats.seen.size }} cards reviewed · {{ stats.known }} known · {{ stats.again }}
        to repeat
      </p>
      <div class="actions center">
        <button class="btn btn--primary" @click="load(mode)">Another round</button>
        <NuxtLink to="/" class="btn">Back to decks</NuxtLink>
      </div>
      <p v-if="lastAnswered" class="last-answered small muted">
        Last: {{ lastAnswered.label }}
        <NuxtLink :to="editLink(lastAnswered.id)" class="btn btn--small">✎ Edit</NuxtLink>
      </p>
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

      <div class="study-meta">
        <span class="small muted" :title="'Your answers for this word'">{{ record }}</span>
        <span v-if="current.mixedIn" class="tag tag--review" title="You got this word wrong before">
          ↺ Review
        </span>
        <button
          class="btn btn--small flag-btn"
          :class="{ 'is-on': current.difficult }"
          :disabled="flagging"
          :aria-pressed="current.difficult"
          title="Flag as difficult (F)"
          @click="toggleDifficult"
        >
          ⚑ {{ current.difficult ? 'Difficult' : 'Mark difficult' }}
        </button>
        <NuxtLink v-if="flipped" :to="editLink(current._id)" class="btn btn--small" title="Edit this word">
          ✎ Edit
        </NuxtLink>
      </div>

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
      <p v-if="lastAnswered" class="last-answered small muted">
        Last: {{ lastAnswered.label }} {{ lastAnswered.known ? '✓' : '✗' }}
        <NuxtLink :to="editLink(lastAnswered.id)" class="btn btn--small">✎ Edit</NuxtLink>
      </p>
    </template>
  </div>
</template>
