import type { CreateCardDto } from '../cards/card.dto.js';

export const STARTER_DECK = {
  name: 'Starter: Everyday German',
  description: 'Common A1 words to get going. Edit or delete freely.',
};

const noun = (
  article: 'der' | 'die' | 'das',
  german: string,
  plural: string,
  meaning: string,
  example: string,
  exampleTranslation: string,
): CreateCardDto => ({
  wordType: 'noun',
  article,
  german,
  plural,
  meaning,
  examples: [{ text: example, translation: exampleTranslation }],
});

const word = (
  wordType: 'verb' | 'adjective' | 'adverb' | 'phrase',
  german: string,
  meaning: string,
  example: string,
  exampleTranslation: string,
): CreateCardDto => ({
  wordType,
  german,
  meaning,
  examples: [{ text: example, translation: exampleTranslation }],
});

/** A small SVG picture made from an emoji, stored as a data URL. */
function emojiImage(emoji: string) {
  const svg =
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100">` +
    `<text x="50" y="54" font-size="72" text-anchor="middle" dominant-baseline="middle">${emoji}</text></svg>`;
  return `data:image/svg+xml;base64,${Buffer.from(svg).toString('base64')}`;
}

const EMOJI: Record<string, string> = {
  Mann: '👨', Frau: '👩', Kind: '🧒', Freund: '🧑‍🤝‍🧑', Familie: '👨‍👩‍👧', Haus: '🏠',
  Wohnung: '🏢', Tisch: '🍽️', Stuhl: '🪑', Buch: '📖', Stadt: '🏙️', 'Straße': '🛣️',
  Bahnhof: '🚉', Auto: '🚗', Arbeit: '💼', Zeit: '⏰', Tag: '☀️', Woche: '📅', Jahr: '🗓️',
  Wasser: '💧', Brot: '🍞', Kaffee: '☕', Schule: '🏫', 'Mädchen': '👧', gehen: '🚶',
  machen: '🛠️', sprechen: '🗣️', verstehen: '💡', 'schön': '🌸', 'müde': '😴',
  gestern: '⏪', 'Wie geht es dir?': '👋',
};

const withImages = (cards: CreateCardDto[]) =>
  cards.map((c) => (EMOJI[c.german] ? { ...c, image: emojiImage(EMOJI[c.german]!) } : c));

export const STARTER_CARDS: CreateCardDto[] = withImages([
  noun('der', 'Mann', 'die Männer', 'man', 'Der Mann liest eine Zeitung.', 'The man is reading a newspaper.'),
  noun('die', 'Frau', 'die Frauen', 'woman; wife', 'Die Frau arbeitet in Berlin.', 'The woman works in Berlin.'),
  noun('das', 'Kind', 'die Kinder', 'child', 'Das Kind spielt im Garten.', 'The child is playing in the garden.'),
  noun('der', 'Freund', 'die Freunde', 'friend (male); boyfriend', 'Mein Freund kommt aus Wien.', 'My friend comes from Vienna.'),
  noun('die', 'Familie', 'die Familien', 'family', 'Meine Familie wohnt in Hamburg.', 'My family lives in Hamburg.'),
  noun('das', 'Haus', 'die Häuser', 'house', 'Das Haus ist sehr alt.', 'The house is very old.'),
  noun('die', 'Wohnung', 'die Wohnungen', 'apartment, flat', 'Die Wohnung hat drei Zimmer.', 'The apartment has three rooms.'),
  noun('der', 'Tisch', 'die Tische', 'table', 'Das Buch liegt auf dem Tisch.', 'The book is lying on the table.'),
  noun('der', 'Stuhl', 'die Stühle', 'chair', 'Der Stuhl ist bequem.', 'The chair is comfortable.'),
  noun('das', 'Buch', 'die Bücher', 'book', 'Ich lese ein spannendes Buch.', "I'm reading an exciting book."),
  noun('die', 'Stadt', 'die Städte', 'city, town', 'München ist eine schöne Stadt.', 'Munich is a beautiful city.'),
  noun('die', 'Straße', 'die Straßen', 'street', 'Die Straße ist heute ruhig.', 'The street is quiet today.'),
  noun('der', 'Bahnhof', 'die Bahnhöfe', 'train station', 'Wo ist der Bahnhof?', 'Where is the train station?'),
  noun('das', 'Auto', 'die Autos', 'car', 'Das Auto ist rot.', 'The car is red.'),
  noun('die', 'Arbeit', 'die Arbeiten', 'work, job', 'Ich fahre mit dem Fahrrad zur Arbeit.', 'I ride my bike to work.'),
  noun('die', 'Zeit', 'die Zeiten', 'time', 'Hast du heute Zeit?', 'Do you have time today?'),
  noun('der', 'Tag', 'die Tage', 'day', 'Heute ist ein schöner Tag.', 'Today is a beautiful day.'),
  noun('die', 'Woche', 'die Wochen', 'week', 'Die Woche war sehr lang.', 'The week was very long.'),
  noun('das', 'Jahr', 'die Jahre', 'year', 'Ich lerne seit einem Jahr Deutsch.', "I've been learning German for a year."),
  noun('das', 'Wasser', '', 'water', 'Kann ich ein Glas Wasser haben?', 'Can I have a glass of water?'),
  noun('das', 'Brot', 'die Brote', 'bread', 'Das Brot ist frisch.', 'The bread is fresh.'),
  noun('der', 'Kaffee', 'die Kaffees', 'coffee', 'Ich trinke morgens einen Kaffee.', 'I drink a coffee in the morning.'),
  noun('die', 'Schule', 'die Schulen', 'school', 'Die Kinder gehen zur Schule.', 'The children go to school.'),
  noun('das', 'Mädchen', 'die Mädchen', 'girl', 'Das Mädchen singt ein Lied.', 'The girl is singing a song.'),
  word('verb', 'gehen', 'to go, to walk', 'Wir gehen ins Kino.', "We're going to the cinema."),
  word('verb', 'machen', 'to do, to make', 'Was machst du am Wochenende?', 'What are you doing at the weekend?'),
  word('verb', 'sprechen', 'to speak', 'Sprichst du Deutsch?', 'Do you speak German?'),
  word('verb', 'verstehen', 'to understand', 'Ich verstehe das nicht.', "I don't understand that."),
  word('adjective', 'schön', 'beautiful, nice', 'Das Wetter ist schön.', 'The weather is nice.'),
  word('adjective', 'müde', 'tired', 'Ich bin heute sehr müde.', "I'm very tired today."),
  word('adverb', 'gestern', 'yesterday', 'Gestern war ich im Park.', 'Yesterday I was in the park.'),
  word('phrase', 'Wie geht es dir?', 'How are you? (informal)', 'Hallo Anna! Wie geht es dir?', 'Hi Anna! How are you?'),
]);
