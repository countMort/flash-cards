<script setup lang="ts">
const api = useApi()
const auth = useAuth()

const username = ref('')
const password = ref('')
const error = ref('')
const busy = ref(false)

async function submit(mode: 'login' | 'register') {
  error.value = ''
  busy.value = true
  try {
    const res =
      mode === 'login'
        ? await api.login(username.value, password.value)
        : await api.register(username.value, password.value)
    auth.setSession(res.token, res.user.username)
    await navigateTo('/')
  } catch (e) {
    error.value = apiError(e)
  } finally {
    busy.value = false
  }
}
</script>

<template>
  <div class="login">
    <form class="panel" @submit.prevent="submit('login')">
      <h1>Willkommen!</h1>
      <p class="muted">Log in, or pick a username and password to create your own account.</p>
      <label class="field">
        <span>Username</span>
        <input v-model="username" required minlength="3" maxlength="32" autocomplete="username" autofocus />
      </label>
      <label class="field">
        <span>Password</span>
        <input
          v-model="password"
          type="password"
          required
          minlength="6"
          autocomplete="current-password"
        />
      </label>
      <p v-if="error" class="error">{{ error }}</p>
      <div class="actions">
        <button class="btn btn--primary" type="submit" :disabled="busy">Log in</button>
        <button class="btn" type="button" :disabled="busy" @click="submit('register')">
          Create account
        </button>
      </div>
      <p class="small muted">New accounts start with a deck of 32 everyday words.</p>
    </form>
  </div>
</template>
