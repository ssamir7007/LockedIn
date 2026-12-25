import Link from "next/link";
import { Brand } from "@/components/brand";
import { SignOut } from "@/components/sign-out";

export function WorkspaceHeader({ current }: { current: "dashboard" | "roadmap" | "applications" | "resources" | "leetcode" | "interviews" | "explore" }) {
  return <header className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-5 px-6 py-7">
    <Brand />
    <nav aria-label="Workspace" className="order-3 flex w-full flex-wrap gap-x-5 gap-y-2 border-t border-white/10 pt-4 lg:order-none lg:w-auto lg:border-0 lg:pt-0">
      {(["dashboard", "roadmap", "applications", "resources", "leetcode", "interviews", "explore"] as const).map((page) => <Link key={page} href={`/${page}`} aria-current={current === page ? "page" : undefined} className={`py-1 text-sm capitalize ${current === page ? "text-lime-300" : "text-zinc-400 hover:text-white"}`}>{page === "leetcode" ? "LeetCode" : page === "applications" ? "Grad schools" : page}</Link>)}
    </nav>
    <SignOut />
  </header>;
}
