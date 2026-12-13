/**
 * The free Render API sleeps after ~15 minutes idle and needs ~50s to start.
 * Ping it as soon as the page loads so it is warming up while the user
 * types their login. Fire-and-forget: the answer (a 401) doesn't matter.
 */
export default defineNuxtPlugin(() => {
  const { apiBase } = useRuntimeConfig().public
  fetch(`${apiBase}/auth/me`, { cache: 'no-store' }).catch(() => {})
})
