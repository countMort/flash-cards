<script setup lang="ts">
import type { AiProvider, Profile } from '~/types'

const api = useApi()
const ai = useImageGen()

const profile = ref<Profile | null>(null)
const error = ref('')
const message = ref('')
const saving = ref(false)

const provider = ref<AiProvider>('gemini')
/** "" means the provider's default; CUSTOM shows a text box. */
const CUSTOM = '__custom__'
const modelChoice = ref('')
const customModel = ref('')
/** New keys typed in this visit, per provider. */
const newKeys = reactive<Record<AiProvider, string>>({ gemini: '', openai: '', anthropic: '' })

const providerIds = computed(() => (profile.value ? (Object.keys(profile.value.providers) as AiProvider[]) : []))
const models = computed(() => profile.value?.providers[provider.value].models ?? [])

function apply(p: Profile) {
  profile.value = p
  ai.setProfile(p)
  provider.value = p.aiProvider
  const known = p.providers[p.aiProvider].models.includes(p.aiModel)
  modelChoice.value = !p.aiModel ? '' : known ? p.aiModel : CUSTOM
  customModel.value = known ? '' : p.aiModel
}

onMounted(async () => {
  try {
    apply(await api.profile())
  } catch (e) {
    error.value = apiError(e)
  }
})

// A model only makes sense for its own provider.
watch(provider, (p, old) => {
  if (old && profile.value && p !== profile.value.aiProvider) {
    modelChoice.value = ''
    customModel.value = ''
  }
})

async function save(extraKeys: Partial<Record<AiProvider, string>> = {}) {
  saving.value = true
  error.value = ''
  message.value = ''
  try {
    const aiKeys: Partial<Record<AiProvider, string>> = { ...extraKeys }
    for (const id of providerIds.value) if (newKeys[id].trim()) aiKeys[id] = newKeys[id].trim()
    const aiModel = modelChoice.value === CUSTOM ? customModel.value.trim() : modelChoice.value
    apply(await api.updateProfile({ aiProvider: provider.value, aiModel, aiKeys }))
    for (const id of providerIds.value) newKeys[id] = ''
    message.value = 'Saved.'
  } catch (e) {
    error.value = apiError(e)
  } finally {
    saving.value = false
  }
}

function removeKey(id: AiProvider) {
  if (confirm(`Remove your ${profile.value?.providers[id].label} key?`)) save({ [id]: '' })
}

// Try the saved settings by drawing one picture.
const testing = ref(false)
const testImage = ref('')
async function test() {
  testing.value = true
  testImage.value = ''
  error.value = ''
  try {
    testImage.value = await ai.generate({ german: 'Hund', article: 'der', wordType: 'noun', meaning: 'dog', example: '' })
  } catch (e) {
    error.value = apiError(e)
  } finally {
    testing.value = false
  }
}
</script>

<template>
  <div>
    <section class="hero">
      <NuxtLink to="/" class="muted small">← All decks</NuxtLink>
      <h1>Your profile</h1>
      <p v-if="profile" class="muted">Signed in as <b>{{ profile.username }}</b></p>
    </section>

    <p v-if="!profile && !error" class="muted">Loading…</p>

    <form v-if="profile" class="panel profile-form" @submit.prevent="save()">
      <h2>AI helper</h2>
      <p class="muted small">
        Pictures, example sentences and other fields are written by an AI of your choice, using
        your own API key. Your keys are stored encrypted and are never shown again in full.
      </p>

      <div class="row">
        <label class="field grow">
          <span>Default AI</span>
          <select v-model="provider">
            <option v-for="id in providerIds" :key="id" :value="id">
              {{ profile.providers[id].label }}{{ profile.aiKeys[id] ? '' : ' (no key yet)' }}
            </option>
          </select>
        </label>
        <label class="field grow">
          <span>Model</span>
          <select v-model="modelChoice">
            <option value="">Default ({{ models[0] }})</option>
            <option v-for="m in models.slice(1)" :key="m" :value="m">{{ m }}</option>
            <option :value="CUSTOM">Other…</option>
          </select>
        </label>
        <label v-if="modelChoice === CUSTOM" class="field grow">
          <span>Model id</span>
          <input v-model="customModel" placeholder="e.g. gemini-3.8-flash" />
        </label>
      </div>

      <h3>API keys</h3>
      <div v-for="id in providerIds" :key="id" class="key-row">
        <label class="field grow">
          <span>
            {{ profile.providers[id].label }}
            <template v-if="profile.aiKeys[id]"> · saved <code>{{ profile.aiKeys[id] }}</code></template>
          </span>
          <input
            v-model="newKeys[id]"
            type="password"
            autocomplete="off"
            :placeholder="profile.aiKeys[id] ? 'Paste a new key to replace it' : 'Paste your API key'"
          />
          <span class="small muted">{{ profile.providers[id].keyHint }}</span>
        </label>
        <button v-if="profile.aiKeys[id]" type="button" class="btn btn--small btn--danger" @click="removeKey(id)">
          Remove
        </button>
      </div>

      <p v-if="error" class="error">{{ error }}</p>
      <p v-if="message" class="small">{{ message }}</p>
      <div class="actions">
        <button class="btn btn--primary" type="submit" :disabled="saving">
          <span v-if="saving" class="spinner" aria-hidden="true" />
          Save
        </button>
        <button type="button" class="btn" :disabled="testing || !profile.imageGeneration" @click="test">
          <span v-if="testing" class="spinner" aria-hidden="true" />
          Test: draw “der Hund”
        </button>
      </div>
      <img v-if="testImage" :src="testImage" alt="Test picture" class="profile-test" />
    </form>
  </div>
</template>
