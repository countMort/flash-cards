import type { AiField, AiProvider, Card, Profile } from '~/types'
import type { AiWord } from './useApi'

interface BatchJob {
  deckId: string
  deckName: string
  total: number
  done: number
  failed: number
  lastError: string
  running: boolean
}

// Lives outside components so a batch keeps going while you move between pages.
const profile = ref<Profile | null>(null)
let profileFor: string | undefined
let loading: Promise<Profile | null> | null = null
const job = ref<BatchJob | null>(null)
let abort: AbortController | null = null

/** AI help for cards (pictures and text), with each user's own AI and key. */
export function useImageGen() {
  const api = useApi()
  const { user } = useAuth()

  /** Loads the profile once per signed-in user. */
  async function checkEnabled(force = false) {
    if (profileFor !== user.value?.username) {
      profile.value = null
      loading = null
    }
    if (profile.value && !force) return profile.value.imageGeneration
    profileFor = user.value?.username
    loading ??= api.profile().catch(() => null)
    const p = await loading
    loading = null
    if (profileFor === user.value?.username) profile.value = p
    return !!p?.imageGeneration
  }

  function setProfile(p: Profile) {
    profile.value = p
    profileFor = user.value?.username
  }

  const enabled = computed(() => !!profile.value?.imageGeneration)
  /** The AIs this user has a key for, the profile's choice first. */
  const providers = computed<{ id: AiProvider; label: string }[]>(() => {
    const p = profile.value
    if (!p) return []
    const ids = (Object.keys(p.providers) as AiProvider[]).filter((id) => p.aiKeys[id])
    ids.sort((a, b) => (a === p.aiProvider ? -1 : b === p.aiProvider ? 1 : 0))
    return ids.map((id) => ({ id, label: p.providers[id].label }))
  })

  /** Only what the API reads; the first example is the default context sentence. */
  function wordOf(word: AiWord, provider?: AiProvider): AiWord {
    const first = word.examples?.find((e) => e.text.trim())
    return {
      german: word.german,
      article: word.article,
      wordType: word.wordType,
      meaning: word.meaning,
      example: word.example ?? first?.text,
      exampleTranslation: word.exampleTranslation ?? (word.example === undefined ? first?.translation : undefined),
      otherExamples: word.otherExamples,
      plural: word.plural,
      provider,
    }
  }

  /** Makes one picture. AI pictures are SVG; others are shrunk for storage. */
  async function generate(word: AiWord, signal?: AbortSignal, provider?: AiProvider) {
    const { image } = await api.generateImage(wordOf(word, provider), signal)
    return shrinkDataUrl(image)
  }

  /** Writes text fields (example, translation, plural…) for a word. */
  function generateFields(word: AiWord, fields: AiField[], provider?: AiProvider) {
    return api.generateFields(wordOf(word, provider), fields)
  }

  /**
   * Draws pictures for every card in the deck that has none, two at a time,
   * saving each one as it arrives. Stopping or leaving the site keeps the
   * pictures made so far; running it again picks up the rest.
   */
  async function fillMissing(deckId: string, deckName: string, onCard?: (c: Card) => void) {
    if (job.value?.running) return
    const cards = (await api.listCards(deckId)).filter((c) => !c.image)
    job.value = { deckId, deckName, total: cards.length, done: 0, failed: 0, lastError: '', running: true }
    abort = new AbortController()
    const signal = abort.signal
    const j = job.value
    let next = 0
    let failedInARow = 0
    async function worker() {
      while (next < cards.length && !signal.aborted) {
        const card = cards[next++]!
        try {
          const image = await generate(card, signal)
          const saved = await api.updateCard(card._id, { image })
          onCard?.(saved)
          failedInARow = 0
        } catch (e) {
          if (signal.aborted) return
          j.failed++
          j.lastError = apiError(e)
          // Something is wrong (quota, key, outage): don't burn through the deck.
          if (++failedInARow >= 4) abort?.abort()
        }
        j.done++
      }
    }
    await Promise.all([worker(), worker()])
    j.running = false
    if (abort === null || abort.signal === signal) abort = null
  }

  function stop() {
    abort?.abort()
    if (job.value) job.value.running = false
  }

  return { profile, enabled, providers, job, checkEnabled, setProfile, generate, generateFields, fillMissing, stop }
}
