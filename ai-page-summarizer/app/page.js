"use client";

import { useState } from "react";

export default function Home() {
  const [url, setUrl] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [result, setResult] = useState(null);
  const [copied, setCopied] = useState(false);

  async function handleSubmit(e) {
    e.preventDefault();
    if (loading) return;

    setLoading(true);
    setError("");
    setResult(null);

    try {
      const res = await fetch("/api/summarize", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ url }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Request failed.");
      setResult(data);
    } catch (err) {
      setError(err.message || "Network error. Check your connection.");
    } finally {
      setLoading(false);
    }
  }

  async function copySummary() {
    const text = [result.summary, ...result.keyPoints.map((p) => `- ${p}`)].join("\n");
    await navigator.clipboard.writeText(text);
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  }

  return (
    <main className="shell">
      <h1>Read less. Know the gist.</h1>
      <p className="lede">Paste a link to an article or docs page and get a short summary.</p>

      <form className="search" onSubmit={handleSubmit}>
        <label htmlFor="url" className="sr-only">Page URL</label>
        <input
          id="url"
          type="url"
          inputMode="url"
          placeholder="https://example.com/some-article"
          value={url}
          onChange={(e) => setUrl(e.target.value)}
          required
          disabled={loading}
        />
        <button type="submit" disabled={loading || !url.trim()}>
          {loading ? "Loading..." : "Summarize"}
        </button>
      </form>

      <div aria-live="polite">
        {loading && (
          <div className="status" role="status">
            <span className="spinner" aria-hidden="true" />
            Loading... reading the page and writing your summary.
          </div>
        )}

        {error && (
          <p className="error" role="alert">{error}</p>
        )}

        {result && (
          <article className="result">
            <header>
              <h2>{result.title}</h2>
              <a href={result.url} target="_blank" rel="noopener noreferrer">
                {new URL(result.url).hostname}
              </a>
            </header>

            <p className="summary">{result.summary}</p>

            {result.keyPoints.length > 0 && (
              <ul>
                {result.keyPoints.map((point, i) => (
                  <li key={i}>{point}</li>
                ))}
              </ul>
            )}

            <footer>
              <span>Summarized from about {result.wordCount.toLocaleString()} words</span>
              <button type="button" className="ghost" onClick={copySummary}>
                {copied ? "Copied" : "Copy summary"}
              </button>
            </footer>
          </article>
        )}
      </div>
    </main>
  );
}
