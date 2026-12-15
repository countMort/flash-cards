export type Article = 'der' | 'die' | 'das'
export type WordType = 'noun' | 'verb' | 'adjective' | 'adverb' | 'phrase' | 'other'

export interface DeckSummary {
  _id: string
  name: string
  description: string
  totalCards: number
  dueCards: number
  learnedCards: number
  difficultCards: number
}

export interface Deck {
  _id: string
  name: string
  description: string
}

export interface CardExample {
  /** The German sentence. */
  text: string
  translation: string
}

export const MAX_EXAMPLES = 3

export interface CardInput {
  german: string
  article: Article | null
  plural: string
  wordType: WordType
  meaning: string
  /** Up to MAX_EXAMPLES sentences, each with its English translation. */
  examples: CardExample[]
  /** data: URL or http(s) link; empty for none */
  image: string
}

export interface Card extends CardInput {
  _id: string
  deck: string
  box: number
  dueAt: string
  lastReviewedAt: string | null
  reviewCount: number
  correctCount: number
  wrongCount: number
  /** Recent answers, newest last. */
  results: { at: string; known: boolean }[]
  difficult: boolean
  /** Set on study cards picked because you got them wrong before. */
  mixedIn?: boolean
}

export type StudyMode = 'due' | 'all' | 'difficult'

export const WORD_TYPES: WordType[] = ['noun', 'verb', 'adjective', 'adverb', 'phrase', 'other']
export const ARTICLES: Article[] = ['der', 'die', 'das']

export interface DeckExport {
  format: 'deutsch-karten-deck'
  version: number
  exportedAt?: string
  deck: { name: string; description: string }
  cards: Partial<CardInput>[]
}

export interface CardPage {
  items: Card[]
  total: number
  page: number
  limit: number
}

export type AiProvider = 'gemini' | 'openai' | 'anthropic'
/**
 * `example` writes one new sentence (with `exampleTranslation`), `exampleTranslation`
 * translates the sentence sent as `example`, `examples` writes a set of three.
 */
export type AiField = 'article' | 'plural' | 'wordType' | 'meaning' | 'example' | 'exampleTranslation' | 'examples'

/** What the AI wrote, for the fields that were asked for. */
export interface GeneratedFields {
  article?: Article | null
  plural?: string
  wordType?: WordType
  meaning?: string
  example?: string
  exampleTranslation?: string
  examples?: CardExample[]
}

export interface ProviderInfo {
  label: string
  keyHint: string
  models: readonly string[]
}

export interface Profile {
  username: string
  createdAt?: string
  aiProvider: AiProvider
  aiModel: string
  /** Masked keys, or null when none is saved. */
  aiKeys: Record<AiProvider, string | null>
  imageGeneration: boolean
  providers: Record<AiProvider, ProviderInfo>
}

export interface ProfileUpdate {
  aiProvider?: AiProvider
  aiModel?: string
  /** A new key, or "" to remove it. */
  aiKeys?: Partial<Record<AiProvider, string>>
}
