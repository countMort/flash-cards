<script setup lang="ts">
import type { Card } from '~/types'

const props = defineProps<{ card: Card; flipped: boolean; reverse?: boolean }>()
defineEmits<{ flip: [] }>()
const { supported, speak } = useSpeech()

/** Old cards (before the migration) may have no list yet. */
const examples = computed(() => (props.card.examples ?? []).filter((e) => e.text))
const firstExample = computed(() => examples.value[0])

const fullGerman = computed(() =>
  props.card.article ? `${props.card.article} ${props.card.german}` : props.card.german,
)
</script>

<template>
  <div class="flip" :class="{ 'is-flipped': flipped }" @click="$emit('flip')">
    <div class="flip__inner">
      <!-- Front -->
      <div class="flip__face flip__front">
        <span class="flip__type">{{ card.wordType }}</span>
        <template v-if="!reverse">
          <p class="flip__word" :class="wordSizeClass(card.german)">{{ card.german }}</p>
          <p v-if="card.wordType === 'noun'" class="flip__hint">der, die or das?</p>
          <p v-if="firstExample" class="flip__front-example" lang="de">{{ firstExample.text }}</p>
        </template>
        <template v-else>
          <!-- No picture here: AI pictures can show the German word itself. -->
          <p class="flip__word flip__word--meaning" :class="wordSizeClass(card.meaning)">
            {{ card.meaning }}
          </p>
          <p class="flip__hint">In German?</p>
          <p v-if="firstExample?.translation" class="flip__front-example">
            {{ firstExample.translation }}
          </p>
        </template>
        <p class="flip__tap">Click or press Space to flip</p>
      </div>
      <!-- Back -->
      <div class="flip__face flip__back" :class="card.article && `flip__back--${card.article}`">
        <img v-if="card.image" :src="card.image" alt="" class="flip__image" />
        <p class="flip__word" :class="wordSizeClass(fullGerman)">
          <ArticleTag :article="card.article" />
          {{ card.german }}
          <button
            v-if="supported"
            class="speak"
            title="Pronounce"
            @click.stop="speak(fullGerman)"
          >
            🔊
          </button>
        </p>
        <p v-if="card.plural" class="flip__plural">Plural: {{ card.plural }}</p>
        <p class="flip__meaning">{{ card.meaning }}</p>
        <ul v-if="examples.length" class="flip__examples">
          <li v-for="(ex, i) in examples" :key="i">
            <p lang="de">{{ ex.text }}</p>
            <p v-if="ex.translation" class="muted">{{ ex.translation }}</p>
          </li>
        </ul>
      </div>
    </div>
  </div>
</template>
