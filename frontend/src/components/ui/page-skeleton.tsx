import { Skeleton } from "@/components/ui/skeleton";

interface TableRowsSkeletonProps {
  rows?: number;
  columns?: number;
}

/**
 * Skeleton rows for tables while loading data.
 */
export function TableRowsSkeleton({ rows = 8, columns = 5 }: TableRowsSkeletonProps) {
  const widths = ["w-28", "w-44", "w-36", "w-24", "w-20", "w-32"];
  return (
    <div className="w-full divide-y divide-border">
      {/* Table header bar */}
      <div className="flex items-center gap-4 px-4 py-3 bg-muted/40">
        {Array.from({ length: columns }).map((_, colIdx) => (
          <Skeleton
            key={`h-${colIdx}`}
            className={`h-3.5 ${colIdx === columns - 1 ? "ml-auto w-14" : widths[colIdx % widths.length]}`}
          />
        ))}
      </div>
      {/* Table body rows */}
      {Array.from({ length: rows }).map((_, rowIdx) => (
        <div key={`r-${rowIdx}`} className="flex items-center gap-4 px-4 py-3.5">
          {Array.from({ length: columns }).map((__, colIdx) => (
            <div
              key={`c-${colIdx}`}
              className={colIdx === columns - 1 ? "ml-auto flex items-center gap-1.5" : "space-y-1.5 flex-1"}
            >
              <Skeleton
                className={
                  colIdx === columns - 1
                    ? "h-7 w-16"
                    : `h-4 ${widths[(colIdx + rowIdx) % widths.length]} max-w-full`
                }
              />
              {colIdx < 2 && <Skeleton className="h-3 w-20 opacity-60" />}
            </div>
          ))}
        </div>
      ))}
    </div>
  );
}

/**
 * Full-page skeleton for index/list pages (Registrations, Visits, Billing, Patients, Master Data, etc.).
 */
