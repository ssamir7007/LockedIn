"use client";
import Link from "next/link";
export default function ErrorPage({ retry }: { error: unknown; retry: () => void }) {
  return <main id="main" className="mx-auto flex min-h-screen max-w-md flex-col justify-center gap-5 px-6"><p className="eyebrow">A SMALL SETBACK</p><h1 className="text-3xl font-semibold">Let’s try that again.</h1><p role="alert" className="leading-relaxed text-zinc-400">We couldn’t load this page. Check your connection and try again.</p><button onClick={retry} className="button-primary">Try again</button><Link href="/dashboard" className="button-secondary">Back to dashboard</Link><Link href="/" className="text-center text-sm text-zinc-500 underline underline-offset-4">Back home</Link></main>;
}
