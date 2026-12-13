# Deutsch Karten: German flash cards

A small flash card website for learning German vocabulary.

- **frontend/**: Nuxt 4 (Vue 3), client-rendered, plain CSS
- **backend/**: NestJS 12 REST API with Mongoose
- **MongoDB** for storage (a `docker-compose.yml` is included)

## Features

- Accounts with a username and password. Anyone can create their own account from the login page, and each account has its own private decks and progress
- Decks of cards: German word, article (der/die/das, colour-coded blue/red/green), plural, word type, meaning, example sentence and its translation
- Flip-card study mode with keyboard shortcuts: **Space** flips, **→** “knew it”, **←** “didn't know”
- “Show meaning first” toggle to practise in the other direction
- Pronunciation button using the browser's German voice
- Spaced repetition with Leitner boxes: a known card moves up a box and comes back after 1, 3, 7, 14, then 30 days; a missed card goes back to box 0 and returns later in the same session
- Add, edit, search and delete your own words. Typing “der Hund” fills in the article automatically
- A picture on each card: upload an SVG, PNG, JPEG, WebP or GIF, or paste an image link. Photos are shrunk to 800px in the browser before saving
- Import and export decks:
  - **Export JSON** saves the whole deck, pictures included. Import it again on any account
  - **Export CSV** gives a spreadsheet (no pictures) for Excel or Google Sheets
  - **Import** takes either file. A CSV can use commas or semicolons, and a header row is optional (without one, the columns are german, article, meaning, example). Header names in English or German work, e.g. `Wort;Artikel;Bedeutung;Beispiel`
- Every new account starts with a deck of 32 everyday A1 words, each with an emoji picture

## Run it locally

You need Node.js 22+ and either Docker or a local MongoDB.

```bash
npm run install:all     # installs backend and frontend (backend needs --legacy-peer-deps)
npm run db              # starts MongoDB in Docker (skip if you have one running)
cp backend/.env.example backend/.env

npm run dev:api         # API on http://localhost:3001/api
npm run dev:web         # website on http://localhost:3000 (in a second terminal)
```

### Settings

`backend/.env`:

| Variable | Default | |
|---|---|---|
| `MONGODB_URI` | `mongodb://localhost:27017/german-flashcards` | Use a MongoDB Atlas URI to host the data in the cloud |
| `PORT` | `3001` | |
| `CORS_ORIGIN` | `http://localhost:3000` | Comma-separated list of allowed website origins |
| `JWT_SECRET` | dev-only value | Signs login tokens. **Required in production** (`NODE_ENV=production`); use a long random string |
| `SEED_STARTER_DECK` | `true` | Set `false` to skip the starter deck for new accounts |

Frontend: set `NUXT_PUBLIC_API_BASE` if the API isn't at `http://localhost:3001/api`.

## API

Every route except register and login needs `Authorization: Bearer <token>`.

| Method | Path | |
|---|---|---|
| POST | `/api/auth/register` | `{ username, password }` creates an account and returns `{ token, user }` |
| POST | `/api/auth/login` | `{ username, password }` returns `{ token, user }` |
| GET | `/api/auth/me` | The logged-in user |
| GET | `/api/decks` | Decks with total, due and learned counts |
| POST | `/api/decks` | `{ name, description? }` |
| GET / PATCH / DELETE | `/api/decks/:id` | Deleting a deck deletes its cards |
| GET | `/api/decks/:id/export` | The deck as an import file (JSON, pictures included) |
| POST | `/api/decks/import` | `{ deck: { name, description? }, cards: [...] }` creates a new deck |
| GET | `/api/decks/:id/cards` | All cards in a deck |
| POST | `/api/decks/:id/cards` | `{ german, meaning, article?, plural?, wordType?, example?, exampleTranslation?, image? }`. `image` is a `data:image/...;base64,` URL or an http(s) link |
| GET | `/api/decks/:id/study?limit=20&all=false` | Cards due now (or all cards with `all=true`) |
| PATCH / DELETE | `/api/cards/:id` | |
| POST | `/api/cards/:id/review` | `{ known: true \| false }` updates the spaced repetition schedule |

## Tests

```bash
cd backend
npm test            # spaced repetition unit tests
npm run test:e2e    # API tests (needs MongoDB; uses a separate test database)
```

## Notes

- Pictures are stored inside MongoDB with the card, which keeps backups and exports in one place. For a very large collection of photos, moving them to file storage (e.g. S3 or Cloudinary) would be the next step.
- SVGs are shown with `<img>` tags, so any scripts inside an SVG never run.
