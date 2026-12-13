import type { Card, CardInput, CardPage, Deck, DeckExport, DeckSummary } from '~/types'

interface Session {
  token: string
  user: { id: string; username: string }
}

/** Thin wrapper around the NestJS API. Sends the login token with every call. */
export function useApi() {
  const { apiBase } = useRuntimeConfig().public
  const auth = useAuth()
  const api = $fetch.create({
    baseURL: apiBase as string,
    onRequest({ options }) {
      if (auth.token.value) {
        options.headers.set('Authorization', `Bearer ${auth.token.value}`)
      }
    },
    onResponseError({ response, request }) {
      if (response.status === 401 && !String(request).includes('/auth/')) auth.logout()
    },
  })

  return {
    register: (username: string, password: string) =>
      api<Session>('/auth/register', { method: 'POST', body: { username, password } }),
    login: (username: string, password: string) =>
      api<Session>('/auth/login', { method: 'POST', body: { username, password } }),

    listDecks: () => api<DeckSummary[]>('/decks'),
    getDeck: (id: string) => api<Deck>(`/decks/${id}`),
    createDeck: (body: { name: string; description?: string }) =>
      api<Deck>('/decks', { method: 'POST', body }),
    updateDeck: (id: string, body: { name?: string; description?: string }) =>
      api<Deck>(`/decks/${id}`, { method: 'PATCH', body }),
    deleteDeck: (id: string) => api(`/decks/${id}`, { method: 'DELETE' }),
    exportDeck: (id: string) => api<DeckExport>(`/decks/${id}/export`),
    importDeck: (body: DeckExport) =>
      api<{ _id: string; name: string; imported: number }>('/decks/import', {
        method: 'POST',
        body,
      }),

    listCards: (deckId: string) => api<Card[]>(`/decks/${deckId}/cards`),
    listCardsPage: (deckId: string, opts: { page: number; limit: number; search?: string }) =>
      api<CardPage>(`/decks/${deckId}/cards`, {
        query: { page: opts.page, limit: opts.limit, search: opts.search || undefined },
      }),
    cardsByIds: (deckId: string, ids: string[]) =>
      api<Card[]>(`/decks/${deckId}/cards`, { query: { ids: ids.join(',') } }),
    studyQueue: (deckId: string, opts: { limit?: number; all?: boolean } = {}) =>
      api<Card[]>(`/decks/${deckId}/study`, {
        query: { limit: opts.limit ?? 20, all: opts.all ?? false },
      }),
    createCard: (deckId: string, body: CardInput) =>
      api<Card>(`/decks/${deckId}/cards`, { method: 'POST', body }),
    updateCard: (id: string, body: Partial<CardInput>) =>
      api<Card>(`/cards/${id}`, { method: 'PATCH', body }),
    deleteCard: (id: string) => api(`/cards/${id}`, { method: 'DELETE' }),
    reviewCard: (id: string, known: boolean) =>
      api<Card>(`/cards/${id}/review`, { method: 'POST', body: { known } }),
  }
}

/** Reads the message out of a failed API call. */
export function apiError(e: unknown): string {
  const data = (e as { data?: { message?: string | string[] } })?.data
  const msg = data?.message
  if (Array.isArray(msg)) return msg.join(', ')
  return msg ?? (e as Error)?.message ?? 'Something went wrong'
}
