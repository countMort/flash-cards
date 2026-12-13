interface AuthState {
  token: string
  username: string
}

const STORAGE_KEY = 'deutsch-karten-auth'

function load(): AuthState | null {
  if (!import.meta.client) return null
  try {
    return JSON.parse(localStorage.getItem(STORAGE_KEY) ?? 'null')
  } catch {
    return null
  }
}

/** The logged-in user, kept in localStorage so you stay logged in. */
export function useAuth() {
  const state = useState<AuthState | null>('auth', load)

  function setSession(token: string, username: string) {
    state.value = { token, username }
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state.value))
  }

  function logout() {
    state.value = null
    localStorage.removeItem(STORAGE_KEY)
    clearNuxtData()
    return navigateTo('/login')
  }

  return {
    user: computed(() => state.value),
    token: computed(() => state.value?.token ?? null),
    isLoggedIn: computed(() => !!state.value?.token),
    setSession,
    logout,
  }
}
