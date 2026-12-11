"use client";

import { useEffect, useRef, useState } from "react";

const MODES = [
  { id: "gist", label: "Gist", hint: "Neutral and short" },
  { id: "eli5", label: "Explain simply", hint: "No jargon, with an analogy" },
  { id: "skeptic", label: "Skeptic", hint: "Claims vs. evidence" },
];
const EXAMPLES = [
  "https://en.wikipedia.org/wiki/Antikythera_mechanism",
  "https://en.wikipedia.org/wiki/Tardigrade",
];
const WPM = 230; // average adult reading speed
const STORE_KEY = "summaries:v1";
const MAX_HISTORY = 8;

const host = (u) => { try { return new URL(u).hostname.replace(/^www\./, ""); } catch { return u; } };
const countWords = (s) => s.split(/\s+/).filter(Boolean).length;

function minutesSaved(result) {
  const read = result.wordCount / WPM;
  const mine = countWords([result.summary, ...result.keyPoints].join(" ")) / WPM;
  return Math.max(0, Math.round(read - mine));
}

export default function Home() {
  const [url, setUrl] = useState("");
  const [mode, setMode] = useState("gist");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [result, setResult] = useState(null);
  const [copied, setCopied] = useState(false);
  const [history, setHistory] = useState([]);
  const abortRef = useRef(null);
  const resultRef = useRef(null);

  useEffect(() => {
    try { setHistory(JSON.parse(localStorage.getItem(STORE_KEY)) || []); } catch {}
  }, []);

  function remember(entry) {
    setHistory((prev) => {
      const next = [entry, ...prev.filter((h) => !(h.url === entry.url && h.mode === entry.mode))].slice(0, MAX_HISTORY);
      try { localStorage.setItem(STORE_KEY, JSON.stringify(next)); } catch {}
      return next;
    });
  }

  function clearHistory() {
    setHistory([]);
    try { localStorage.removeItem(STORE_KEY); } catch {}
  }

  async function run(targetUrl = url, targetMode = mode) {
    if (!targetUrl.trim()) return;
    abortRef.current?.abort(); // a newer request replaces an in-flight one
    const controller = new AbortController();
    abortRef.current = controller;

    setLoading(true);
    setError("");
    setResult(null);

    try {
      const res = await fetch("/api/summarize", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ url: targetUrl, mode: targetMode }),
        signal: controller.signal,
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || "Request failed.");
      setResult(data);
      remember({ ...data, at: Date.now() });
      requestAnimationFrame(() => resultRef.current?.focus());
    } catch (err) {
      if (err.name === "AbortError") return;
      setError(err.message || "Network error. Check your connection.");
    } finally {
      if (abortRef.current === controller) setLoading(false);
    }
  }

  async function pasteUrl() {
    try {
      const text = (await navigator.clipboard.readText()).trim();
      if (text) setUrl(text);
    } catch { /* clipboard permission denied: the field is still usable */ }
  }

  async function copySummary() {
    const text = [`${result.title} (${result.url})`, "", result.summary, ...result.keyPoints.map((p) => `- ${p}`)].join("\n");
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch { setError("Couldn't access the clipboard."); }
  }

  function openFromHistory(h) {
    setUrl(h.url);
    setMode(h.mode || "gist");
    setError("");
    setResult(h);
  }

  const saved = result ? minutesSaved(result) : 0;

  return (
    <main className="shell">
      <h1>Read less. Know the gist.</h1>
      <p className="lede">Paste a link to an article or docs page. Pick how you want it told.</p>

      <form className="search" onSubmit={(e) => { e.preventDefault(); if (!loading) run(); }}>
        <label htmlFor="url" className="sr-only">Page URL</label>
        <input
          id="url" type="text" inputMode="url" autoComplete="off" spellCheck={false}
          placeholder="https://example.com/some-article"
          value={url} onChange={(e) => setUrl(e.target.value)} disabled={loading}
        />
        <button type="button" className="ghost" onClick={pasteUrl} disabled={loading}>Paste</button>
        <button type="submit" disabled={loading || !url.trim()}>{loading ? "Reading..." : "Summarize"}</button>
      </form>

      <div className="modes" role="radiogroup" aria-label="Summary style">
        {MODES.map((m) => (
          <button
            key={m.id} type="button" role="radio" aria-checked={mode === m.id}
            className={`mode ${mode === m.id ? "on" : ""}`} title={m.hint}
            onClick={() => setMode(m.id)} disabled={loading}
          >{m.label}</button>
        ))}
      </div>

      {!result && !loading && !error && (
        <p className="try">
          No link handy? Try{" "}
          {EXAMPLES.map((ex, i) => (
            <span key={ex}>
              {i > 0 && " or "}
              <button type="button" className="link" onClick={() => { setUrl(ex); run(ex); }}>{host(ex) + "/" + ex.split("/").pop()}</button>
            </span>
          ))}
        </p>
      )}

      <div aria-live="polite">
        {loading && (
          <div className="skeleton" role="status">
            <span className="sr-only">Reading the page and writing your summary.</span>
            <i style={{ width: "55%" }} /><i /><i /><i style={{ width: "80%" }} />
          </div>
        )}

        {error && (
          <p className="error" role="alert">
            {error}{" "}
            {url.trim() && <button type="button" className="link" onClick={() => run()}>Retry</button>}
          </p>
        )}

        {result && (
          <article className="result" ref={resultRef} tabIndex={-1}>
            <header>
              <h2>{result.title}</h2>
              <a href={result.url} target="_blank" rel="noopener noreferrer">{host(result.url)}</a>
            </header>

            <p className="summary">{result.summary}</p>

            {result.keyPoints.length > 0 && (
              <ul>{result.keyPoints.map((p, i) => <li key={i}>{p}</li>)}</ul>
            )}

            <footer>
              <span>
                {result.wordCount.toLocaleString()} words read
                {saved > 0 && <strong> · about {saved} min saved</strong>}
                {result.cached && " · from cache"}
              </span>
              <button type="button" className="ghost" onClick={copySummary}>{copied ? "Copied" : "Copy"}</button>
            </footer>
          </article>
        )}
      </div>

      {history.length > 0 && (
        <section className="history" aria-label="Recent summaries">
          <div className="history-head">
            <h3>Recent</h3>
            <button type="button" className="link" onClick={clearHistory}>Clear</button>
          </div>
          <ul>
            {history.map((h) => (
              <li key={h.url + h.mode}>
                <button type="button" onClick={() => openFromHistory(h)}>
                  <span className="t">{h.title}</span>
                  <span className="m">{host(h.url)} · {MODES.find((m) => m.id === h.mode)?.label || "Gist"}</span>
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}
    </main>
  );
}
