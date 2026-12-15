<script setup lang="ts">
const { user, logout } = useAuth()
// Offered by Chrome, Edge and Android when the app can be installed.
const { $pwa } = useNuxtApp()
const canInstall = computed(() => !!$pwa?.showInstallPrompt && !$pwa?.isPWAInstalled)
</script>

<template>
  <div class="shell">
    <header class="topbar">
      <NuxtLink to="/" class="brand">
        <span class="flag" aria-hidden="true"><i /><i /><i /></span>
        Deutsch Karten
      </NuxtLink>
      <button v-if="canInstall" class="btn btn--small install-btn" title="Install Deutsch Karten as an app" @click="$pwa?.install()">
        ⤓ Install app
      </button>
      <div v-if="user" class="topbar__user">
        <NuxtLink to="/profile" class="muted small user-link" title="Your profile and AI keys">{{ user.username }}</NuxtLink>
        <button class="btn btn--small" @click="logout()">Log out</button>
      </div>
    </header>
    <main class="container">
      <ImageJobBanner />
      <NuxtPage />
    </main>
  </div>
</template>
