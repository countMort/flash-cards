import { imagePrompt, sanitizeSvg, svgFromResponse } from './image-gen.service.js';
import { spread } from './cards.service.js';

describe('image generation helpers', () => {
  it('builds a prompt with article and meaning, asking for no text', () => {
    const p = imagePrompt({ german: 'Hund', article: 'der', meaning: 'dog' });
    expect(p).toContain('"der Hund"');
    expect(p).toContain('dog');
    expect(p).toMatch(/no(t include any)? text/i);
  });

  it('pulls the SVG out of a fenced answer', () => {
    const svg = svgFromResponse({
      candidates: [
        { content: { parts: [{ text: '```svg\n<svg viewBox="0 0 200 200"><circle r="5"/></svg>\n```' }] } },
      ],
    });
    expect(svg).toBe('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 200"><circle r="5"/></svg>');
    expect(svgFromResponse({ candidates: [{ content: { parts: [{ text: 'sorry' }] } }] })).toBeNull();
  });

  it('strips scripts, handlers and outside links', () => {
    const out = sanitizeSvg(
      '<svg xmlns="http://www.w3.org/2000/svg" onload="x()"><script>alert(1)</script>' +
        '<image href="https://evil/x.png"/><use href="#a"/></svg>',
    );
    expect(out).not.toMatch(/script|onload|evil/);
    expect(out).toContain('href="#a"');
  });
});

describe('spread', () => {
  it('inserts extras without putting them first', () => {
    const out = spread([1, 2, 3], [9, 8], () => 0);
    expect(out).toHaveLength(5);
    expect(out[0]).toBe(1);
    expect(out.sort()).toEqual([1, 2, 3, 8, 9]);
  });
});
