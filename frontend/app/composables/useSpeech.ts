/** Pronounce German text with the browser's built-in voices. */
export function useSpeech() {
  const supported = import.meta.client && 'speechSynthesis' in window

  function speak(text: string) {
    if (!supported || !text) return
    window.speechSynthesis.cancel()
    const u = new SpeechSynthesisUtterance(text)
    u.lang = 'de-DE'
    u.rate = 0.9
    const voice = window.speechSynthesis.getVoices().find((v) => v.lang.startsWith('de'))
    if (voice) u.voice = voice
    window.speechSynthesis.speak(u)
  }

  return { supported, speak }
}
