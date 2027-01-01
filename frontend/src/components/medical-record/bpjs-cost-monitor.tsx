import { useState, useEffect, useCallback, useRef } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import {
  ChevronDown,
  ChevronRight,
  Loader2,
  Plus,
  RefreshCw,
  SlidersHorizontal,
  X,
} from "lucide-react";
import { cn } from "@/lib/utils";
import {
  eklaimApi,
  type VisitTariffEstimateResponse,
  type SimulateTariffResponse,
} from "@/lib/api/eklaim";
import { icd10Api, icd9cmApi, type ICD10, type ICD9CM } from "@/lib/api/icd";
import { MEDICAL_RECORD_TAB_SAVED_EVENT } from "./tab-indicator";

interface BPJSCostMonitorProps {
  visitId: number;
  isBPJS: boolean;
}

function formatRupiah(value: number): string {
  const abs = Math.round(Math.abs(value || 0));
  const formatted = abs.toLocaleString("id-ID");
  return value < 0 ? `-Rp ${formatted}` : `Rp ${formatted}`;
}

function formatSignedRupiah(value: number): string {
  const abs = Math.round(Math.abs(value || 0));
  const formatted = abs.toLocaleString("id-ID");
  if (value > 0) return `+Rp ${formatted}`;
  if (value < 0) return `-Rp ${formatted}`;
  return "Rp 0";
}

function formatSourceLabel(source?: string): string {
  switch (source) {
    case "claim":
      return "Klaim E-Klaim";
    case "eklaim":
      return "Grouper E-Klaim";
    case "cache":
      return "Grouper E-Klaim (Cache)";
    case "history":
      return "Riwayat Klaim RS";
    case "no_diagnosis":
      return "Menunggu Diagnosa";
    default:
      return "Tidak Terhubung";
  }
}

