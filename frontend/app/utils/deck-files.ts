import type { Card, CardInput, DeckExport, WordType } from '~/types'
import { ARTICLES, WORD_TYPES } from '~/types'

export const CSV_COLUMNS = [
  'german',
  'article',
  'plural',
  'wordType',
  'meaning',
  'example',
  'exampleTranslation',
  'image',
] as const

export function downloadFile(filename: string, content: string, type: string) {
  const url = URL.createObjectURL(new Blob([content], { type }))
  const a = document.createElement('a')
  a.href = url
  a.download = filename
  a.click()
  URL.revokeObjectURL(url)
}

export function safeFilename(name: string) {
  return name.replace(/[^\p{L}\p{N}_ -]+/gu, '').trim().replace(/\s+/g, '-') || 'deck'
}

// ---------- CSV ----------

function csvCell(v: string) {
  return /[",;\n\r]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v
}

/** CSV with a header row. Images are left out to keep it spreadsheet-friendly. */
export function cardsToCsv(cards: Pick<Card, (typeof CSV_COLUMNS)[number]>[]) {
  const cols = CSV_COLUMNS.filter((c) => c !== 'image')
  const rows = cards.map((c) => cols.map((col) => csvCell(String(c[col] ?? ''))).join(','))
  // BOM so Excel opens umlauts correctly
  return '﻿' + [cols.join(','), ...rows].join('\r\n')
}

/** Parses CSV text; detects comma or semicolon (German Excel) separators. */
export function parseCsv(text: string): string[][] {
  text = text.replace(/^﻿/, '')
  const firstLine = text.split(/\r?\n/, 1)[0] ?? ''
  const sep = (firstLine.match(/;/g)?.length ?? 0) > (firstLine.match(/,/g)?.length ?? 0) ? ';' : ','
  const rows: string[][] = []
  let row: string[] = []
  let cell = ''
  let quoted = false
  for (let i = 0; i < text.length; i++) {
    const ch = text[i]!
    if (quoted) {
      if (ch === '"' && text[i + 1] === '"') {
        cell += '"'
        i++
      } else if (ch === '"') quoted = false
      else cell += ch
    } else if (ch === '"') quoted = true
    else if (ch === sep) {
      row.push(cell)
      cell = ''
    } else if (ch === '\n' || ch === '\r') {
      if (ch === '\r' && text[i + 1] === '\n') i++
      row.push(cell)
      rows.push(row)
      row = []
      cell = ''
    } else cell += ch
  }
  if (cell || row.length) {
    row.push(cell)
    rows.push(row)
  }
  return rows.filter((r) => r.some((c) => c.trim()))
}

const HEADER_ALIASES: Record<string, (typeof CSV_COLUMNS)[number]> = {
  german: 'german', deutsch: 'german', word: 'german', wort: 'german',
  article: 'article', artikel: 'article', gender: 'article',
  plural: 'plural',
  wordtype: 'wordType', type: 'wordType',
  meaning: 'meaning', english: 'meaning', translation: 'meaning', bedeutung: 'meaning',
  example: 'example', beispiel: 'example',
  exampletranslation: 'exampleTranslation',
  image: 'image', bild: 'image',
}

/**
 * Turns CSV into an import file. With a header row, columns can be in any
 * order. Without one, columns are: german, article, meaning, example.
 */
export function csvToDeck(text: string, deckName: string): DeckExport {
  const rows = parseCsv(text)
  if (!rows.length) throw new Error('The CSV file is empty')
  const header = rows[0]!.map((h) => HEADER_ALIASES[h.trim().toLowerCase().replace(/[\s_-]/g, '')])
  const hasHeader = header.includes('german')
  const columns = hasHeader ? header : (['german', 'article', 'meaning', 'example'] as const)
  const body = hasHeader ? rows.slice(1) : rows

  const cards = body.map((r, i) => {
    const c: Record<string, string> = {}
    columns.forEach((col, j) => {
      if (col && r[j] !== undefined) c[col] = r[j]!.trim()
    })
    // "der Hund" in the german column
    const m = /^(der|die|das)\s+(.+)$/i.exec(c.german ?? '')
    if (m && !c.article) {
      c.article = m[1]!
      c.german = m[2]!
    }
    if (!c.german || !c.meaning) {
      throw new Error(`Row ${i + 1 + (hasHeader ? 1 : 0)} needs at least a German word and a meaning`)
    }
    return normalizeCard(c)
  })
  return { format: 'deutsch-karten-deck', version: 1, deck: { name: deckName, description: '' }, cards }
}

function normalizeCard(c: Record<string, string>): Partial<CardInput> {
  const article = c.article?.toLowerCase()
  const wordType = (c.wordType?.toLowerCase() ?? '') as WordType
  const out: Partial<CardInput> = {
    german: c.german,
    meaning: c.meaning,
    article: ARTICLES.includes(article as never) ? (article as CardInput['article']) : null,
    wordType: WORD_TYPES.includes(wordType) ? wordType : article ? 'noun' : 'other',
  }
  for (const k of ['plural', 'example', 'exampleTranslation', 'image'] as const) {
    if (c[k]) out[k] = c[k]
  }
  return out
}

/** Reads a .json export or a .csv file into an import file. */
export async function readDeckFile(file: File): Promise<DeckExport> {
  const text = await file.text()
  const baseName = file.name.replace(/\.[^.]+$/, '')
  if (/\.csv$/i.test(file.name) || file.type === 'text/csv') return csvToDeck(text, baseName)
  let data: DeckExport
  try {
    data = JSON.parse(text)
  } catch {
    throw new Error('That file is not valid JSON or CSV')
  }
  if (!data?.deck?.name || !Array.isArray(data.cards)) {
    throw new Error('That JSON file is not a deck export')
  }
  return data
}
