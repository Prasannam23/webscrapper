import { NextResponse } from "next/server";
import { AppError } from "@/lib/errors";
import { isRateLimited } from "@/lib/rateLimit";
import { scrape } from "@/lib/scraper";
import { summarize } from "@/lib/summarizer";

export const runtime = "nodejs";
export const maxDuration = 45; // seconds (scrape + AI call)

export async function POST(request) {
  try {
    const ip = request.headers.get("x-forwarded-for")?.split(",")[0].trim() || "local";
    if (isRateLimited(ip)) {
      throw new AppError("Too many requests. Please wait a minute.", 429);
    }

    const body = await request.json().catch(() => null);
    const url = typeof body?.url === "string" ? body.url.trim() : "";
    if (!url) throw new AppError("Please enter a URL.", 400);

    const page = await scrape(url);
    const { summary, keyPoints } = await summarize(page);

    return NextResponse.json({
      title: page.title,
      url: page.url,
      wordCount: page.wordCount,
      summary,
      keyPoints,
    });
  } catch (err) {
    if (err instanceof AppError) {
      return NextResponse.json({ error: err.message }, { status: err.status });
    }
    console.error("Unexpected error:", err);
    return NextResponse.json({ error: "Something went wrong on our side." }, { status: 500 });
  }
}
