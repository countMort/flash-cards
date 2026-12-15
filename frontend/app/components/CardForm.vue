<script setup lang="ts">
import {
  ARTICLES,
  MAX_EXAMPLES,
  WORD_TYPES,
  type AiField,
  type AiProvider,
  type CardExample,
  type CardInput,
} from '~/types'

const props = defineProps<{ initial?: Partial<CardInput>; submitLabel?: string; busy?: boolean }>()
const emit = defineEmits<{ submit: [CardInput]; cancel: [] }>()

const blank = (): CardInput => ({
  german: '',
  article: null,
  plural: '',
  wordType: 'noun',
  meaning: '',
  examples: [emptyExample()],
  image: '',
})

function emptyExample(): CardExample {
  return { text: '', translation: '' }
}

function pick(src: Partial<CardInput> = {}): CardInput {
  const b = blank()
  for (const k of Object.keys(b) as (keyof CardInput)[]) {
    if (src[k] !== undefined) (b as unknown as Record<string, unknown>)[k] = src[k]
  }
  b.examples = (src.examples ?? []).map((e) => ({ text: e.text, translation: e.translation ?? '' }))
  if (!b.examples.length) b.examples.push(emptyExample())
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

/** Runs one AI request with a spinner on `label`; false if it failed. */
async function withAi(label: string, run: () => Promise<void>) {
  if (needWord()) return false
  aiError.value = ''
  working.value = label
  try {
    await run()
    return true
  } catch (err) {
    aiError.value = apiError(err)
    return false
  } finally {
    working.value = null
  }
}

/** Writes word fields; `examples` replaces the example list with three new ones. */
function generate(fields: AiField[], label: string) {
  if (!fields.length) return Promise.resolve(true)
  return withAi(label, async () => {
    const out = await ai.generateFields(form, fields, aiProvider.value || undefined)
    if (out.article !== undefined) form.article = out.article ?? null
    if (out.wordType) form.wordType = out.wordType
    if (out.plural !== undefined) form.plural = out.plural
    if (out.meaning !== undefined) form.meaning = out.meaning
    if (out.examples?.length) form.examples = out.examples
  })
}

function regenerate(field: 'plural' | 'meaning') {
  return generate([field], field)
}

const otherTexts = (i: number) =>
  form.examples.filter((e, j) => j !== i && e.text.trim()).map((e) => e.text.trim())

/** Writes a new sentence (and its translation) into example row i. */
function newExample(i: number) {
  return withAi(`ex-new-${i}`, async () => {
    const out = await ai.generateFields(
      { ...form, otherExamples: otherTexts(i) },
      ['example', 'exampleTranslation'],
      aiProvider.value || undefined,
    )
    if (out.example) form.examples[i] = { text: out.example, translation: out.exampleTranslation ?? '' }
  })
}

/** Translates the sentence in example row i. */
function translateExample(i: number) {
  const text = form.examples[i]?.text.trim()
  if (!text) return Promise.resolve(true)
  return withAi(`ex-tr-${i}`, async () => {
    const out = await ai.generateFields(
      { ...form, example: text },
      ['exampleTranslation'],
      aiProvider.value || undefined,
    )
    if (out.exampleTranslation !== undefined && form.examples[i]) {
      form.examples[i].translation = out.exampleTranslation
    }
  })
}

function addExample() {
  if (form.examples.length < MAX_EXAMPLES) form.examples.push(emptyExample())
}

function removeExample(i: number) {
  form.examples.splice(i, 1)
  if (!form.examples.length) form.examples.push(emptyExample())
}

/** Fills every empty field (and the picture, if missing) in one go. */
async function fillEmpty() {
  const fields: AiField[] = []
  if (!form.meaning.trim()) fields.push('meaning')
  if (isNoun.value && !form.article) fields.push('article')
  if (isNoun.value && !form.plural.trim()) fields.push('plural')
  if (!form.examples.some((e) => e.text.trim())) fields.push('examples')
  if (!(await generate(fields, 'fill'))) return
  for (let i = 0; i < form.examples.length; i++) {
    const e = form.examples[i]!
    if (e.text.trim() && !e.translation.trim() && !(await translateExample(i))) return
  }
  if (!form.image) await generateImage()
}

function askImageUrl() {
  const url = prompt('Image link (https://…)')?.trim()
  if (!url) return
  if (!/^https?:\/\/\S+$/.test(url)) imageError.value = 'That doesn\'t look like a link'
  else form.image = url
}

function submit() {
  const examples = form.examples
    .map((e) => ({ text: e.text.trim(), translation: e.translation.trim() }))
    .filter((e) => e.text)
  emit('submit', { ...form, examples, article: isNoun.value ? form.article : null })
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
    <div class="field">
      <span>Examples <span class="muted small">(up to {{ MAX_EXAMPLES }}, shown on the answer side)</span></span>
      <div v-for="(ex, i) in form.examples" :key="i" class="example-row">
        <span class="example-row__num">{{ i + 1 }}</span>
        <div class="example-row__inputs">
          <div class="example-row__line">
            <input v-model="ex.text" lang="de" :placeholder="i ? 'Another German sentence' : 'e.g. Der Hund bellt laut.'" />
            <AiFieldButton
              v-if="ai.providers.value.length"
              :busy="working === `ex-new-${i}`"
              :disabled="!!working"
              title="Write a new example and its translation"
              @click="newExample(i)"
            />
          </div>
          <div class="example-row__line">
            <input v-model="ex.translation" :placeholder="i ? 'Its translation' : 'e.g. The dog barks loudly.'" />
            <AiFieldButton
              v-if="ai.providers.value.length"
              :busy="working === `ex-tr-${i}`"
              :disabled="!!working || !ex.text.trim()"
              title="Translate this sentence"
              @click="translateExample(i)"
            />
          </div>
        </div>
        <button
          v-if="form.examples.length > 1 || ex.text || ex.translation"
          type="button"
          class="btn btn--small example-row__remove"
          title="Remove this example"
          @click="removeExample(i)"
        >
          ✕
        </button>
      </div>
      <div class="example-actions">
        <button v-if="form.examples.length < MAX_EXAMPLES" type="button" class="btn btn--small" @click="addExample">
          + Add example
        </button>
        <button
          v-if="ai.providers.value.length"
          type="button"
          class="btn btn--small"
          :disabled="!!working"
          title="Replace all examples with three new ones"
          @click="generate(['examples'], 'examples')"
        >
          <span v-if="working === 'examples'" class="spinner" aria-hidden="true" />
          ✨ Write {{ MAX_EXAMPLES }} examples
        </button>
      </div>
    </div>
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
