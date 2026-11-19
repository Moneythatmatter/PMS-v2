"use client";

import { cn } from "@/lib/utils";

export function HrBone({ className }: { className?: string }) {
  return <div className={cn("animate-pulse rounded-md bg-slate-200/80", className)} />;
}

/** KPI summary cards shown above most HR list pages. */
export function HrKpiCardsSkeleton({ count = 4 }: { count?: number }) {
  return (
    <div
      className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4"
      aria-busy="true"
      aria-label="Loading summary"
    >
      {Array.from({ length: count }, (_, i) => (
        <div
          key={i}
          className="rounded-2xl border border-slate-200/80 bg-white p-4 shadow-sm"
        >
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0 flex-1 space-y-2">
              <HrBone className="h-3 w-24" />
              <HrBone className="h-7 w-16" />
            </div>
            <HrBone className="h-10 w-10 rounded-xl" />
          </div>
        </div>
      ))}
    </div>
  );
}

/** Search + filter toolbar placeholder. */
export function HrToolbarSkeleton() {
  return (
    <div
      className="flex flex-col gap-3 rounded-2xl border border-slate-200/80 bg-white p-3 shadow-sm sm:flex-row sm:items-center"
      aria-busy="true"
      aria-label="Loading filters"
    >
      <HrBone className="h-10 min-w-48 flex-1" />
      <div className="flex flex-wrap gap-2">
        <HrBone className="h-10 w-36" />
        <HrBone className="h-10 w-28" />
        <HrBone className="h-10 w-28" />
      </div>
    </div>
  );
}

/** Desktop table + mobile card list skeleton. */
export function HrTableSkeleton({
  rows = 6,
  columns = 6,
}: {
  rows?: number;
  columns?: number;
}) {
  return (
    <section
      className="overflow-hidden rounded-2xl border border-slate-200/80 bg-white shadow-sm"
      aria-busy="true"
      aria-label="Loading records"
    >
      <div className="space-y-0 divide-y divide-slate-100 md:hidden">
        {Array.from({ length: Math.min(rows, 4) }, (_, i) => (
          <div key={i} className="flex items-start gap-3 p-4">
            <HrBone className="h-11 w-11 shrink-0 rounded-xl" />
            <div className="min-w-0 flex-1 space-y-2">
              <HrBone className="h-4 w-40" />
              <HrBone className="h-3 w-56" />
              <div className="flex gap-2 pt-1">
                <HrBone className="h-5 w-20 rounded-full" />
                <HrBone className="h-5 w-24 rounded-full" />
              </div>
            </div>
          </div>
        ))}
      </div>

      <div className="hidden md:block">
        <div className="grid gap-3 border-b border-slate-100 bg-slate-50/80 px-4 py-3"
          style={{ gridTemplateColumns: `repeat(${columns}, minmax(0, 1fr))` }}
        >
          {Array.from({ length: columns }, (_, i) => (
            <HrBone key={i} className="h-3 w-20" />
          ))}
        </div>
        <div className="divide-y divide-slate-100">
          {Array.from({ length: rows }, (_, r) => (
            <div
              key={r}
              className="grid items-center gap-3 px-4 py-3.5"
              style={{ gridTemplateColumns: `repeat(${columns}, minmax(0, 1fr))` }}
            >
              {Array.from({ length: columns }, (_, c) => (
                <div key={c} className="flex items-center gap-2">
                  {c === 0 ? <HrBone className="h-9 w-9 shrink-0 rounded-xl" /> : null}
                  <div className="min-w-0 flex-1 space-y-1.5">
                    <HrBone className={cn("h-3.5", c === 0 ? "w-32" : "w-24")} />
                    {c <= 1 ? <HrBone className="h-2.5 w-20" /> : null}
                  </div>
                </div>
              ))}
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}

/** Full list page: KPI cards + toolbar + table. */
export function HrListPageSkeleton({
  kpiCount = 4,
  rows = 6,
  columns = 6,
}: {
  kpiCount?: number;
  rows?: number;
  columns?: number;
}) {
  return (
    <div className="space-y-4" aria-busy="true" aria-label="Loading page">
      <HrKpiCardsSkeleton count={kpiCount} />
      <HrToolbarSkeleton />
      <HrTableSkeleton rows={rows} columns={columns} />
    </div>
  );
}

/** Employee profile header + tabs + content panels. */
export function HrProfileSkeleton() {
  return (
    <div className="space-y-4" aria-busy="true" aria-label="Loading employee profile">
      <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-sm sm:p-6">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-start">
          <HrBone className="h-16 w-16 shrink-0 rounded-2xl sm:h-20 sm:w-20" />
          <div className="min-w-0 flex-1 space-y-3">
            <HrBone className="h-6 w-48" />
            <div className="flex flex-wrap gap-2">
              <HrBone className="h-5 w-24 rounded-full" />
              <HrBone className="h-5 w-20 rounded-full" />
              <HrBone className="h-5 w-28 rounded-full" />
            </div>
            <div className="flex flex-wrap gap-3 pt-1">
              <HrBone className="h-4 w-32" />
              <HrBone className="h-4 w-40" />
            </div>
          </div>
        </div>
        <div className="mt-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {Array.from({ length: 4 }, (_, i) => (
            <div key={i} className="rounded-xl border border-slate-100 bg-slate-50/80 p-3 space-y-2">
              <HrBone className="h-3 w-16" />
              <HrBone className="h-4 w-28" />
            </div>
          ))}
        </div>
      </div>

      <div className="flex gap-2 overflow-hidden border-b border-slate-200 pb-2">
        {Array.from({ length: 6 }, (_, i) => (
          <HrBone key={i} className="h-8 w-20 shrink-0 rounded-lg" />
        ))}
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        {Array.from({ length: 4 }, (_, i) => (
          <div
            key={i}
            className="rounded-2xl border border-slate-200/80 bg-white p-4 shadow-sm space-y-3"
          >
            <HrBone className="h-4 w-36" />
            <div className="space-y-2.5">
              <HrBone className="h-3.5 w-full" />
              <HrBone className="h-3.5 w-5/6" />
              <HrBone className="h-3.5 w-2/3" />
              <HrBone className="h-3.5 w-4/5" />
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
