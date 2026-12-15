/** The AIs a user can pick to draw card pictures, with models offered in the profile page. */
export const AI_PROVIDERS = {
  gemini: {
    label: 'Google Gemini',
    keyHint: 'From Google AI Studio (aistudio.google.com/apikey)',
    models: ['gemini-3.5-flash-lite', 'gemini-3.8-flash'],
  },
  openai: {
    label: 'OpenAI',
    keyHint: 'From platform.openai.com/api-keys',
    models: ['gpt-6-luna', 'gpt-6.2-sol', 'gpt-6.3-astra'],
  },
  anthropic: {
    label: 'Anthropic Claude',
    keyHint: 'From platform.claude.com (API keys)',
    models: ['claude-opus-5-5', 'claude-sonnet-5-5', 'claude-haiku-5-5'],
  },
} as const;

export type AiProvider = keyof typeof AI_PROVIDERS;
export const AI_PROVIDER_IDS = Object.keys(AI_PROVIDERS) as AiProvider[];

export function defaultModel(provider: AiProvider): string {
  return AI_PROVIDERS[provider].models[0];
}
