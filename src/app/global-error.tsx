"use client";

/* eslint-disable @next/next/no-html-link-for-pages -- A full document navigation recovers from a failed root layout without relying on its router. */

export default function GlobalError({ retry }: { error: unknown; retry: () => void }) {
  return <html lang="en"><head><title>Something went wrong | LockedIn</title></head><body style={{ margin: 0, background: "#0c0d0d", color: "#f4f4f5", fontFamily: "Arial, sans-serif" }}><main style={{ maxWidth: 420, margin: "15vh auto", padding: 24 }}><h1>Let’s get you back on track.</h1><p role="alert" style={{ color: "#a1a1aa", lineHeight: 1.6 }}>The app couldn’t load. Try again, or return home and reopen your workspace.</p><button onClick={retry} style={{ padding: "14px 24px", borderRadius: 12, border: 0, background: "#bef264", color: "#17200b", fontWeight: 600, cursor: "pointer" }}>Try again</button><a href="/" style={{ display: "inline-block", padding: 16, color: "#bef264" }}>Back home</a></main></body></html>;
}
