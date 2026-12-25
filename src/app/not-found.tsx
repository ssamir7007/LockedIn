import Link from "next/link";
export default function NotFound() {
  return <main id="main" className="flex min-h-screen flex-col items-center justify-center gap-6 px-6"><p className="eyebrow">404</p><h1 className="text-3xl font-semibold">This path doesn’t exist yet.</h1><Link href="/" className="button-primary">Back home</Link></main>;
}
