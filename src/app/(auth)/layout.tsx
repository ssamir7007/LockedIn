import { Brand } from "@/components/brand";
import { Focus } from "lucide-react";

export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return <div className="min-h-screen lg:grid lg:grid-cols-2"><aside className="grid-pattern flex flex-col justify-between border-b border-white/10 bg-[#111514] p-6 lg:min-h-screen lg:border-r lg:border-b-0 lg:p-12"><Brand /><div className="my-16 hidden max-w-lg lg:block"><Focus size={48} className="mb-9 text-lime-300" /><h2 className="text-5xl leading-tight font-semibold tracking-tight">Your future isn’t<br />built in a day.<br /><span className="text-lime-300">It’s built daily.</span></h2><p className="mt-6 max-w-sm text-lg leading-relaxed text-zinc-400">Bring the ambition. We’ll help you find the next step.</p></div><p className="hidden text-sm text-zinc-500 lg:block">A focused space for your CS journey.</p></aside><main id="main" className="flex items-center justify-center px-6 py-12 lg:p-16">{children}</main></div>;
}
