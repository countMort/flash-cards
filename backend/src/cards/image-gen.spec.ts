import {
  cleanFields,
  fieldsPrompt,
  imagePrompt,
  jsonFromText,
  sanitizeSvg,
  svgFromText,
} from './image-gen.service.js';
import { spread } from './cards.service.js';

describe('image generation helpers', () => {
  it('builds a prompt with article and meaning, asking for no text', () => {
    const p = imagePrompt({ german: 'Hund', article: 'der', meaning: 'dog' });
    expect(p).toContain('"der Hund"');
    expect(p).toContain('dog');
    expect(p).toMatch(/no(t include any)? text/i);
  });

  it('pulls the SVG out of a fenced answer', () => {
    const svg = svgFromText('```svg\n<svg viewBox="0 0 200 200"><circle r="5"/></svg>\n```');
    expect(svg).toBe('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 200"><circle r="5"/></svg>');
    expect(svgFromText('sorry')).toBeNull();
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

describe('field generation helpers', () => {
  it('asks only for the requested fields and keeps the current example for a translation', () => {
    const p = fieldsPrompt({ german: 'Hund', example: 'Der Hund bellt.' }, ['exampleTranslation']);
    expect(p).toContain('"exampleTranslation"');
    expect(p).not.toContain('"plural":');
    expect(p).toContain('Der Hund bellt.');
  });

  it('asks for a new example that differs from the others', () => {
    const p = fieldsPrompt({ german: 'Hund', otherExamples: ['Der Hund bellt.'] }, ['example', 'exampleTranslation']);
    expect(p).toContain('different from the sentences in otherExamples');
    expect(p).toContain('Der Hund bellt.');
  });

  it('reads JSON from a fenced reply and drops invalid values', () => {
    const raw = jsonFromText('Sure!\n```json\n{"article":"DER","wordType":"thing","plural":"die Hunde","extra":1}\n```');
    expect(cleanFields(raw!, ['article', 'wordType', 'plural'])).toEqual({ article: 'der', plural: 'die Hunde' });
    expect(jsonFromText('no json')).toBeNull();
  });
});
