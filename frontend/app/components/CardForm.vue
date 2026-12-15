<script setup lang="ts">
import { ARTICLES, WORD_TYPES, type AiField, type AiProvider, type CardInput } from '~/types'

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

function pick(src: Partial<CardInput> = {}): CardInput {
  const b = blank()
  for (const k of Object.keys(b) as (keyof CardInput)[]) {
    if (src[k] !== undefined) (b as unknown as Record<string, unknown>)[k] = src[k]
  }
  return b
}

const form = reactive<CardInput>(pick(props.initial))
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

// ---- AI help: pictures and text fields, with any AI the user has a key for
const ai = useImageGen()
onMounted(() => ai.checkEnabled())
const aiProvider = ref<AiProvider | ''>('')
watch(
  () => ai.providers.value,
  (list) => {
    if (!list.some((p) => p.id === aiProvider.value)) aiProvider.value = list[0]?.id ?? ''
  },
  { immediate: true },
)
const aiError = ref('')
/** What is being generated right now: 'image', a field, or 'fill'. */
const working = ref<string | null>(null)

function needWord() {
  if (form.german.trim()) return false
  aiError.value = 'Type the German word first'
  return true
}

async function generateImage() {
  if (needWord()) return
  aiError.value = ''
  imageError.value = ''
  working.value = 'image'
  try {
    form.image = await ai.generate(form, undefined, aiProvider.value || undefined)
  } catch (err) {
    aiError.value = apiError(err)
  } finally {
    working.value = null
  }
}

async function generate(fields: AiField[], label: string) {
  if (needWord() || !fields.length) return
  aiError.value = ''
  working.value = label
  try {
    const out = await ai.generateFields(form, fields, aiProvider.value || undefined)
    for (const f of fields) {
      const v = out[f]
      if (v === undefined) continue
      if (f === 'article') form.article = (v as CardInput['article']) ?? null
      else if (f === 'wordType') form.wordType = v as CardInput['wordType']
      else (form as unknown as Record<string, string>)[f] = v ?? ''
    }
  } catch (err) {
    aiError.value = apiError(err)
  } finally {
    working.value = null
  }
}

/** A new example always comes with its own translation. */
function regenerate(field: AiField) {
  const fields: AiField[] = field === 'example' ? ['example', 'exampleTranslation'] : [field]
  return generate(fields, field)
}

/** Fills every empty field (and the picture, if missing) in one go. */
async function fillEmpty() {
  const fields: AiField[] = []
  if (!form.meaning.trim()) fields.push('meaning')
  if (isNoun.value && !form.article) fields.push('article')
  if (isNoun.value && !form.plural.trim()) fields.push('plural')
  if (!form.example.trim()) fields.push('example', 'exampleTranslation')
  else if (!form.exampleTranslation.trim()) fields.push('exampleTranslation')
  if (fields.length) await generate(fields, 'fill')
  if (!form.image && !aiError.value) await generateImage()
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
    <div v-if="ai.providers.value.length" class="ai-bar">
      <span class="small muted">AI helper</span>
      <select v-model="aiProvider" title="Which AI to use for this word">
        <option v-for="p in ai.providers.value" :key="p.id" :value="p.id">{{ p.label }}</option>
      </select>
      <button type="button" class="btn btn--small" :disabled="!!working" @click="fillEmpty">
        <span v-if="working === 'fill'" class="spinner" aria-hidden="true" />
        ✨ Fill empty fields
      </button>
      <span v-if="aiError" class="error small">{{ aiError }}</span>
    </div>
    <p v-else-if="ai.profile.value" class="small muted">
      Tip: add an AI key in your <NuxtLink to="/profile">profile</NuxtLink> to draw pictures and write examples.
    </p>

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
        <span class="field__label-row">
          Plural
          <AiFieldButton v-if="ai.providers.value.length" :busy="working === 'plural'" :disabled="!!working" @click="regenerate('plural')" />
        </span>
        <input v-model="form.plural" placeholder="e.g. die Hunde" />
      </label>
    </div>
    <label class="field">
      <span class="field__label-row">
        Meaning *
        <AiFieldButton v-if="ai.providers.value.length" :busy="working === 'meaning'" :disabled="!!working" @click="regenerate('meaning')" />
      </span>
      <input v-model="form.meaning" required placeholder="e.g. dog" />
    </label>
    <label class="field">
      <span class="field__label-row">
        Example sentence
        <AiFieldButton
          v-if="ai.providers.value.length"
          :busy="working === 'example'"
          :disabled="!!working"
          title="Write a new example and its translation"
          @click="regenerate('example')"
        />
      </span>
      <input v-model="form.example" placeholder="e.g. Der Hund bellt laut." />
    </label>
    <label class="field">
      <span class="field__label-row">
        Example translation
        <AiFieldButton
          v-if="ai.providers.value.length"
          :busy="working === 'exampleTranslation'"
          :disabled="!!working || !form.example.trim()"
          title="Translate the example sentence"
          @click="regenerate('exampleTranslation')"
        />
      </span>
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
            v-if="ai.providers.value.length"
            type="button"
            class="btn btn--small"
            :disabled="!!working"
            title="Draw a picture for this word with the AI picked above"
            @click="generateImage"
          >
            <span v-if="working === 'image'" class="spinner" aria-hidden="true" />
            {{ working === 'image' ? 'Drawing…' : form.image ? '✨ Redraw with AI' : '✨ Draw with AI' }}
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
      <button type="submit" class="btn btn--primary" :disabled="busy || !!working">
        {{ submitLabel ?? 'Add card' }}
      </button>
      <button v-if="initial" type="button" class="btn" @click="emit('cancel')">Cancel</button>
    </div>
  </form>
</template>