function formatRelativeTime(iso?: string): string {
  if (!iso) return "";
  const ts = new Date(iso).getTime();
  if (Number.isNaN(ts)) return "";
  const diffSec = Math.max(0, Math.floor((Date.now() - ts) / 1000));
  if (diffSec < 60) return "baru saja";
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin} mnt lalu`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `${diffHr} jam lalu`;
  const diffDay = Math.floor(diffHr / 24);
  return `${diffDay} hari lalu`;
}

export function BPJSCostMonitor({ visitId, isBPJS }: BPJSCostMonitorProps) {
  const [data, setData] = useState<VisitTariffEstimateResponse | null>(null);
  const [initialLoading, setInitialLoading] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [sheetOpen, setSheetOpen] = useState(false);
  const [expandedCategories, setExpandedCategories] = useState<Record<string, boolean>>({});

  // What-If Simulator State
  const [simJenisRawat, setSimJenisRawat] = useState<"1" | "2">("2");
  const [simKelasRawat, setSimKelasRawat] = useState<"1" | "2" | "3">("3");
  const [simDiags, setSimDiags] = useState<Array<{ code: string; name?: string }>>([]);
  const [simProcs, setSimProcs] = useState<Array<{ code: string; name?: string }>>([]);
  const [diagQuery, setDiagQuery] = useState("");
  const [diagOptions, setDiagOptions] = useState<ICD10[]>([]);
  const [diagSearching, setDiagSearching] = useState(false);
  const [procQuery, setProcQuery] = useState("");
  const [procOptions, setProcOptions] = useState<ICD9CM[]>([]);
  const [procSearching, setProcSearching] = useState(false);
  const [simLoading, setSimLoading] = useState(false);
  const [simResult, setSimResult] = useState<SimulateTariffResponse | null>(null);
  const [simError, setSimError] = useState<string | null>(null);

  const debounceRef = useRef<number | null>(null);
  const hasLoadedOnceRef = useRef(false);

  const loadEstimate = useCallback(
    async (forceRefresh = false) => {
      if (!visitId || !isBPJS) return;
      if (!hasLoadedOnceRef.current) {
        setInitialLoading(true);
      } else {
        setRefreshing(true);
      }
      try {
        const res = await eklaimApi.getVisitTariffEstimate(visitId, forceRefresh);
        if (res && res.is_bpjs) {
          setData(res);
          hasLoadedOnceRef.current = true;
        }
      } catch {
        // Silent failure: never disrupt clinical workflow with error toasts
      } finally {
        setInitialLoading(false);
        setRefreshing(false);
      }
    },
    [visitId, isBPJS],
  );

  // Initial load on visit change
  useEffect(() => {
    hasLoadedOnceRef.current = false;
    setData(null);
    setSimResult(null);
    setSimError(null);
    if (isBPJS && visitId) {
      void loadEstimate(false);
    }
  }, [visitId, isBPJS, loadEstimate]);

  // Silent auto-refresh whenever clinical tabs save (diagnosis, procedure, medicine, lab, rad, etc.)
  useEffect(() => {
    if (!isBPJS || !visitId) return;

    const scheduleRefresh = () => {
      if (debounceRef.current) {
        window.clearTimeout(debounceRef.current);
      }
      debounceRef.current = window.setTimeout(() => {
        void loadEstimate(false);
      }, 450);
    };

    window.addEventListener(MEDICAL_RECORD_TAB_SAVED_EVENT, scheduleRefresh);
    window.addEventListener("medical-record-tabs-saved", scheduleRefresh);
    window.addEventListener("refresh-final-visit", scheduleRefresh);
    window.addEventListener("refresh-print-options", scheduleRefresh);

    return () => {
      if (debounceRef.current) {
        window.clearTimeout(debounceRef.current);
      }
      window.removeEventListener(MEDICAL_RECORD_TAB_SAVED_EVENT, scheduleRefresh);
      window.removeEventListener("medical-record-tabs-saved", scheduleRefresh);
      window.removeEventListener("refresh-final-visit", scheduleRefresh);
      window.removeEventListener("refresh-print-options", scheduleRefresh);
    };
  }, [visitId, isBPJS, loadEstimate]);

  // Seed simulator inputs whenever sheet opens from current visit data
  const openSheet = () => {
    if (data) {
      setSimJenisRawat(data.jenis_rawat === "1" ? "1" : "2");
      setSimKelasRawat(
        data.kelas_rawat === "1" || data.kelas_rawat === "2" ? data.kelas_rawat : "3",
      );
      setSimDiags(data.diagnoses.map((d) => ({ code: d.code, name: d.name })));
      setSimProcs(data.procedures.map((p) => ({ code: p.code, name: p.name })));
    }
    setSimResult(null);
    setSimError(null);
    setSheetOpen(true);
  };

  // Debounced ICD-10 search in simulator
  useEffect(() => {
    const q = diagQuery.trim();
    if (!sheetOpen || q.length < 2) {
      setDiagOptions([]);
      return;
    }
    const t = window.setTimeout(async () => {
      setDiagSearching(true);
      try {
        const list = await icd10Api.search({ search: q, limit: 8, valid_only: true });
        setDiagOptions(Array.isArray(list) ? list : []);
      } catch {
        setDiagOptions([]);
      } finally {
        setDiagSearching(false);
      }
    }, 250);
    return () => window.clearTimeout(t);
  }, [diagQuery, sheetOpen]);

  // Debounced ICD-9-CM search in simulator
  useEffect(() => {
    const q = procQuery.trim();
    if (!sheetOpen || q.length < 2) {
      setProcOptions([]);
      return;
    }
    const t = window.setTimeout(async () => {
      setProcSearching(true);
      try {
        const list = await icd9cmApi.search({ search: q, limit: 8, valid_only: true });
        setProcOptions(Array.isArray(list) ? list : []);
      } catch {
        setProcOptions([]);
      } finally {
        setProcSearching(false);
      }
    }, 250);
    return () => window.clearTimeout(t);
  }, [procQuery, sheetOpen]);

  const addSimDiag = (code: string, name?: string) => {
    const clean = code.trim().toUpperCase();
    if (!clean) return;
    setSimDiags((prev) =>
      prev.some((d) => d.code === clean) ? prev : [...prev, { code: clean, name }],
    );
    setDiagQuery("");
    setDiagOptions([]);
  };

  const addSimProc = (code: string, name?: string) => {
    const clean = code.trim().toUpperCase();
    if (!clean) return;
    setSimProcs((prev) =>
      prev.some((p) => p.code === clean) ? prev : [...prev, { code: clean, name }],
    );
    setProcQuery("");
    setProcOptions([]);
  };

  const runSimulation = async () => {
    if (simDiags.length === 0) {
      setSimError("Tambahkan minimal 1 kode ICD-10 terlebih dahulu.");
      return;
    }
    setSimLoading(true);
    setSimError(null);
    try {
      const res = await eklaimApi.simulateTariff({
        jenis_rawat: simJenisRawat,
        kelas_rawat: simKelasRawat,
        diagnoses: simDiags.map((d) => d.code),
        procedures: simProcs.map((p) => p.code),
      });
      setSimResult(res);
      if (res.estimate_source === "unavailable" && res.cbg_tariff <= 0) {
        setSimError(res.estimate_note || "Server E-Klaim tidak mengembalikan tarif untuk kombinasi ini.");
      }
    } catch (err: any) {
      setSimError(err?.response?.data?.error || "Gagal menjalankan simulasi tarif.");
    } finally {
      setSimLoading(false);
    }
  };

  const toggleCategory = (key: string) => {
    setExpandedCategories((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  if (!isBPJS) {
    return null;
  }

  // Initial subtle skeleton strip (same 38px height — zero layout shift)
  if (initialLoading && !data) {
    return (
      <div className="shrink-0 border-b border-[var(--line)] bg-[var(--subtle)] px-4 py-2 flex items-center justify-between text-xs text-[var(--ink-3)]">
        <div className="flex items-center gap-2">
          <span className="text-[10px] font-semibold uppercase tracking-wider">INA-CBG</span>
          <Loader2 className="h-3 w-3 animate-spin" />
          <span>Menghitung estimasi plafon &amp; tagihan berjalan...</span>
        </div>
      </div>
    );
  }

  if (!data) {
    return null;
  }

  const hasTariff = data.cbg_tariff > 0;
  const clampedPercent = Math.min(100, Math.max(0, data.usage_percent || 0));

  const barColorClass =
    data.status === "over"
      ? "bg-red-600"
      : data.status === "warning"
      ? "bg-amber-500"
      : "bg-emerald-600";

  const diffColorClass =
    data.status === "over"
      ? "text-red-700 dark:text-red-400"
      : data.status === "warning"
      ? "text-amber-700 dark:text-amber-400"
      : "text-emerald-700 dark:text-emerald-400";

  const stripTintClass =
    data.status === "over"
      ? "bg-red-50/40 dark:bg-red-950/15"
      : "bg-[var(--subtle)]";

  return (
    <>
      {/* Single-line clinical cost-control bar (~38px, flat, hairline border) */}
      <div
        className={cn(
          "shrink-0 border-b border-[var(--line)] px-4 py-1.5 transition-colors",
          stripTintClass,
        )}
      >
        <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1.5 text-xs">
          {/* Left: INA-CBG code + description (or quiet fallback state) */}
          <div className="flex items-center gap-2 min-w-0">
            <span className="shrink-0 text-[10px] font-semibold uppercase tracking-wider text-[var(--ink-3)]">
              INA-CBG
            </span>

            {hasTariff ? (
              <TooltipProvider delayDuration={200}>
                <Tooltip>
                  <TooltipTrigger asChild>
                    <button
                      type="button"
                      onClick={() => openSheet()}
                      className="flex items-center gap-1.5 min-w-0 text-left hover:underline decoration-[var(--line-strong)] underline-offset-2"
                    >
                      <span className="shrink-0 font-mono text-xs font-semibold text-[var(--ink)]">
                        {data.cbg_code}
                      </span>
                      {data.cbg_description && (
                        <>
                          <span className="text-[var(--ink-3)]">·</span>
                          <span className="truncate max-w-[180px] lg:max-w-[240px] xl:max-w-[320px] text-[var(--ink-2)]">
                            {data.cbg_description}
                          </span>
                        </>
                      )}
                    </button>
                  </TooltipTrigger>
                  <TooltipContent side="bottom" align="start" className="max-w-xs text-xs">
                    <div className="font-mono font-semibold">{data.cbg_code}</div>
                    {data.cbg_description && <div className="mt-0.5">{data.cbg_description}</div>}
                    <div className="mt-1 text-[11px] text-muted-foreground">
                      {data.jenis_rawat_label} · {data.kelas_rawat_label} · {formatSourceLabel(data.estimate_source)}
                    </div>
                  </TooltipContent>
                </Tooltip>
              </TooltipProvider>
            ) : data.status === "no_diagnosis" ? (
              <span className="text-[var(--ink-3)] truncate">
                Belum ada diagnosa ICD-10
              </span>
            ) : (
              <TooltipProvider delayDuration={200}>
                <Tooltip>
                  <TooltipTrigger asChild>
                    <span className="text-[var(--ink-3)] truncate cursor-help">
                      Estimasi E-Klaim tidak terhubung
                    </span>
                  </TooltipTrigger>
                  <TooltipContent side="bottom" align="start" className="max-w-xs text-xs">
                    {data.estimate_note || "Periksa koneksi atau konfigurasi server E-Klaim di menu Integrasi."}
                  </TooltipContent>
                </Tooltip>
              </TooltipProvider>
            )}
          </div>

          {/* Right: Numbers + hairline progress + delta + actions */}
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 shrink-0">
            {hasTariff && (
              <>
                <div className="flex items-baseline gap-1.5">
                  <span className="text-[11px] text-[var(--ink-3)]">Plafon</span>
                  <span className="font-mono tabular-nums font-semibold text-[var(--ink)]">
                    {formatRupiah(data.cbg_tariff)}
                  </span>
                </div>
                <span className="hidden sm:inline-block h-3.5 w-px bg-[var(--line)]" />
              </>
            )}

            <div className="flex items-center gap-2">
              <div className="flex items-baseline gap-1.5">
                <span className="text-[11px] text-[var(--ink-3)]">Tagihan RS</span>
                <span className="font-mono tabular-nums font-medium text-[var(--ink)]">
                  {formatRupiah(data.running_billing_total)}
                </span>
              </div>

              {hasTariff && (
                <div className="flex items-center gap-1.5">
                  <div className="w-16 h-1.5 bg-[var(--line)] overflow-hidden">
                    <div
                      className={cn("h-full transition-all duration-300", barColorClass)}
                      style={{ width: `${clampedPercent}%` }}
                    />
                  </div>
                  <span
                    className={cn(
                      "font-mono tabular-nums text-[11px] font-medium",
                      diffColorClass,
                    )}
                  >
                    {Math.round(data.usage_percent)}%
                  </span>
                </div>
              )}
            </div>

            {hasTariff && (
              <>
                <span className="hidden sm:inline-block h-3.5 w-px bg-[var(--line)]" />
                <div className={cn("flex items-baseline gap-1 font-mono tabular-nums font-semibold", diffColorClass)}>
                  <span className="font-sans text-[11px] font-normal">
                    {data.difference >= 0 ? "Sisa" : "Defisit"}
                  </span>
                  <span>{formatSignedRupiah(data.difference)}</span>
                </div>
              </>
            )}

            <div className="flex items-center gap-1 pl-1">
              {!hasTariff && (
                <button
                  type="button"
                  onClick={() => openSheet()}
                  className="inline-flex h-6 items-center gap-1 rounded-[4px] border border-[var(--line)] bg-[var(--canvas)] px-2 text-[11px] font-medium text-[var(--ink)] hover:bg-[var(--subtle)] transition-colors"
                >
                  <SlidersHorizontal className="h-3 w-3 text-[var(--ink-3)]" />
                  Simulasi
                </button>
              )}
              <button
                type="button"
                onClick={() => openSheet()}
                className="inline-flex h-6 items-center rounded-[4px] border border-[var(--line)] bg-[var(--canvas)] px-2 text-[11px] font-medium text-[var(--ink)] hover:bg-[var(--subtle)] transition-colors"
              >
                Rincian
              </button>
              <button
                type="button"
                onClick={() => void loadEstimate(true)}
                disabled={refreshing}
                title="Hitung ulang estimasi dari server E-Klaim"
                aria-label="Hitung ulang estimasi"
                className="inline-flex h-6 w-6 items-center justify-center rounded-[4px] border border-[var(--line)] bg-[var(--canvas)] text-[var(--ink-2)] hover:bg-[var(--subtle)] hover:text-[var(--ink)] disabled:opacity-50 transition-colors"
              >
                <RefreshCw className={cn("h-3 w-3", refreshing && "animate-spin")} />
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Right Slide-Over Detail & What-If Sheet (wide 2-column desktop layout, fits viewport without clipping) */}
      <Sheet open={sheetOpen} onOpenChange={setSheetOpen}>
        <SheetContent
          side="right"
          className="w-[95vw] max-w-[95vw] sm:max-w-[92vw] lg:max-w-[860px] p-0 gap-0 flex flex-col border-l border-[var(--line)] bg-[var(--canvas)] overflow-hidden"
        >
          <SheetHeader className="px-5 py-3 pr-12 border-b border-[var(--line)] bg-[var(--canvas)] space-y-0.5 text-left shrink-0">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="min-w-0">
                <SheetTitle className="text-sm font-semibold tracking-tight text-[var(--ink)]">
                  Kendali Biaya BPJS (INA-CBG)
                </SheetTitle>
                <SheetDescription className="text-[11px] font-mono text-[var(--ink-3)] truncate">
                  {data.jenis_rawat_label} · {data.kelas_rawat_label}
                  {data.sep_number ? ` · SEP ${data.sep_number}` : ""}
                  {data.kode_tarif ? ` · Tarif ${data.kode_tarif}` : ""}
                </SheetDescription>
              </div>
              <button
                type="button"
                onClick={() => void loadEstimate(true)}
                disabled={refreshing}
                className="inline-flex h-7 items-center gap-1.5 rounded-[4px] border border-[var(--line)] bg-[var(--subtle)] px-2.5 text-[11px] font-medium text-[var(--ink-2)] hover:text-[var(--ink)] disabled:opacity-50 transition-colors shrink-0"
              >
                <RefreshCw className={cn("h-3 w-3", refreshing && "animate-spin")} />
                Hitung Ulang
              </button>
            </div>
          </SheetHeader>

          <div className="flex-1 min-h-0 overflow-y-auto md:overflow-hidden grid grid-cols-1 md:grid-cols-[1.1fr_1fr] divide-y md:divide-y-0 md:divide-x divide-[var(--line)]">
            {/* LEFT COLUMN: Real-time Ledger + Breakdown Table */}
            <div className="min-w-0 flex flex-col min-h-0 md:overflow-y-auto divide-y divide-[var(--line)]">
              {/* Ledger Summary */}
              <div className="px-5 py-3.5 space-y-2.5 shrink-0">
                <div className="space-y-1.5 text-xs">
                  <div className="flex items-start justify-between gap-4">
                    <div className="min-w-0">
                      <div className="text-[var(--ink-2)]">Estimasi Plafon INA-CBG</div>
                      {hasTariff ? (
                        <div className="text-[11px] text-[var(--ink-3)] truncate mt-0.5">
                          <span className="font-mono font-semibold text-[var(--ink)]">{data.cbg_code}</span>
                          {data.cbg_description ? ` · ${data.cbg_description}` : ""}
                        </div>
                      ) : (
                        <div className="text-[11px] text-[var(--ink-3)] mt-0.5">
                          {data.status === "no_diagnosis"
                            ? "Isi diagnosa ICD-10 atau uji lewat Simulasi di kanan"
                            : data.estimate_note || "Server E-Klaim tidak terhubung"}
                        </div>
                      )}
                    </div>
                    <div className="font-mono tabular-nums font-semibold text-[var(--ink)] shrink-0">
                      {hasTariff ? formatRupiah(data.cbg_tariff) : "—"}
                    </div>
                  </div>

                  <div className="flex items-center justify-between gap-4">
                    <span className="text-[var(--ink-2)]">Tagihan RS Berjalan</span>
                    <span className="font-mono tabular-nums font-medium text-[var(--ink)]">
                      {formatRupiah(data.running_billing_total)}
                    </span>
                  </div>

                  <div className="flex items-center justify-between gap-4 pt-1.5 border-t border-[var(--line)]">
                    <span className="font-medium text-[var(--ink)]">
                      {hasTariff
                        ? data.difference >= 0
                          ? "Sisa Plafon"
                          : "Melebihi Plafon"
                        : "Selisih"}
                    </span>
                    <div className="flex items-baseline gap-2">
                      {hasTariff && (
                        <span className={cn("font-mono tabular-nums text-[11px]", diffColorClass)}>
                          ({Math.round(data.usage_percent)}%)
                        </span>
                      )}
                      <span
                        className={cn(
                          "font-mono tabular-nums font-semibold",
                          hasTariff ? diffColorClass : "text-[var(--ink-3)]",
                        )}
                      >
                        {hasTariff ? formatSignedRupiah(data.difference) : "—"}
                      </span>
                    </div>
                  </div>
                </div>

                {hasTariff && (
                  <div className="w-full h-1.5 bg-[var(--line)] overflow-hidden">
                    <div
                      className={cn("h-full transition-all duration-300", barColorClass)}
                      style={{ width: `${clampedPercent}%` }}
                    />
                  </div>
                )}

                <div className="text-[11px] text-[var(--ink-3)] truncate">
                  {formatSourceLabel(data.estimate_source)}
                  {data.cached_at ? ` · Diperbarui ${formatRelativeTime(data.cached_at)}` : ""}
                </div>
              </div>

              {/* Dense Breakdown Table (expandable per category) */}
              <div className="px-5 py-3.5 space-y-2 flex-1">
                <div className="flex items-center justify-between">
                  <h4 className="text-[11px] font-semibold uppercase tracking-wider text-[var(--ink-2)]">
                    Rincian Pos Tagihan Berjalan
                  </h4>
                  <span className="text-[11px] text-[var(--ink-3)]">
                    Klik pos untuk detail item
                  </span>
                </div>

                <div className="border border-[var(--line)] rounded-[5px] overflow-hidden">
                  <table className="w-full text-xs">
                    <thead>
                      <tr className="border-b border-[var(--line)] bg-[var(--subtle)] text-[10px] font-semibold uppercase tracking-wider text-[var(--ink-3)]">
                        <th className="py-1.5 pl-2.5 pr-2 text-left">Pos Layanan</th>
                        <th className="py-1.5 px-2 text-right">Item</th>
                        <th className="py-1.5 px-2 text-right">Nominal</th>
                        <th className="py-1.5 pl-2 pr-2.5 text-right w-14">%</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[var(--line)]/60">
                      {data.billing_breakdown.map((cat) => {
                        const isExpanded = !!expandedCategories[cat.key];
                        const hasItems = cat.count > 0;
                        return (
                          <FragmentCategoryRows
                            key={cat.key}
                            category={cat}
                            hasTariff={hasTariff}
                            hasItems={hasItems}
                            isExpanded={isExpanded}
                            onToggle={() => hasItems && toggleCategory(cat.key)}
                          />
                        );
                      })}
                    </tbody>
                    <tfoot>
                      <tr className="border-t border-[var(--line)] bg-[var(--subtle)] font-semibold text-[var(--ink)]">
                        <td className="py-2 pl-2.5 pr-2">Total Tagihan RS</td>
                        <td className="py-2 px-2 text-right font-mono tabular-nums text-[var(--ink-3)]">
                          {data.billing_breakdown.reduce((sum, c) => sum + c.count, 0)}
                        </td>
                        <td className="py-2 px-2 text-right font-mono tabular-nums">
                          {formatRupiah(data.running_billing_total)}
                        </td>
                        <td className="py-2 pl-2 pr-2.5 text-right font-mono tabular-nums text-[var(--ink-2)]">
                          {hasTariff ? `${Math.round(data.usage_percent)}%` : "—"}
                        </td>
                      </tr>
                    </tfoot>
                  </table>
                </div>
              </div>
            </div>

            {/* RIGHT COLUMN: Active Clinical Codes + Direct What-If Simulator */}
            <div className="min-w-0 flex flex-col min-h-0 md:overflow-y-auto divide-y divide-[var(--line)] bg-[var(--subtle)]/35">
              {/* Active Codes */}
              <div className="px-5 py-3.5 space-y-2 shrink-0 bg-[var(--canvas)]">
                <h4 className="text-[11px] font-semibold uppercase tracking-wider text-[var(--ink-2)]">
                  Kode Klinis Acuan Grouping
                </h4>

                <div className="space-y-1.5 text-xs">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="text-[11px] text-[var(--ink-3)] w-16 shrink-0">ICD-10</span>
                    {data.diagnoses.length > 0 ? (
                      data.diagnoses.map((d, idx) => (
                        <span
                          key={`${d.code}-${idx}`}
                          title={d.name}
                          className="inline-flex items-center gap-1 rounded-[4px] border border-[var(--line)] bg-[var(--subtle)] px-1.5 py-0.5 font-mono text-[11px] text-[var(--ink)]"
                        >
                          {idx === 0 && (
                            <span className="font-sans text-[10px] font-semibold text-[var(--ink-3)]">P</span>
                          )}
                          {d.code}
                        </span>
                      ))
                    ) : (
                      <span className="text-[11px] text-[var(--ink-3)]">Belum ada</span>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="text-[11px] text-[var(--ink-3)] w-16 shrink-0">ICD-9-CM</span>
                    {data.procedures.length > 0 ? (
                      data.procedures.map((p, idx) => (
                        <span
                          key={`${p.code}-${idx}`}
                          title={p.name}
                          className="inline-flex items-center rounded-[4px] border border-[var(--line)] bg-[var(--subtle)] px-1.5 py-0.5 font-mono text-[11px] text-[var(--ink)]"
                        >
                          {p.code}
                        </span>
                      ))
                    ) : (
                      <span className="text-[11px] text-[var(--ink-3)]">—</span>
                    )}
                  </div>
                </div>
              </div>

              {/* Direct What-If Simulator (always open in right pane — zero extra clicks/scroll) */}
              <div className="px-5 py-3.5 space-y-3 flex-1">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5">
                    <SlidersHorizontal className="h-3.5 w-3.5 text-[var(--ink-3)]" />
                    <h4 className="text-[11px] font-semibold uppercase tracking-wider text-[var(--ink-2)]">
                      Simulasi Perubahan Kode
                    </h4>
                  </div>
                  <span className="text-[11px] text-[var(--ink-3)]">Tidak mengubah RM</span>
                </div>

                {/* Jenis Rawat & Kelas Rawat */}
                <div className="grid grid-cols-2 gap-2">
                  <div className="space-y-1">
                    <label className="text-[10px] font-semibold uppercase tracking-wider text-[var(--ink-3)]">
                      Jenis Rawat
                    </label>
                    <div className="grid grid-cols-2 border border-[var(--line)] rounded-[4px] overflow-hidden text-[11px]">
                      <button
                        type="button"
                        onClick={() => setSimJenisRawat("1")}
                        className={cn(
                          "py-1 text-center transition-colors",
                          simJenisRawat === "1"
                            ? "bg-[var(--ink)] text-[var(--canvas)] font-medium"
                            : "bg-[var(--canvas)] text-[var(--ink-2)] hover:bg-[var(--subtle)]",
                        )}
                      >
                        Ranap
                      </button>
                      <button
                        type="button"
                        onClick={() => setSimJenisRawat("2")}
                        className={cn(
                          "py-1 text-center border-l border-[var(--line)] transition-colors",
                          simJenisRawat === "2"
                            ? "bg-[var(--ink)] text-[var(--canvas)] font-medium"
                            : "bg-[var(--canvas)] text-[var(--ink-2)] hover:bg-[var(--subtle)]",
                        )}
                      >
                        Rajal
                      </button>
                    </div>
                  </div>

                  <div className="space-y-1">
                    <label className="text-[10px] font-semibold uppercase tracking-wider text-[var(--ink-3)]">
                      Kelas Rawat
                    </label>
                    <div className="grid grid-cols-3 border border-[var(--line)] rounded-[4px] overflow-hidden text-[11px]">
                      {(["1", "2", "3"] as const).map((kls, i) => (
                        <button
                          key={kls}
                          type="button"
                          onClick={() => setSimKelasRawat(kls)}
                          className={cn(
                            "py-1 text-center transition-colors",
                            i > 0 && "border-l border-[var(--line)]",
                            simKelasRawat === kls
                              ? "bg-[var(--ink)] text-[var(--canvas)] font-medium"
                              : "bg-[var(--canvas)] text-[var(--ink-2)] hover:bg-[var(--subtle)]",
                          )}
                        >
                          Kls {kls}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>

                {/* ICD-10 Simulation Input */}
                <div className="space-y-1.5">
                  <label className="text-[10px] font-semibold uppercase tracking-wider text-[var(--ink-3)]">
                    Diagnosa ICD-10 (kode pertama = Primer)
                  </label>
                  {simDiags.length > 0 && (
                    <div className="flex flex-wrap gap-1">
                      {simDiags.map((d, idx) => (
                        <span
                          key={d.code}
                          title={d.name || d.code}
                          className="inline-flex items-center gap-1 rounded-[4px] border border-[var(--line)] bg-[var(--canvas)] px-1.5 py-0.5 font-mono text-[11px] text-[var(--ink)]"
                        >
                          {idx === 0 && (
                            <span className="font-sans text-[10px] font-semibold text-[var(--ink-3)]">P</span>
                          )}
                          {d.code}
                          <button
                            type="button"
                            onClick={() => setSimDiags((prev) => prev.filter((x) => x.code !== d.code))}
                            className="text-[var(--ink-3)] hover:text-[var(--ink)]"
                            aria-label={`Hapus ${d.code}`}
                          >
                            <X className="h-3 w-3" />
                          </button>
                        </span>
                      ))}
                    </div>
                  )}
                  <div className="relative">
                    <div className="flex gap-1">
                      <Input
                        value={diagQuery}
                        onChange={(e) => setDiagQuery(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === "Enter" && diagQuery.trim()) {
                            e.preventDefault();
                            if (diagOptions.length > 0) {
                              addSimDiag(diagOptions[0].code, diagOptions[0].display);
                            } else {
                              addSimDiag(diagQuery);
                            }
                          }
                        }}
                        placeholder="Cari kode / nama ICD-10 (cth: K29.7, E11.9)"
                        className="h-7 rounded-[4px] text-xs bg-[var(--canvas)]"
                      />
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        className="h-7 rounded-[4px] px-2 text-xs bg-[var(--canvas)]"
                        disabled={!diagQuery.trim()}
                        onClick={() => addSimDiag(diagQuery)}
                      >
                        <Plus className="h-3.5 w-3.5" />
                      </Button>
                    </div>
                    {(diagSearching || diagOptions.length > 0) && (
                      <div className="absolute z-20 mt-1 w-full max-h-44 overflow-y-auto rounded-[4px] border border-[var(--line)] bg-[var(--canvas)] shadow-sm">
                        {diagSearching ? (
                          <div className="px-2.5 py-2 text-[11px] text-[var(--ink-3)] flex items-center gap-1.5">
                            <Loader2 className="h-3 w-3 animate-spin" />
                            Mencari ICD-10...
                          </div>
                        ) : (
                          diagOptions.map((opt) => (
                            <button
                              key={opt.id}
                              type="button"
                              onClick={() => addSimDiag(opt.code, opt.display)}
                              className="w-full px-2.5 py-1.5 text-left text-xs hover:bg-[var(--subtle)] flex items-baseline gap-2 border-b border-[var(--line)]/40 last:border-b-0"
                            >
                              <span className="font-mono font-semibold text-[var(--ink)] shrink-0">
                                {opt.code}
                              </span>
                              <span className="truncate text-[var(--ink-2)]">{opt.display}</span>
                            </button>
                          ))
                        )}
                      </div>
                    )}
                  </div>
                </div>

                {/* ICD-9-CM Simulation Input */}
                <div className="space-y-1.5">
                  <label className="text-[10px] font-semibold uppercase tracking-wider text-[var(--ink-3)]">
                    Prosedur ICD-9-CM (opsional)
                  </label>
                  {simProcs.length > 0 && (
                    <div className="flex flex-wrap gap-1">
                      {simProcs.map((p) => (
                        <span
                          key={p.code}
                          title={p.name || p.code}
                          className="inline-flex items-center gap-1 rounded-[4px] border border-[var(--line)] bg-[var(--canvas)] px-1.5 py-0.5 font-mono text-[11px] text-[var(--ink)]"
                        >
                          {p.code}
                          <button
                            type="button"
                            onClick={() => setSimProcs((prev) => prev.filter((x) => x.code !== p.code))}
                            className="text-[var(--ink-3)] hover:text-[var(--ink)]"
                            aria-label={`Hapus ${p.code}`}
                          >
                            <X className="h-3 w-3" />
                          </button>
                        </span>
                      ))}
                    </div>
                  )}
                  <div className="relative">
                    <div className="flex gap-1">
                      <Input
                        value={procQuery}
                        onChange={(e) => setProcQuery(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === "Enter" && procQuery.trim()) {
                            e.preventDefault();
                            if (procOptions.length > 0) {
                              addSimProc(procOptions[0].code, procOptions[0].display);
                            } else {
                              addSimProc(procQuery);
                            }
                          }
                        }}
                        placeholder="Cari kode / nama ICD-9-CM (cth: 99.18, 88.76)"
                        className="h-7 rounded-[4px] text-xs bg-[var(--canvas)]"
                      />
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        className="h-7 rounded-[4px] px-2 text-xs bg-[var(--canvas)]"
                        disabled={!procQuery.trim()}
                        onClick={() => addSimProc(procQuery)}
                      >
                        <Plus className="h-3.5 w-3.5" />
                      </Button>
                    </div>
                    {(procSearching || procOptions.length > 0) && (
                      <div className="absolute z-20 mt-1 w-full max-h-44 overflow-y-auto rounded-[4px] border border-[var(--line)] bg-[var(--canvas)] shadow-sm">
                        {procSearching ? (
                          <div className="px-2.5 py-2 text-[11px] text-[var(--ink-3)] flex items-center gap-1.5">
                            <Loader2 className="h-3 w-3 animate-spin" />
                            Mencari ICD-9-CM...
                          </div>
                        ) : (
                          procOptions.map((opt) => (
                            <button
                              key={opt.id}
                              type="button"
                              onClick={() => addSimProc(opt.code, opt.display)}
                              className="w-full px-2.5 py-1.5 text-left text-xs hover:bg-[var(--subtle)] flex items-baseline gap-2 border-b border-[var(--line)]/40 last:border-b-0"
                            >
                              <span className="font-mono font-semibold text-[var(--ink)] shrink-0">
                                {opt.code}
                              </span>
                              <span className="truncate text-[var(--ink-2)]">{opt.display}</span>
                            </button>
                          ))
                        )}
                      </div>
                    )}
                  </div>
                </div>

                <div className="flex items-center justify-end gap-2 pt-0.5">
                  <Button
                    type="button"
                    variant="brand"
                    size="sm"
                    className="h-7 rounded-[4px] px-3 text-xs"
                    disabled={simLoading || simDiags.length === 0}
                    onClick={() => void runSimulation()}
                  >
                    {simLoading ? (
                      <>
                        <Loader2 className="mr-1.5 h-3 w-3 animate-spin" />
                        Menghitung...
                      </>
                    ) : (
                      "Hitung Simulasi"
                    )}
                  </Button>
                </div>

                {simError && (
                  <div className="text-[11px] text-red-700 dark:text-red-400 border-t border-[var(--line)] pt-2">
                    {simError}
                  </div>
                )}

                {simResult && simResult.cbg_tariff > 0 && (
                  <div className="rounded-[5px] border border-[var(--line)] bg-[var(--canvas)] p-3 space-y-1.5 text-xs">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[var(--ink-3)]">Saat Ini</span>
                      <span className="font-mono tabular-nums text-[var(--ink-2)]">
                        {hasTariff
                          ? `${data.cbg_code} · ${formatRupiah(data.cbg_tariff)}`
                          : "Belum ada estimasi"}
                      </span>
                    </div>
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="font-medium text-[var(--ink)]">Hasil Simulasi</div>
                        <div className="text-[11px] text-[var(--ink-3)] truncate">
                          <span className="font-mono font-semibold text-[var(--ink)]">
                            {simResult.cbg_code}
                          </span>
                          {simResult.cbg_description ? ` · ${simResult.cbg_description}` : ""}
                        </div>
                      </div>
                      <div className="text-right font-mono tabular-nums shrink-0">
                        <div className="font-semibold text-[var(--ink)]">
                          {formatRupiah(simResult.cbg_tariff)}
                        </div>
                        {hasTariff && (
                          <div
                            className={cn(
                              "text-[11px]",
                              simResult.cbg_tariff - data.cbg_tariff >= 0
                                ? "text-emerald-700 dark:text-emerald-400"
                                : "text-red-700 dark:text-red-400",
                            )}
                          >
                            {formatSignedRupiah(simResult.cbg_tariff - data.cbg_tariff)}
                          </div>
                        )}
                      </div>
                    </div>
                    <div className="flex items-center justify-between gap-2 text-[11px] pt-1.5 border-t border-[var(--line)]/60">
                      <span className="text-[var(--ink-3)]">Proyeksi thd. Tagihan RS saat ini</span>
                      <span
                        className={cn(
                          "font-mono tabular-nums font-semibold",
                          simResult.cbg_tariff - data.running_billing_total >= 0
                            ? "text-emerald-700 dark:text-emerald-400"
                            : "text-red-700 dark:text-red-400",
                        )}
                      >
                        {formatSignedRupiah(simResult.cbg_tariff - data.running_billing_total)}
                      </span>
                    </div>
                  </div>
                )}
              </div>
            </div>
          </div>
        </SheetContent>
      </Sheet>
    </>
  );
}

function FragmentCategoryRows({
  category,
  hasTariff,
  hasItems,
  isExpanded,
  onToggle,
}: {
  category: VisitTariffEstimateResponse["billing_breakdown"][number];
  hasTariff: boolean;
  hasItems: boolean;
  isExpanded: boolean;
  onToggle: () => void;
}) {
  return (
    <>
      <tr
        onClick={onToggle}
        className={cn(
          "transition-colors",
          hasItems ? "cursor-pointer hover:bg-[var(--subtle)]/70" : "text-[var(--ink-3)]",
        )}
      >
        <td className="py-2 pl-2.5 pr-2">
          <div className="flex items-center gap-1.5">
            {hasItems ? (
              isExpanded ? (
                <ChevronDown className="h-3 w-3 shrink-0 text-[var(--ink-3)]" />
              ) : (
                <ChevronRight className="h-3 w-3 shrink-0 text-[var(--ink-3)]" />
              )
            ) : (
              <span className="w-3 shrink-0" />
            )}
            <span className={cn(hasItems ? "font-medium text-[var(--ink)]" : "text-[var(--ink-3)]")}>
              {category.label}
            </span>
          </div>
        </td>
        <td className="py-2 px-2 text-right font-mono tabular-nums text-[var(--ink-3)]">
          {category.count > 0 ? category.count : "—"}
        </td>
        <td className="py-2 px-2 text-right font-mono tabular-nums text-[var(--ink)]">
          {category.amount > 0 ? formatRupiah(category.amount) : "—"}
        </td>
        <td className="py-2 pl-2 pr-2.5 text-right font-mono tabular-nums text-[var(--ink-3)]">
          {hasTariff && category.amount > 0 ? `${Math.round(category.percent_cbg)}%` : "—"}
        </td>
      </tr>

      {isExpanded && category.items.length > 0 && (
        <tr className="bg-[var(--subtle)]/50">
          <td colSpan={4} className="p-0">
            <div className="divide-y divide-[var(--line)]/40 pl-7 pr-2.5 py-1">
              {category.items.map((item, idx) => (
                <div
                  key={`${category.key}-${idx}`}
                  className="py-1 flex items-baseline justify-between gap-3 text-[11px]"
                >
                  <div className="min-w-0">
                    <span className="text-[var(--ink-2)]">{item.description}</span>
                    <span className="ml-1.5 font-mono text-[10px] text-[var(--ink-3)]">
                      {item.quantity} {item.unit || "x"} × {formatRupiah(item.unit_price)}
                    </span>
                  </div>
                  <span className="font-mono tabular-nums text-[var(--ink)] shrink-0">
                    {formatRupiah(item.subtotal)}
                  </span>
                </div>
              ))}
            </div>
          </td>
        </tr>
      )}
    </>
  );
}
