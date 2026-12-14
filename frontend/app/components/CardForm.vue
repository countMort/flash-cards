<script setup lang="ts">
import { ARTICLES, WORD_TYPES, type CardInput } from '~/types'

const props = defineProps<{ initial?: Partial<CardInput>; submitLabel?: string; busy?: boolean }>()
const emit = defineEmits<{ submit: [CardInput]; cancel: [] }>()

const blank = (): CardInput => ({
  german: '',
  article: null,
  plural: '',
  wordType: 'noun',
  meaning: '',
  example: '',
  exampleTranslation: '',
  image: '',
})

const form = reactive<CardInput>({ ...blank(), ...props.initial })
const isNoun = computed(() => form.wordType === 'noun')

// Typing "der Hund" fills in the article for you.
watch(
  () => form.german,
  (v) => {
    const m = /^(der|die|das)\s+(.+)$/i.exec(v.trim())
    if (m && isNoun.value) {
      form.article = m[1]!.toLowerCase() as CardInput['article']
      form.german = m[2]!
    }
  },
)

const imageError = ref('')
const fileInput = ref<HTMLInputElement>()

async function pickImage(e: Event) {
  const file = (e.target as HTMLInputElement).files?.[0]
  imageError.value = ''
  if (!file) return
  try {
    form.image = await imageFileToDataUrl(file)
  } catch (err) {
    imageError.value = (err as Error).message
  } finally {
    if (fileInput.value) fileInput.value.value = ''
  }
}

const imageGen = useImageGen()
onMounted(() => imageGen.checkEnabled())
const generating = ref(false)

async function generateImage() {
  if (!form.german.trim()) {
    imageError.value = 'Type the German word first'
    return
  }
  imageError.value = ''
  generating.value = true
  try {
    form.image = await imageGen.generate(form)
  } catch (err) {
    imageError.value = apiError(err)
  } finally {
    generating.value = false
  }
}

function askImageUrl() {
  const url = prompt('Image link (https://…)')?.trim()
  if (!url) return
  if (!/^https?:\/\/\S+$/.test(url)) imageError.value = 'That doesn\'t look like a link'
  else form.image = url
}

function submit() {
  emit('submit', { ...form, article: isNoun.value ? form.article : null })
  if (!props.initial) Object.assign(form, blank(), { wordType: form.wordType })
}
</script>

<template>
  <form class="card-form" @submit.prevent="submit">
    <div class="row">
      <label class="field">
        <span>Type</span>
        <select v-model="form.wordType">
          <option v-for="t in WORD_TYPES" :key="t" :value="t">{{ t }}</option>
        </select>
      </label>
      <div v-if="isNoun" class="field">
        <span>Article</span>
        <div class="article-picker">
          <button
            v-for="a in ARTICLES"
            :key="a"
            type="button"
            class="article"
            :class="[`article--${a}`, { 'is-off': form.article !== a }]"
            @click="form.article = form.article === a ? null : a"
          >
            {{ a }}
          </button>
        </div>
      </div>
    </div>
    <div class="row">
      <label class="field grow">
        <span>German *</span>
        <input v-model="form.german" required placeholder="e.g. Hund (or type “der Hund”)" />
      </label>
      <label v-if="isNoun" class="field grow">
        <span>Plural</span>
        <input v-model="form.plural" placeholder="e.g. die Hunde" />
      </label>
    </div>
    <label class="field">
      <span>Meaning *</span>
      <input v-model="form.meaning" required placeholder="e.g. dog" />
    </label>
    <label class="field">
      <span>Example sentence</span>
      <input v-model="form.example" placeholder="e.g. Der Hund bellt laut." />
    </label>
    <label class="field">
      <span>Example translation</span>
      <input v-model="form.exampleTranslation" placeholder="e.g. The dog barks loudly." />
    </label>
    <div class="field">
      <span>Picture</span>
      <div class="image-picker">
        <img v-if="form.image" :src="form.image" alt="" class="image-picker__preview" />
        <div class="image-picker__buttons">
          <button type="button" class="btn btn--small" @click="fileInput?.click()">
            {{ form.image ? 'Change picture' : 'Upload picture' }}
          </button>
          <button type="button" class="btn btn--small" @click="askImageUrl">Use a link</button>
          <button
            v-if="imageGen.enabled.value"
            type="button"
            class="btn btn--small"
            :disabled="generating"
            title="Draw a picture for this word with AI"
            @click="generateImage"
          >
            <span v-if="generating" class="spinner" aria-hidden="true" />
            {{ generating ? 'Drawing…' : form.image ? '✨ Draw a new one' : '✨ Generate with AI' }}
          </button>
          <button v-if="form.image" type="button" class="btn btn--small btn--danger" @click="form.image = ''">
            Remove
          </button>
          <span class="small muted">SVG, PNG, JPEG, WebP or GIF</span>
        </div>
        <input ref="fileInput" type="file" :accept="IMAGE_ACCEPT" hidden @change="pickImage" />
      </div>
      <span v-if="imageError" class="error">{{ imageError }}</span>
    </div>
    <div class="actions">
      <button type="submit" class="btn btn--primary" :disabled="busy || generating">
        {{ submitLabel ?? 'Add card' }}
      </button>
      <button v-if="initial" type="button" class="btn" @click="emit('cancel')">Cancel</button>
    </div>
  </form>
</template>
