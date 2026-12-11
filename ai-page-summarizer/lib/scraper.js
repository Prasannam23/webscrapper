import * as cheerio from "cheerio";
import { AppError } from "./errors.js";
import { assertSafeUrl } from "./security.js";

const TIMEOUT_MS = 10_000;
const MAX_BYTES = 2_000_000; // stop reading after ~2 MB of HTML
const MAX_REDIRECTS = 3;
const MAX_CHARS = 12_000; // keeps the prompt small, fast, and inside free-tier limits

const NOISE_SELECTORS =
  "script, style, noscript, svg, iframe, canvas, form, nav, footer, header, aside, " +
  "[role='navigation'], [role='banner'], [role='contentinfo'], [aria-hidden='true'], " +
  ".cookie, .cookies, .advert, .ads, .sidebar, .comments";

/** Download the page, following redirects manually so every hop is re-validated. */
export async function fetchHtml(inputUrl) {
  let current = inputUrl;

  for (let hop = 0; hop <= MAX_REDIRECTS; hop++) {
    const url = await assertSafeUrl(current);

    let res;
    try {
      res = await fetch(url, {
        redirect: "manual",
        signal: AbortSignal.timeout(TIMEOUT_MS),
        headers: {
          "User-Agent": "Mozilla/5.0 (compatible; PageSummarizer/1.0)",
          Accept: "text/html,application/xhtml+xml",
        },
      });
    } catch (err) {
      if (err.name === "TimeoutError") {
        throw new AppError("The website took too long to respond.", 504);
      }
      throw new AppError("Couldn't reach that website.", 502);
    }

    if (res.status >= 300 && res.status < 400 && res.headers.get("location")) {
      current = new URL(res.headers.get("location"), url).toString();
      continue;
    }

    if (!res.ok) {
      throw new AppError(`The website returned an error (HTTP ${res.status}).`, 502);
    }

    const type = res.headers.get("content-type") || "";
    if (!type.includes("text/html") && !type.includes("application/xhtml")) {
      throw new AppError("That URL isn't a web page (expected HTML).", 415);
    }

    return { html: await readLimited(res), finalUrl: url.toString() };
  }

  throw new AppError("Too many redirects.", 502);
}

/** Read the response body but give up after MAX_BYTES so huge pages can't hurt us. */
async function readLimited(res) {
  const reader = res.body.getReader();
  const chunks = [];
  let total = 0;

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    total += value.length;
    chunks.push(value);
    if (total >= MAX_BYTES) {
      await reader.cancel();
      break;
    }
  }

  const buf = Buffer.concat(chunks);
  const charset = /charset=["']?([\w-]+)/i.exec(res.headers.get("content-type") || "")?.[1] || "utf-8";
  try { return new TextDecoder(charset).decode(buf); } catch { return buf.toString("utf-8"); }
}

/** Pull the readable text out of an HTML document. */
export function extractContent(html) {
  const $ = cheerio.load(html);

  const title =
    $('meta[property="og:title"]').attr("content")?.trim() ||
    $("title").first().text().trim() ||
    $("h1").first().text().trim() ||
    "Untitled page";

  $(NOISE_SELECTORS).remove();

  // Prefer the semantic main-content container; fall back to the whole body.
  const root = ["article", "main", "[role='main']"]
    .map((sel) => $(sel).first())
    .find((el) => el.length && el.text().trim().length > 200) || $("body");

  const seen = new Set();
  const blocks = [];

  root.find("h1, h2, h3, h4, p, li, blockquote, pre, td").each((_, el) => {
    const text = $(el).text().replace(/\s+/g, " ").trim();
    const isHeading = /^h[1-4]$/i.test(el.tagName);
    // Short fragments are usually buttons or menu leftovers, so skip them.
    if (!text || (!isHeading && text.length < 40) || seen.has(text)) return;
    seen.add(text);
    blocks.push(isHeading ? `\n${text}` : text);
  });

  let text = blocks.join("\n").trim();
  const totalWords = text.split(/\s+/).filter(Boolean).length; // before truncation
  if (text.length > MAX_CHARS) {
    // Cut on a word boundary rather than mid-word.
    text = text.slice(0, MAX_CHARS).replace(/\s+\S*$/, "") + "…";
  }

  return { title, text, totalWords, wordCount: text.split(/\s+/).filter(Boolean).length };
}

export async function scrape(url) {
  const { html, finalUrl } = await fetchHtml(url);
  const content = extractContent(html);

  if (content.wordCount < 30) {
    throw new AppError(
      "Couldn't find enough text on that page. It may need JavaScript to load or be blocked.",
      422
    );
  }

  return { ...content, url: finalUrl };
}
