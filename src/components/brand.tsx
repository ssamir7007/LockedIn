import Link from "next/link";
import { Focus } from "lucide-react";

export function Brand() {
  return <Link href="/" className="inline-flex items-center gap-2.5 text-xl font-bold tracking-tight" aria-label="LockedIn home"><span className="rounded-xl bg-lime-300 p-2 text-zinc-950"><Focus size={21} strokeWidth={2.5} /></span>LockedIn<span className="text-lime-300">.</span></Link>;
}
