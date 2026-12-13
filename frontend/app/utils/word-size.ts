/** A CSS class that shrinks the font as words get longer, so they fit the card. */
export function wordSizeClass(text: string) {
  const n = text.length
  if (n <= 12) return ''
  if (n <= 18) return 'is-long'
  if (n <= 26) return 'is-longer'
  return 'is-longest'
}
