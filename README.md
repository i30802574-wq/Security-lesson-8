# 📚 BookNest

A **teaching-friendly, production-ready** full-stack web application for
discovering, reviewing, and rating books — with AI recommendations powered by
Google Gemini.

Built with:

- **Frontend** — HTML5, CSS3, Vanilla JavaScript (no frameworks)
- **Backend** — Node.js + Express
- **Database** — Supabase (Postgres) with Row Level Security
- **AI** — Google Gemini via a secure backend proxy
- **Deploy** — Vercel-ready

---

## 1. Project overview

BookNest demonstrates real-world full-stack patterns:

| Concept                     | Where to see it in the code             |
| --------------------------- | ----------------------------------------|
| Frontend / backend split    | `index.html`, `script.js` ↔ `server.js` |
| Secure API keys (`.env`)    | `server.js`, `.env.example`             |
| CRUD via REST               | `/api/books`, `/api/reviews`            |
| Advanced feature: leaderboard | `/api/leaderboard`                    |
| AI proxy (never expose keys)| `POST /api/chat`                        |
| Supabase + RLS + policies   | `supabase.sql`                          |
| Local storage (favorites)   | `script.js`                             |

---

## 2. Installation

Requires **Node.js 18+**.

```bash
git clone <your-repo-url> booknest
cd booknest
npm install
```

## 3. Environment variables

Copy the example file and fill it in:

```bash
cp .env.example .env
```

```env
PORT=3000
SUPABASE_URL=https://YOUR-PROJECT-REF.supabase.co
SUPABASE_ANON_KEY=your-supabase-anon-public-key
GEMINI_API_KEY=your-gemini-api-key
GEMINI_MODEL=gemini-1.5-flash
```

> ⚠️ **Never commit `.env`.** It is already listed in `.gitignore`.

## 4. Running locally

```bash
npm start
# → http://localhost:3000
```

## 5. Creating the Supabase database

1. Go to <https://supabase.com> and create a free project.
2. In the sidebar open **SQL Editor** and paste the contents of
   [`supabase.sql`](./supabase.sql). Click **Run**.
3. In **Project Settings → API**, copy:
   - `Project URL` → `SUPABASE_URL`
   - `anon public` key → `SUPABASE_ANON_KEY`

### Row Level Security & policies

`supabase.sql` already:

- enables **RLS** on `books` and `reviews`
- grants read access to `anon` and `authenticated`
- creates public read/write policies (teaching demo)

For production, replace the "Anyone can …" policies with `auth.uid()` based
ones and add an `owner` column to each row.

## 6. Connecting the Gemini API

1. Create a key at <https://aistudio.google.com/app/apikey>.
2. Paste it into `.env` as `GEMINI_API_KEY`.
3. The browser calls `POST /api/chat`; the server adds the key and calls
   Gemini. The key is **never** sent to the frontend.

## 7. Deploying to Vercel

1. Push this repo to GitHub.
2. Import it in <https://vercel.com/new>.
3. Add the same environment variables in
   **Project → Settings → Environment Variables**.
4. Deploy. `vercel.json` routes all traffic to `server.js`, which serves
   both the static frontend and the API.

## 8. Project structure

```
.
├── index.html          # Semantic, responsive markup
├── style.css           # Mobile-first design system
├── script.js           # Frontend logic (fetch, forms, favorites)
├── server.js           # Express API + static server + Gemini proxy
├── supabase.sql        # Schema, grants, RLS, seed data
├── package.json
├── vercel.json         # Vercel routing
├── .env.example
├── .gitignore
└── README.md
```

## 9. API reference

| Method | Path                       | Description                     |
| ------ | -------------------------- | ------------------------------- |
| GET    | `/api/health`              | Liveness check                  |
| GET    | `/config`                  | Public config (no secrets)      |
| GET    | `/api/books?search&genre`  | List / filter books             |
| POST   | `/api/books`               | Create a book                   |
| PUT    | `/api/books/:id`           | Update a book                   |
| DELETE | `/api/books/:id`           | Delete a book                   |
| GET    | `/api/reviews?book_id`     | List reviews                    |
| POST   | `/api/reviews`             | Create a review                 |
| GET    | `/api/leaderboard`         | Top rated books (aggregated)    |
| POST   | `/api/chat`                | Ask Gemini (secure proxy)       |

## 10. Future improvements

- Add Supabase Auth (email or Google) and per-user favorites.
- Replace public RLS policies with owner-based ones.
- Add pagination and sorting to `/api/books`.
- Cache Gemini responses server-side.
- Add unit tests (Vitest / Jest) and CI (GitHub Actions).
- Progressive enhancement: offline support via a Service Worker.

---

Happy hacking! 💛
