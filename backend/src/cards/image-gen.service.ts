import {
  BadGatewayException,
  Injectable,
  ServiceUnavailableException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { GenerateImageDto } from './card.dto.js';

const GEMINI_URL = 'https://generativelanguage.googleapis.com/v1beta/models';
/** A cheap, fast text model writes the picture as SVG code. Set GEMINI_MODEL to switch. */
export const DEFAULT_MODEL = 'gemini-3.1-flash-lite';
/** Anything bigger than this is not a simple flash card picture. */
const MAX_SVG_CHARS = 150_000;

interface GeminiPart {
  text?: string;
  thought?: boolean;
}
interface GeminiResponse {
  candidates?: { content?: { parts?: GeminiPart[] }; finishReason?: string }[];
  promptFeedback?: { blockReason?: string };
  error?: { message?: string };
}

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

/** Pulls the SVG out of a model answer and strips anything active from it. */
export function svgFromResponse(body: GeminiResponse): string | null {
  const text = (body.candidates?.[0]?.content?.parts ?? [])
    .filter((p) => !p.thought && p.text)
    .map((p) => p.text)
    .join('');
  const match = /<svg[\s\S]*<\/svg>/i.exec(text);
  if (!match) return null;
  return sanitizeSvg(match[0]);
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

@Injectable()
export class ImageGenService {
  constructor(private readonly config: ConfigService) {}

  get enabled() {
    return !!this.config.get<string>('GEMINI_API_KEY');
  }

  async generate(word: GenerateImageDto): Promise<{ image: string }> {
    const key = this.config.get<string>('GEMINI_API_KEY');
    if (!key) {
      throw new ServiceUnavailableException(
        'Image generation is not set up. Add GEMINI_API_KEY to the API settings.',
      );
    }
    const model = this.config.get<string>('GEMINI_MODEL') || DEFAULT_MODEL;
    let res: Response;
    try {
      const base = this.config.get<string>('GEMINI_BASE_URL') || GEMINI_URL;
      res = await fetch(`${base}/${encodeURIComponent(model)}:generateContent`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-goog-api-key': key },
        body: JSON.stringify({
          contents: [{ parts: [{ text: imagePrompt(word) }] }],
          generationConfig: { temperature: 0.8, maxOutputTokens: 8192 },
        }),
        signal: AbortSignal.timeout(90_000),
      });
    } catch {
      throw new BadGatewayException('Could not reach the image service. Try again.');
    }
    const body = (await res.json().catch(() => ({}))) as GeminiResponse;
    if (!res.ok) {
      const why = res.status === 429 ? 'Too many image requests right now. Wait a minute and try again.' : body.error?.message;
      throw new BadGatewayException(`Image generation failed: ${why ?? res.status}`);
    }
    const svg = svgFromResponse(body);
    if (!svg || svg.length > MAX_SVG_CHARS) {
      const reason = body.promptFeedback?.blockReason ?? body.candidates?.[0]?.finishReason;
      throw new BadGatewayException(
        `The image model returned no picture${reason ? ` (${reason})` : ''}. Try again.`,
      );
    }
    return { image: svgToDataUrl(svg) };
  }
}
