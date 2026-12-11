import { NextResponse } from "next/server";
import { AppError } from "@/lib/errors";
import { isRateLimited } from "@/lib/rateLimit";
import { cacheGet, cacheSet } from "@/lib/cache";
import { scrape } from "@/lib/scraper";
import { summarize, MODES } from "@/lib/summarizer";

export const runtime = "nodejs";
export const maxDuration = 45; // seconds (scrape + AI call)

export async function POST(request) {
  try {
    const ip = request.headers.get("x-forwarded-for")?.split(",")[0].trim() || "local";
    if (isRateLimited(ip)) {
      throw new AppError("Too many requests. Please wait a minute.", 429);
    }

    const body = await request.json().catch(() => null);
    let url = typeof body?.url === "string" ? body.url.trim() : "";
    if (!url) throw new AppError("Please enter a URL.", 400);
    if (url.length > 2048) throw new AppError("That URL is too long.", 400);
    // Be forgiving: "example.com/post" -> https://example.com/post
    if (!/^[a-z][a-z0-9+.-]*:\/\//i.test(url)) url = `https://${url}`;
    const mode = Object.hasOwn(MODES, body?.mode) ? body.mode : "gist";

    const key = `${mode}|${url}`;
    const hit = cacheGet(key);
    if (hit) return NextResponse.json({ ...hit, cached: true });

    const page = await scrape(url);
    const { summary, keyPoints } = await summarize(page, mode);
    if (!summary) throw new AppError("The AI returned an empty summary. Try again.", 502);

    const result = {
      title: page.title,
      url: page.url,
      wordCount: page.totalWords,
      summary,
      keyPoints,
      mode,
    };
    cacheSet(key, result);
    return NextResponse.json(result);
  } catch (err) {
    if (err instanceof AppError) {
      const headers = err.status === 429 ? { "Retry-After": "30" } : undefined;
      return NextResponse.json({ error: err.message }, { status: err.status, headers });
    }
    console.error("Unexpected error:", err);
    return NextResponse.json({ error: "Something went wrong on our side." }, { status: 500 });
  }
}