export function TablePageSkeleton({
  showTabs = true,
  rows = 8,
  columns = 5,
}: {
  showTabs?: boolean;
  rows?: number;
  columns?: number;
}) {
  return (
    <div className="flex flex-1 w-full max-w-full min-w-0 flex-col gap-4 p-4 sm:p-5">
      {/* Page Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <Skeleton className="h-9 w-9 rounded-md shrink-0" />
          <div className="space-y-1.5">
            <Skeleton className="h-5 w-44" />
            <Skeleton className="h-3.5 w-64" />
          </div>
        </div>
        <div className="flex items-center gap-2">
          <Skeleton className="h-9 w-28" />
          <Skeleton className="h-9 w-36" />
        </div>
      </div>

      {/* Tabs strip */}
      {showTabs && (
        <div className="flex items-center gap-2 overflow-hidden border-b pb-2">
          <Skeleton className="h-8 w-24" />
          <Skeleton className="h-8 w-28" />
          <Skeleton className="h-8 w-24" />
          <Skeleton className="h-8 w-28" />
          <Skeleton className="h-8 w-24" />
        </div>
      )}

      {/* Search & filter bar */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Skeleton className="h-9 w-full sm:w-80" />
        <div className="flex items-center gap-2">
          <Skeleton className="h-9 w-28" />
          <Skeleton className="h-9 w-24" />
        </div>
      </div>

      {/* Table container */}
      <div className="rounded-md border bg-background overflow-hidden">
        <TableRowsSkeleton rows={rows} columns={columns} />
      </div>

      {/* Pagination footer */}
      <div className="flex items-center justify-between pt-1">
        <Skeleton className="h-4 w-40" />
        <div className="flex items-center gap-1.5">
          <Skeleton className="h-8 w-8" />
          <Skeleton className="h-8 w-8" />
          <Skeleton className="h-8 w-8" />
          <Skeleton className="h-8 w-8" />
        </div>
      </div>
    </div>
  );
}

/**
 * Layout skeleton for Medical Record page (/visits/:id).
 */
export function MedicalRecordSkeleton() {
  return (
    <div className="flex flex-1 w-full max-w-full min-w-0 flex-col gap-4 p-4 sm:p-5">
      {/* Patient Identity Banner */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-md border bg-background p-3.5">
        <div className="flex items-center gap-3">
          <Skeleton className="h-8 w-8" />
          <Skeleton className="h-9 w-9 rounded-md" />
          <div className="space-y-1.5">
            <div className="flex items-center gap-2">
              <Skeleton className="h-4 w-48" />
              <Skeleton className="h-5 w-20" />
              <Skeleton className="h-5 w-24" />
            </div>
            <Skeleton className="h-3.5 w-72" />
          </div>
        </div>
        <div className="flex items-center gap-2">
          <Skeleton className="h-8 w-8" />
          <Skeleton className="h-8 w-8" />
          <Skeleton className="h-8 w-8" />
          <Skeleton className="h-8 w-8" />
        </div>
      </div>

      {/* Two-column layout: left RM sidebar + right clinical form */}
      <div className="grid grid-cols-1 lg:grid-cols-[240px_1fr] gap-4 flex-1">
        {/* Left Tab Sidebar */}
        <div className="rounded-md border bg-background p-3 space-y-2.5 h-fit">
          <Skeleton className="h-3 w-20 mb-2" />
          {Array.from({ length: 10 }).map((_, idx) => (
            <div key={idx} className="flex items-center justify-between py-1">
              <div className="flex items-center gap-2">
                <Skeleton className="h-4 w-4" />
                <Skeleton className="h-3.5 w-28" />
              </div>
              <Skeleton className="h-4 w-6" />
            </div>
          ))}
        </div>

        {/* Right Clinical Content Area */}
        <div className="rounded-md border bg-background p-4 sm:p-5 space-y-5">
          <div className="flex items-center justify-between border-b pb-3">
            <div className="space-y-1.5">
              <Skeleton className="h-4 w-40" />
              <Skeleton className="h-3 w-64" />
            </div>
            <Skeleton className="h-8 w-28" />
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {Array.from({ length: 6 }).map((_, idx) => (
              <div key={idx} className="space-y-1.5">
                <Skeleton className="h-3.5 w-28" />
                <Skeleton className="h-9 w-full" />
              </div>
            ))}
          </div>
          <div className="space-y-1.5">
            <Skeleton className="h-3.5 w-36" />
            <Skeleton className="h-24 w-full" />
          </div>
        </div>
      </div>
    </div>
  );
}

/**
 * Layout skeleton for Dashboard & Logistics overview pages.
 */
export function DashboardSkeleton() {
  return (
    <div className="flex flex-1 w-full max-w-full min-w-0 flex-col gap-5 p-4 sm:p-5">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="space-y-1.5">
          <Skeleton className="h-6 w-48" />
          <Skeleton className="h-3.5 w-72" />
        </div>
        <div className="flex items-center gap-2">
          <Skeleton className="h-9 w-32" />
          <Skeleton className="h-9 w-24" />
        </div>
      </div>

      {/* 4 KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {Array.from({ length: 4 }).map((_, idx) => (
          <div key={idx} className="rounded-md border bg-background p-4 space-y-3">
            <div className="flex items-center justify-between">
              <Skeleton className="h-3.5 w-28" />
              <Skeleton className="h-8 w-8 rounded-md" />
            </div>
            <Skeleton className="h-7 w-24" />
            <Skeleton className="h-3 w-36" />
          </div>
        ))}
      </div>

      {/* Charts / Panels */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="rounded-md border bg-background p-4 space-y-4">
          <Skeleton className="h-4 w-44" />
          <Skeleton className="h-56 w-full" />
        </div>
        <div className="rounded-md border bg-background p-4 space-y-4">
          <Skeleton className="h-4 w-44" />
          <Skeleton className="h-56 w-full" />
        </div>
      </div>
    </div>
  );
}

/**
 * Layout skeleton for Detail / Create / Edit form pages.
 */
export function DetailFormSkeleton() {
  return (
    <div className="flex flex-1 w-full max-w-full min-w-0 flex-col gap-4 p-4 sm:p-5">
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <Skeleton className="h-8 w-8 rounded-[5px]" />
          <div className="space-y-1.5">
            <Skeleton className="h-5 w-48" />
            <Skeleton className="h-3.5 w-64" />
          </div>
        </div>
        <div className="flex items-center gap-2">
          <Skeleton className="h-8 w-24 rounded-[5px]" />
          <Skeleton className="h-8 w-28 rounded-[5px]" />
        </div>
      </div>
      <div className="w-full max-w-full rounded-[6px] border border-[var(--line)] bg-[var(--canvas)] p-5 space-y-5">
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {Array.from({ length: 9 }).map((_, idx) => (
            <div key={idx} className="space-y-1.5">
              <Skeleton className="h-3 w-28" />
              <Skeleton className="h-8 w-full rounded-[5px]" />
            </div>
          ))}
        </div>
        <div className="flex justify-end gap-2 pt-3 border-t border-[var(--line)]">
          <Skeleton className="h-8 w-24 rounded-[5px]" />
          <Skeleton className="h-8 w-32 rounded-[5px]" />
        </div>
      </div>
    </div>
  );
}

/**
 * Inner-content Suspense skeleton for use inside AppLayout (sidebar & header already visible).
 */
export function RouteContentSkeleton({ pathname }: { pathname?: string }) {
  const path = pathname ?? (typeof window !== "undefined" ? window.location.pathname : "");

  if (/^\/visits\/\d+/.test(path)) {
    return <MedicalRecordSkeleton />;
  }
  if (path === "/" || path.startsWith("/dashboard") || path.startsWith("/logistics")) {
    return <DashboardSkeleton />;
  }
  if (/\/(create|edit)$/.test(path) || /\/\d+$/.test(path) || /\/show\/\d+$/.test(path)) {
    return <DetailFormSkeleton />;
  }
  return <TablePageSkeleton />;
}

/**
 * Route-aware Suspense fallback for lazy-loaded pages in App.tsx.
 * Inspects window.location.pathname so the skeleton matches the target page layout.
 */
export function RouteSuspenseSkeleton() {
  const path = typeof window !== "undefined" ? window.location.pathname : "";

  if (path === "/login" || path.startsWith("/patient-portal/login")) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-background p-4">
        <div className="w-full max-w-sm rounded-lg border bg-background p-6 space-y-4">
          <div className="flex flex-col items-center gap-2">
            <Skeleton className="h-12 w-12 rounded-full" />
            <Skeleton className="h-5 w-40" />
            <Skeleton className="h-3.5 w-52" />
          </div>
          <div className="space-y-3 pt-2">
            <Skeleton className="h-9 w-full" />
            <Skeleton className="h-9 w-full" />
            <Skeleton className="h-10 w-full" />
          </div>
        </div>
      </div>
    );
  }

  let body: React.ReactNode;
  if (/^\/visits\/\d+/.test(path)) {
    body = <MedicalRecordSkeleton />;
  } else if (path === "/" || path.startsWith("/dashboard") || path.startsWith("/logistics")) {
    body = <DashboardSkeleton />;
  } else if (/\/(create|edit)$/.test(path)) {
    body = <DetailFormSkeleton />;
  } else {
    body = <TablePageSkeleton />;
  }

  return (
    <div className="flex min-h-screen w-full max-w-full bg-[var(--subtle)]">
      {/* Subtle collapsed icon-rail sidebar placeholder on desktop */}
      <div className="hidden md:flex w-12 shrink-0 flex-col items-center border-r border-[var(--line)] bg-[var(--rail)] py-3 gap-3">
        <Skeleton className="h-8 w-8 rounded-[6px]" />
        <div className="space-y-2 pt-2">
          {Array.from({ length: 9 }).map((_, idx) => (
            <Skeleton key={idx} className="h-7 w-7 rounded-[5px]" />
          ))}
        </div>
      </div>

      {/* Main area with top header placeholder */}
      <div className="flex flex-1 flex-col min-w-0 w-full max-w-full">
        <div className="h-12 border-b border-[var(--line)] bg-[var(--canvas)] px-4 flex items-center justify-between">
          <Skeleton className="h-4 w-44" />
          <div className="flex items-center gap-2">
            <Skeleton className="h-8 w-44 hidden sm:block rounded-[5px]" />
            <Skeleton className="h-8 w-24 rounded-[5px]" />
            <Skeleton className="h-8 w-8 rounded-[5px]" />
          </div>
        </div>
        {body}
      </div>
    </div>
  );
}
