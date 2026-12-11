# AI Page Summarizer

Paste a URL, and the app scrapes the page's main text and uses a free AI model (Groq, `openai/gpt-oss-120b` by default) to write a short summary with key points.

**Live demo:** _add your deployed link here_

## Tech stack

| Layer | Choice | Why |
| --- | --- | --- |
| Frontend | Next.js (React) | One project, one deploy |
| Backend | Next.js API route (`/api/summarize`) | Runs as a serverless function on Vercel |
| Scraping | `fetch` + Cheerio | Light, no headless browser needed |
| AI | Groq API (free tier) | Fast, generous free limits, no credit card |

## Run it locally

You need **Node.js 18.18 or newer** and a free Groq API key.

1. **Get a free API key** at https://console.groq.com/keys
2. **Clone and install**
   ```bash
   git clone <your-repo-url>
   cd ai-page-summarizer
   npm install
   ```
3. **Create the `.env` file** in the **project root** (the same folder as `package.json`):
   ```bash
   echo 'GROQ_API_KEY=your_groq_api_key_here' > .env
   ```
   Then open `.env` and set your key:
   ```
   GROQ_API_KEY=your_groq_api_key_here
   ```
4. **Start the app** (frontend and backend start together):
   ```bash
   npm run dev
   ```
5. Open http://localhost:3000, paste a URL, and click **Summarize**.

> The frontend (`app/page.js`) and backend (`app/api/summarize/route.js`) live in one Next.js app, so there is only one server to start. The backend is available at `POST http://localhost:3000/api/summarize` with body `{ "url": "https://..." }`.

Other commands: `npm test` runs the unit tests, `npm run build && npm start` runs the production build.

## Deploy to Vercel

1. Push this repo to GitHub.
2. Import it at https://vercel.com/new.
3. Under **Environment Variables**, add `GROQ_API_KEY`.
4. Click **Deploy**.

## How it works

```
Browser ──POST /api/summarize──▶ rate limit ▶ validate URL ▶ fetch HTML ▶ extract text ▶ Groq ▶ JSON
```

- `lib/security.js` validates the URL and blocks private/internal addresses (SSRF protection).
- `lib/scraper.js` downloads the page (10s timeout, 2 MB cap, max 3 redirects, each re-validated), removes nav/footer/scripts, picks the `article` or `main` element, dedupes text, and trims to 12,000 characters.
- `lib/summarizer.js` asks the model for strict JSON (`summary` + `keyPoints`) and handles rate-limit and timeout errors with friendly messages.
- `lib/cache.js` keeps recent results for 10 minutes so repeat URLs are instant and free.
- `lib/rateLimit.js` limits each IP to 10 requests/minute to protect the free key.

## Features

- Three reading modes: **Gist**, **Explain simply**, **Skeptic** (what's claimed vs. what's missing).
- Recent summaries are saved in your browser only (localStorage), never on the server.
- Optional `GROQ_MODEL` env var to swap models.

## Known limitations

- DNS rebinding: the host is validated, then `fetch` resolves it again. For hard guarantees, pin the validated IP in a custom dispatcher.

- Pages that render content only with JavaScript (SPAs) won't have text to scrape.
- Sites that block bots (Cloudflare, paywalls) return an error.
- The rate limiter is in-memory, so on serverless it is best-effort.
- Very long pages are truncated to the first ~12,000 characters before summarizing.
