/**
 * Moves every card from the old single example (`example` + `exampleTranslation`)
 * to the new list `examples: [{ text, translation }]` (up to 3 per word).
 *
 * Run from the backend folder:
 *   node --env-file=.env scripts/migrate-examples.mjs --dry-run   # only counts
 *   node --env-file=.env scripts/migrate-examples.mjs             # migrates
 * or pass the connection string directly:
 *   MONGODB_URI="mongodb+srv://..." node scripts/migrate-examples.mjs
 *
 * Safe to run more than once: cards already in the new format are left alone.
 * Cards that already have `examples` keep them; their old fields are just removed.
 */
import mongoose from 'mongoose';

const uri = process.env.MONGODB_URI ?? 'mongodb://localhost:27017/german-flashcards';
const dryRun = process.argv.includes('--dry-run');

const legacy = { $or: [{ example: { $exists: true } }, { exampleTranslation: { $exists: true } }] };
const missing = { examples: { $exists: false } };

const trimmed = (field) => ({ $trim: { input: { $ifNull: [field, ''] } } });

const migrate = [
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

await mongoose.connect(uri);
const cards = mongoose.connection.db.collection('cards');
try {
  const toMigrate = await cards.countDocuments(legacy);
  const withExample = await cards.countDocuments({ ...legacy, example: { $nin: [null, ''] } });
  const empty = await cards.countDocuments({ $nor: [legacy], ...missing });
  console.log(`Database: ${mongoose.connection.name}`);
  console.log(`Cards in the old format: ${toMigrate} (${withExample} with an example sentence)`);
  console.log(`Other cards without an examples list: ${empty}`);

  if (dryRun) {
    console.log('Dry run: nothing changed.');
  } else {
    const a = await cards.updateMany(legacy, migrate);
    const b = await cards.updateMany(missing, { $set: { examples: [] } });
    console.log(`Migrated ${a.modifiedCount} cards, added an empty list to ${b.modifiedCount}.`);
    const left = await cards.countDocuments(legacy);
    console.log(left ? `Warning: ${left} cards still use the old format.` : 'Done: no cards use the old format.');
  }
} finally {
  await mongoose.disconnect();
}
