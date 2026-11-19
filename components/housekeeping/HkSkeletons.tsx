"use client";

import { cn } from "@/lib/utils";

export function HkBone({ className }: { className?: string }) {
  return <div className={cn("animate-pulse rounded-md bg-slate-200/80", className)} />;
}

/** KPI / stat cards. */
export function HkKpiCardsSkeleton({ count = 4 }: { count?: number }) {
  return (
    <div
      className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4 lg:gap-6"
      aria-busy="true"
      aria-label="Loading summary"
    >
      {Array.from({ length: count }, (_, i) => (
        <div
          key={i}
          className="rounded-2xl border border-slate-200/80 bg-white p-3 shadow-sm sm:p-5"
        >
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0 flex-1 space-y-2">
              <HkBone className="h-3 w-20" />
              <HkBone className="h-7 w-14" />
            </div>
            <HkBone className="h-8 w-8 rounded-lg" />
          </div>
        </div>
      ))}
    </div>
  );
}

/** Search + filter toolbar. */
export function HkToolbarSkeleton() {
  return (
    <div
      className="flex flex-col gap-3 rounded-xl border border-slate-200 bg-white p-3 shadow-sm sm:flex-row sm:items-center"
      aria-busy="true"
      aria-label="Loading filters"
    >
      <HkBone className="h-10 min-w-48 flex-1" />
      <div className="flex flex-wrap gap-2">
        <HkBone className="h-10 w-36" />
        <HkBone className="h-10 w-28" />
        <HkBone className="h-10 w-28" />
      </div>
    </div>
  );
}

/** Desktop table skeleton. */
export function HkTableSkeleton({
  rows = 6,
  columns = 6,
}: {
  rows?: number;
  columns?: number;
}) {
  return (
    <section
      className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm"
      aria-busy="true"
      aria-label="Loading records"
    >
      <div className="hidden border-b border-slate-100 bg-slate-50/80 px-4 py-3 md:grid md:gap-3"
        style={{ gridTemplateColumns: `repeat(${columns}, minmax(0, 1fr))` }}
      >
        {Array.from({ length: columns }, (_, i) => (
          <HkBone key={i} className="h-3 w-16" />
        ))}
      </div>
      <div className="divide-y divide-slate-100">
        {Array.from({ length: rows }, (_, r) => (
          <div
            key={r}
            className="grid items-center gap-3 px-4 py-3.5"
            style={{ gridTemplateColumns: `repeat(${Math.min(columns, 4)}, minmax(0, 1fr))` }}
          >
            {Array.from({ length: Math.min(columns, 4) }, (_, c) => (
              <div key={c} className="space-y-1.5">
                <HkBone className={cn("h-3.5", c === 0 ? "w-28" : "w-20")} />
                {c === 0 ? <HkBone className="h-2.5 w-16" /> : null}
              </div>
            ))}
          </div>
        ))}
      </div>
    </section>
  );
}

/** Room status board: floor sections with room tiles. */
export function HkRoomBoardSkeleton({
  floors = 2,
  roomsPerFloor = 8,
}: {
  floors?: number;
  roomsPerFloor?: number;
}) {
  return (
    <div className="space-y-6" aria-busy="true" aria-label="Loading room status">
      <HkToolbarSkeleton />
      <div className="flex flex-wrap gap-2">
        {Array.from({ length: 6 }, (_, i) => (
          <HkBone key={i} className="h-8 w-20 rounded-full" />
        ))}
      </div>
      {Array.from({ length: floors }, (_, f) => (
        <div key={f} className="space-y-3">
          <HkBone className="h-4 w-28" />
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 md:grid-cols-6 lg:grid-cols-8">
            {Array.from({ length: roomsPerFloor }, (_, i) => (
              <div
                key={i}
                className="flex h-[76px] flex-col rounded-xl border border-slate-200 bg-white p-3"
              >
                <div className="flex items-start justify-between">
                  <HkBone className="h-4 w-10" />
                  <HkBone className="h-2 w-2 rounded-full" />
                </div>
                <div className="mt-auto space-y-1.5">
                  <HkBone className="h-2.5 w-14" />
                  <HkBone className="h-2.5 w-20" />
                </div>
              </div>
            ))}
          </div>
        </div>
      ))}
    </div>
  );
}

/** Card list used on room cleaning / queue pages. */
export function HkCardListSkeleton({ cards = 5 }: { cards?: number }) {
  return (
    <div className="space-y-3" aria-busy="true" aria-label="Loading tasks">
      {Array.from({ length: cards }, (_, i) => (
        <div
          key={i}
          className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm"
        >
          <div className="flex items-start gap-3">
            <HkBone className="h-11 w-11 shrink-0 rounded-xl" />
            <div className="min-w-0 flex-1 space-y-2">
              <div className="flex flex-wrap items-center gap-2">
                <HkBone className="h-4 w-24" />
                <HkBone className="h-5 w-16 rounded-full" />
                <HkBone className="h-5 w-14 rounded-full" />
              </div>
              <HkBone className="h-3 w-40" />
              <HkBone className="h-3 w-56" />
            </div>
            <HkBone className="h-8 w-20 rounded-lg" />
          </div>
        </div>
      ))}
    </div>
  );
}

/** Full list page: KPI + toolbar + table. */
export function HkListPageSkeleton({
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
      <HkKpiCardsSkeleton count={kpiCount} />
      <HkToolbarSkeleton />
      <HkTableSkeleton rows={rows} columns={columns} />
    </div>
  );
}

/** Dashboard: KPI grid + section cards. */
export function HkDashboardSkeleton() {
  return (
    <div className="min-w-0 space-y-4 sm:space-y-6 lg:space-y-8" aria-busy="true" aria-label="Loading dashboard">
      <HkKpiCardsSkeleton count={4} />
      <div className="grid gap-4 lg:grid-cols-2">
        {Array.from({ length: 4 }, (_, i) => (
          <div
            key={i}
            className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm space-y-3"
          >
            <HkBone className="h-4 w-36" />
            <div className="space-y-2">
              <HkBone className="h-3.5 w-full" />
              <HkBone className="h-3.5 w-5/6" />
              <HkBone className="h-3.5 w-2/3" />
              <HkBone className="h-3.5 w-4/5" />
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
