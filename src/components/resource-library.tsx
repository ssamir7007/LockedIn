"use client";

import { useState } from "react";
import { ArrowUpRight, BookOpen, Search } from "lucide-react";
import { fieldLabels } from "@/lib/onboarding/schema";
import type { CatalogResource } from "@/lib/roadmap/schema";

const resourceFields = { ...fieldLabels, undecided: "CS foundations" };
const types = { course: "Course", book: "Book", practice: "Practice", roadmap: "Roadmap", article: "Article", video: "Video" };
const difficulties = { beginner: "Beginner", intermediate: "Intermediate", advanced: "Advanced" };
const costs = { free: "Free", freemium: "Freemium", paid: "Paid" };
const defaults = { search: "", field: "", type: "", difficulty: "", cost: "" };

export function ResourceLibrary({ resources, targetField }: { resources: CatalogResource[]; targetField: string | null }) {
  const [filters, setFilters] = useState(defaults);
  const hasFilters = Object.values(filters).some(Boolean);
  const query = filters.search.trim().toLowerCase();
  const matches = resources.filter((resource) => {
    const fieldLabel = resourceFields[resource.field as keyof typeof resourceFields] ?? resource.field;
    return `${resource.title} ${fieldLabel}`.toLowerCase().includes(query)
      && (!filters.field || resource.field === filters.field)
      && (!filters.type || resource.type === filters.type)
      && (!filters.difficulty || resource.difficulty === filters.difficulty)
      && (!filters.cost || resource.cost === filters.cost);
  });
  const pathLabel = targetField && targetField !== "undecided" ? fieldLabels[targetField as keyof typeof fieldLabels] : null;

  return <>
    <div className="flex flex-wrap items-end justify-between gap-6">
      <div><p className="eyebrow">LESS SEARCHING. MORE BUILDING.</p><h1 className="mt-4 text-4xl font-semibold tracking-tight sm:text-5xl">Your learning library.</h1><p className="mt-5 max-w-xl leading-relaxed text-zinc-400">Courses, practice, and guides to move your skills forward. Find your next resource, then put it to work.</p></div>
      <div className="rounded-2xl border border-lime-300/15 bg-lime-300/5 px-5 py-4"><BookOpen aria-hidden="true" className="mb-2 size-5 text-lime-300" /><span className="text-2xl font-semibold">{resources.length}</span><span className="ml-2 text-sm text-zinc-400">curated resources</span></div>
    </div>

    {resources.length === 0 ? <div className="notice mt-10"><h2 className="font-semibold">The library is getting ready.</h2><p className="mt-1">No resources are available yet. Please check back soon.</p></div> : <>
      <section aria-label="Filter resources" className="mt-10 rounded-2xl border border-white/10 bg-[#121515] p-5 sm:p-6">
        <label htmlFor="resource-search">Search resources</label>
        <div className="relative"><Search aria-hidden="true" className="pointer-events-none absolute top-4 left-4 size-5 text-zinc-500" /><input id="resource-search" type="search" placeholder="Try CS50, Python, or cybersecurity" value={filters.search} onChange={(event) => setFilters({ ...filters, search: event.target.value })} className="pl-12" /></div>
        <div className="mt-5 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {([
            ["field", "Field", resourceFields], ["type", "Type", types], ["difficulty", "Difficulty", difficulties], ["cost", "Cost", costs],
          ] as const).map(([key, label, options]) => <div key={key}><label htmlFor={`resource-${key}`}>{label}</label><select id={`resource-${key}`} value={filters[key]} onChange={(event) => setFilters({ ...filters, [key]: event.target.value })}><option value="">All {key === "difficulty" ? "levels" : `${key}s`}</option>{Object.entries(options).map(([value, name]) => <option key={value} value={value}>{name}</option>)}</select></div>)}
        </div>
        <div className="mt-5 flex flex-wrap items-center gap-3">
          {pathLabel && <button className="button-secondary" onClick={() => setFilters({ ...defaults, field: targetField! })}>For my path · {pathLabel}</button>}
          <button className="button-secondary" onClick={() => setFilters({ ...defaults, cost: "free" })}>Browse free resources</button>
          {hasFilters && <button className="min-h-12 px-3 text-sm text-zinc-300 underline underline-offset-4 hover:text-white" onClick={() => setFilters(defaults)}>Clear filters</button>}
        </div>
      </section>
      <div className="mt-8 flex flex-wrap items-center justify-between gap-3"><p role="status" className="text-sm text-zinc-400">{matches.length} of {resources.length} resources</p><p className="text-xs text-zinc-500">Sorted A–Z · Links open in a new tab</p></div>
      {matches.length === 0 ? <div className="mt-5 rounded-2xl border border-dashed border-white/15 px-6 py-14 text-center"><h2 className="text-xl font-semibold">No resources match yet.</h2><p className="mt-3 text-zinc-400">Try a broader search or clear a filter.</p><button className="button-secondary mt-6" onClick={() => setFilters(defaults)}>Show all resources</button></div> : <ul className="mt-5 grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        {matches.map((resource) => <li key={resource.id} className="flex flex-col rounded-2xl border border-white/10 bg-[#141717] p-6 transition-colors hover:border-lime-300/30">
          <div className="flex items-center justify-between gap-3"><span className="text-xs font-medium uppercase tracking-widest text-zinc-500">{types[resource.type as keyof typeof types]}</span><span className={`rounded-full px-3 py-1 text-xs ${resource.cost === "free" ? "bg-lime-300/10 text-lime-300" : "bg-white/5 text-zinc-300"}`}>{costs[resource.cost as keyof typeof costs]}</span></div>
          <h2 className="mt-6 text-xl font-semibold leading-snug">{resource.title}</h2>
          <p className="mt-3 text-sm text-zinc-400">{resourceFields[resource.field as keyof typeof resourceFields]}</p>
          <p className="mt-2 text-xs text-zinc-500">{difficulties[resource.difficulty as keyof typeof difficulties]}</p>
          <a href={resource.url} target="_blank" rel="noopener noreferrer" aria-label={`Open ${resource.title} (new tab)`} className="mt-7 flex min-h-12 items-center justify-between gap-3 border-t border-white/10 pt-4 text-sm font-medium text-lime-300 hover:text-lime-200"><span>Open resource</span><ArrowUpRight aria-hidden="true" className="size-4" /></a>
        </li>)}
      </ul>}
      <p className="mt-8 max-w-3xl text-xs leading-relaxed text-zinc-500">Free refers to the linked learning content; certificates, tools, or optional upgrades may cost extra. Freemium resources mix free and paid content. CS foundations are useful across fields. Availability and pricing can change.</p>
    </>}
  </>;
}
