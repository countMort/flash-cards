import { Anthropic, APIError } from '@anthropic-ai/sdk';
import {
  BadGatewayException,
  BadRequestException,
  Injectable,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import { AI_PROVIDERS, defaultModel } from '../ai/providers.js';
import type { AiProvider } from '../ai/providers.js';
import { open } from '../users/secret-box.js';
import { User } from '../users/user.schema.js';
import type { AiChoiceDto, AiField, GenerateImageDto } from './card.dto.js';
import { ARTICLES, MAX_EXAMPLES, WORD_TYPES } from './card.schema.js';
import type { CardExample } from './card.schema.js';

/** Anything bigger than this is not a simple flash card picture. */
const MAX_SVG_CHARS = 150_000;
const TIMEOUT_MS = 90_000;

/** Builds the drawing prompt for one word. */
export function imagePrompt(word: GenerateImageDto): string {
  const german = word.article ? `${word.article} ${word.german}` : word.german;
  const meaning = word.meaning ? ` (meaning: "${word.meaning}")` : '';
  const context = word.example ? ` Example sentence for context: "${word.example}".` : '';
  return (
    `Draw an SVG illustration for a language-learning flash card that shows the German word ` +
    `"${german}"${meaning}.${context}\n` +
    `Rules:\n` +
    `- Reply with the SVG code only, starting with <svg and ending with </svg>.\n` +
    `- Use viewBox="0 0 200 200" and xmlns="http://www.w3.org/2000/svg".\n` +
    `- Simple, friendly flat style, bright colours, one clear main subject, plain light background.\n` +
    `- Do not include any text, letters or words in the picture.\n` +
    `- No scripts, no external images or fonts, no animation.`
  );
}

/** Pulls the SVG out of a model's reply and strips anything active from it. */
export function svgFromText(text: string): string | null {
  const match = /<svg[\s\S]*<\/svg>/i.exec(text);
  return match ? sanitizeSvg(match[0]) : null;
}

export function sanitizeSvg(svg: string): string {
  let out = svg
    .replace(/<script[\s\S]*?<\/script\s*>/gi, '')
    .replace(/<foreignObject[\s\S]*?<\/foreignObject\s*>/gi, '')
    .replace(/\son[a-z]+\s*=\s*("[^"]*"|'[^']*')/gi, '')
    .replace(/\s(xlink:)?href\s*=\s*("(?!#)[^"]*"|'(?!#)[^']*')/gi, '');
  if (!/\sxmlns\s*=/.test(out.slice(0, out.indexOf('>')))) {
    out = out.replace(/^<svg/i, '<svg xmlns="http://www.w3.org/2000/svg"');
  }
  return out;
}

export function svgToDataUrl(svg: string): string {
  return `data:image/svg+xml;base64,${Buffer.from(svg, 'utf8').toString('base64')}`;
}

/** What went wrong at the provider, in words the user can act on. */
function providerError(status: number, message: string | undefined): BadGatewayException {
  if (status === 401 || status === 403) {
    return new BadGatewayException('The AI provider rejected your API key. Check it in your profile.');
  }
  if (status === 429) {
    return new BadGatewayException('Too many requests, or your AI quota is used up. Wait a minute and try again.');
  }
  if (status === 404) {
    return new BadGatewayException(`The AI provider doesn't know that model. Pick another one in your profile.`);
  }
  return new BadGatewayException(`Image generation failed: ${message ?? status}`);
}

const FIELD_RULES: Record<AiField, string> = {
  article: '"article": "der", "die" or "das" for a noun, otherwise null',
  plural: '"plural": the plural with its article, e.g. "die Hunde"; "" if it is not a noun or has no plural',
  wordType: `"wordType": one of ${WORD_TYPES.map((t) => `"${t}"`).join(', ')}`,
  meaning: '"meaning": the English meaning, short (a few words)',
  example: '"example": a natural, simple German sentence (A2-B1) that uses the word; a different one from any given',
  exampleTranslation: '"exampleTranslation": the English translation of the example sentence',
  examples:
    '"examples": an array of 3 objects {"text": a natural, simple German sentence (A2-B1) that uses the word, ' +
    '"translation": its English translation}; the three sentences should show different uses of the word',
};

/** Builds the prompt that asks for some fields of a word as JSON. */
export function fieldsPrompt(word: AiChoiceDto, fields: AiField[]): string {
  const known = {
    german: word.german,
    article: word.article ?? undefined,
    wordType: word.wordType,
    meaning: word.meaning || undefined,
    plural: word.plural || undefined,
    example: fields.includes('example') ? undefined : word.example || undefined,
    exampleTranslation: undefined as string | undefined,
    otherExamples: word.otherExamples?.length ? word.otherExamples : undefined,
  };
  if (fields.includes('exampleTranslation') && !fields.includes('example') && word.example) {
    known.example = word.example;
  }
  return (
    `You help build German vocabulary flash cards for an English speaker.\n` +
    `The card so far: ${JSON.stringify(known)}\n` +
    `Reply with one JSON object only, no other text, with exactly these keys:\n` +
    fields.map((f) => `- ${FIELD_RULES[f]}`).join('\n') +
    (fields.includes('exampleTranslation') && fields.includes('example')
      ? '\nThe translation must match the example sentence you write.'
      : '') +
    (fields.includes('example') && known.otherExamples
      ? '\nThe new example must be different from the sentences in otherExamples.'
      : '')
  );
}

/** Finds the JSON object in a model's reply. */
export function jsonFromText(text: string): Record<string, unknown> | null {
  const match = /\{[\s\S]*\}/.exec(text);
  if (!match) return null;
  try {
    const value = JSON.parse(match[0]);
    return value && typeof value === 'object' && !Array.isArray(value) ? value : null;
  } catch {
    return null;
  }
}

const FIELD_MAX: Record<AiField, number> = {
  article: 3,
  plural: 100,
  wordType: 20,
  meaning: 200,
  example: 300,
  exampleTranslation: 300,
  examples: 300,
};

export interface GeneratedFields {
  article?: string | null;
  plural?: string;
  wordType?: string;
  meaning?: string;
  example?: string;
  exampleTranslation?: string;
  examples?: CardExample[];
}

/** Reads the "examples" array the AI wrote: at most three non-empty sentences. */
function cleanExamples(v: unknown): CardExample[] {
  if (!Array.isArray(v)) return [];
  return v
    .map((e) =>
      typeof e === 'string'
        ? { text: e, translation: '' }
        : e && typeof e === 'object'
          ? { text: String((e as Record<string, unknown>).text ?? ''), translation: String((e as Record<string, unknown>).translation ?? '') }
          : { text: '', translation: '' },
    )
    .map((e) => ({ text: e.text.trim().slice(0, 300), translation: e.translation.trim().slice(0, 300) }))
    .filter((e) => e.text)
    .slice(0, MAX_EXAMPLES);
}

/** Keeps only the asked-for fields, with valid values. */
export function cleanFields(raw: Record<string, unknown>, fields: AiField[]): GeneratedFields {
  const out: GeneratedFields = {};
  for (const f of fields) {
    const v = raw[f];
    if (f === 'examples') {
      out.examples = cleanExamples(v);
    } else if (f === 'article') {
      const a = typeof v === 'string' ? v.trim().toLowerCase() : null;
      out.article = a && (ARTICLES as readonly string[]).includes(a) ? a : null;
    } else if (f === 'wordType') {
      const t = typeof v === 'string' ? v.trim().toLowerCase() : '';
      if ((WORD_TYPES as readonly string[]).includes(t)) out.wordType = t;
    } else if (typeof v === 'string') {
      out[f] = v.trim().slice(0, FIELD_MAX[f]);
    }
  }
  return out;
}

@Injectable()
export class ImageGenService {
  constructor(
    private readonly config: ConfigService,
    @InjectModel(User.name) private readonly users: Model<User>,
  ) {}

  /** Draws a picture with the user's own AI and key. */
  async generate(word: AiChoiceDto, userId: string): Promise<{ image: string }> {
    const text = await this.complete(userId, imagePrompt(word), word);
    const svg = svgFromText(text);
    if (!svg || svg.length > MAX_SVG_CHARS) {
      throw new BadGatewayException('The AI did not return a usable picture. Try again.');
    }
    return { image: svgToDataUrl(svg) };
  }

  /** Writes the requested fields (example, translation, plural…) for a word. */
  async generateFields(
    word: AiChoiceDto,
    fields: AiField[],
    userId: string,
  ): Promise<GeneratedFields> {
    const text = await this.complete(userId, fieldsPrompt(word, fields), word);
    const parsed = jsonFromText(text);
    if (!parsed) throw new BadGatewayException('The AI did not return usable text. Try again.');
    return cleanFields(parsed, fields);
  }

  /** Sends one prompt to the chosen (or the profile's) AI and returns its text. */
  private async complete(userId: string, prompt: string, choice: { provider?: AiProvider; model?: string }) {
    const user = await this.users.findById(userId).lean();
    const saved = (user?.aiProvider ?? 'gemini') as AiProvider;
    const provider = choice.provider ?? saved;
    if (!(provider in AI_PROVIDERS)) throw new BadRequestException('Unknown AI provider');
    const sealed = user?.aiKeys?.[provider];
    const key = sealed ? open(sealed) : null;
    if (!key) {
      throw new BadRequestException(
        `Add your ${AI_PROVIDERS[provider].label} API key in your profile to use it.`,
      );
    }
    const model =
      choice.model || (provider === saved ? user?.aiModel : '') || defaultModel(provider);
    return provider === 'gemini'
      ? this.gemini(key, model, prompt)
      : provider === 'openai'
        ? this.openai(key, model, prompt)
        : this.claude(key, model, prompt);
  }

  private async post(url: string, headers: Record<string, string>, body: unknown) {
    let res: Response;
    try {
      res = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...headers },
        body: JSON.stringify(body),
        signal: AbortSignal.timeout(TIMEOUT_MS),
      });
    } catch {
      throw new BadGatewayException('Could not reach the AI provider. Try again.');
    }
    const json = (await res.json().catch(() => ({}))) as Record<string, any>;
    if (!res.ok) throw providerError(res.status, json?.error?.message);
    return json;
  }

  private async gemini(key: string, model: string, prompt: string): Promise<string> {
    const base =
      this.config.get<string>('GEMINI_BASE_URL') ||
      'https://generativelanguage.googleapis.com/v1beta/models';
    const body = await this.post(
      `${base}/${encodeURIComponent(model)}:generateContent`,
      { 'x-goog-api-key': key },
      {
        contents: [{ parts: [{ text: prompt }] }],
        generationConfig: { maxOutputTokens: 8192 },
      },
    );
    const parts: { text?: string; thought?: boolean }[] = body.candidates?.[0]?.content?.parts ?? [];
    return parts.filter((p) => !p.thought && p.text).map((p) => p.text).join('');
  }

  /** OpenAI Responses API. */
  private async openai(key: string, model: string, prompt: string): Promise<string> {
    const base = this.config.get<string>('OPENAI_BASE_URL') || 'https://api.openai.com/v1';
    const body = await this.post(
      `${base}/responses`,
      { Authorization: `Bearer ${key}` },
      { model, input: prompt, max_output_tokens: 16000 },
    );
    if (typeof body.output_text === 'string') return body.output_text;
    const out: { type?: string; content?: { type?: string; text?: string }[] }[] = body.output ?? [];
    return out
      .filter((o) => o.type === 'message')
      .flatMap((o) => o.content ?? [])
      .filter((c) => c.type === 'output_text' && c.text)
      .map((c) => c.text)
      .join('');
  }

  /** Anthropic Messages API, through the official SDK. */
  private async claude(key: string, model: string, prompt: string): Promise<string> {
    const client = new Anthropic({
      apiKey: key,
      baseURL: this.config.get<string>('ANTHROPIC_BASE_URL') || undefined,
      timeout: TIMEOUT_MS,
      maxRetries: 1,
    });
    // On models that support it, a declined request is retried on a fallback model.
    const withFallback = ['claude-opus-5-5', 'claude-sonnet-5-5'].includes(model);
    try {
      const response = await client.beta.messages.create({
        model,
        max_tokens: 16000,
        messages: [{ role: 'user', content: prompt }],
        ...(withFallback
          ? { betas: ['server-side-fallback-2026-07-01'], fallbacks: 'default' as const }
          : {}),
      });
      if (response.stop_reason === 'refusal') {
        throw new BadGatewayException('Claude declined to draw this word. Try again or edit the word.');
      }
      return response.content
        .flatMap((b) => (b.type === 'text' ? [b.text] : []))
        .join('');
    } catch (e) {
      if (e instanceof BadGatewayException) throw e;
      if (e instanceof APIError) throw providerError(e.status ?? 0, e.message);
      throw new BadGatewayException('Could not reach Claude. Try again.');
    }
  }
}
