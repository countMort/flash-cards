<script setup lang="ts">
const { user, logout } = useAuth()
</script>

<template>
  <div class="shell">
    <header class="topbar">
      <NuxtLink to="/" class="brand">
        <span class="flag" aria-hidden="true"><i /><i /><i /></span>
        Deutsch Karten
      </NuxtLink>
      <div v-if="user" class="topbar__user">
        <span class="muted small">{{ user.username }}</span>
        <button class="btn btn--small" @click="logout()">Log out</button>
      </div>
    </header>
    <main class="container">
      <ImageJobBanner />
      <NuxtPage />
    </main>
  </div>
</template>
