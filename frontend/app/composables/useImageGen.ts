import type { Card, CardInput } from '~/types'

type Word = Pick<CardInput, 'german' | 'article' | 'wordType' | 'meaning' | 'example'>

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
const enabled = ref<boolean | null>(null)
const job = ref<BatchJob | null>(null)
let abort: AbortController | null = null

/** AI pictures for cards (Gemini, via the API). */
export function useImageGen() {
  const api = useApi()

  async function checkEnabled() {
    if (enabled.value === null) {
      enabled.value = await api
        .features()
        .then((f) => f.imageGeneration)
        .catch(() => false)
    }
    return enabled.value
  }

  /** Makes one picture and shrinks it for storage. */
  async function generate(word: Word, signal?: AbortSignal) {
    const { image } = await api.generateImage(
      {
        german: word.german,
        article: word.article,
        wordType: word.wordType,
        meaning: word.meaning,
        example: word.example,
      },
      signal,
    )
    return shrinkDataUrl(image)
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

  return { enabled, job, checkEnabled, generate, fillMissing, stop }
}
