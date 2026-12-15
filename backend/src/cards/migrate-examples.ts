/**
 * Moves cards from the old single example (`example` + `exampleTranslation`)
 * to `examples: [{ text, translation }]`. The API runs this on startup, so it
 * needs no manual step; scripts/migrate-examples.mjs does the same by hand.
 * Cards that already have examples keep them. Safe to run any number of times.
 */
const trimmed = (field: string) => ({ $trim: { input: { $ifNull: [field, ''] } } });

export const LEGACY_EXAMPLE_FILTER = {
  $or: [{ example: { $exists: true } }, { exampleTranslation: { $exists: true } }],
};

export const MIGRATE_EXAMPLES_PIPELINE = [
  {
    $set: {
      examples: {
        $cond: [
          { $gt: [{ $size: { $ifNull: ['$examples', []] } }, 0] },
          '$examples',
          {
            $cond: [
              { $gt: [{ $strLenCP: trimmed('$example') }, 0] },
              [{ text: trimmed('$example'), translation: trimmed('$exampleTranslation') }],
              [],
            ],
          },
        ],
      },
    },
  },
  { $unset: ['example', 'exampleTranslation'] },
];
