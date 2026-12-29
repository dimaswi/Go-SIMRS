import { useState, useEffect, useCallback } from "react";
import { useNavigate } from "react-router-dom";
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
  SheetDescription,
} from "@/components/ui/sheet";
import { Button } from "@/components/ui/button";
import {
  ChevronLeft,
  ChevronRight,
  ExternalLink,
  AlertTriangle,
  Activity,
  Pill,
  FlaskConical,
  ScanLine,
  ClipboardCheck,
  CheckCircle2,
  Clock,
  Droplets,
  Loader2,
  Stethoscope,
  RefreshCw,
} from "lucide-react";
import { bedsideApi, type BedsideSummary } from "@/lib/api/buildings";
import type { VisiteBedPatient } from "@/lib/api/visite";
import { CPPTForm } from "@/components/medical-record/cppt-form";
import { MedicineOrderForm } from "@/components/medical-record/medicine-order-form";
import { LaboratoryOrderForm } from "@/components/medical-record/laboratory-order-form";
import { RadiologyOrderForm } from "@/components/medical-record/radiology-order-form";
import { cn } from "@/lib/utils";
import { format } from "date-fns";
import { id as idLocale } from "date-fns/locale";

export type VisiteDrawerTab = "summary" | "cppt" | "medicine" | "support";

interface VisiteDrawerProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  patient: VisiteBedPatient | null;
  currentIndex: number;
  totalCount: number;
  onPrev: () => void;
  onNext: () => void;
  onVisiteUpdated: () => void;
  initialTab?: VisiteDrawerTab;
}

function formatShortDateTime(value?: string): string {
  if (!value) return "-";
  try {
    return format(new Date(value), "dd MMM HH:mm", { locale: idLocale });
  } catch {
    return value;
  }
}

export function VisiteDrawer({
  open,
  onOpenChange,
  patient,
  currentIndex,
  totalCount,
  onPrev,
  onNext,
  onVisiteUpdated,
  initialTab = "summary",
}: VisiteDrawerProps) {
  const navigate = useNavigate();
  const [activeTab, setActiveTab] = useState<VisiteDrawerTab>(initialTab);
  const [supportSubTab, setSupportSubTab] = useState<"lab" | "rad">("lab");
  const [summary, setSummary] = useState<BedsideSummary | null>(null);
  const [loadingSummary, setLoadingSummary] = useState(false);
  const [summaryError, setSummaryError] = useState<string | null>(null);
  const [dirty, setDirty] = useState(false);

  const loadSummary = useCallback(async (visitId: number) => {
    try {
      setLoadingSummary(true);
      setSummaryError(null);
      const res = await bedsideApi.getSummary(visitId);
      setSummary(res.data?.data ?? null);
    } catch (err: any) {
      setSummary(null);
      setSummaryError(err?.response?.data?.error || "Gagal memuat ringkasan pasien");
    } finally {
      setLoadingSummary(false);
    }
  }, []);

  useEffect(() => {
    if (open && patient?.visit_id) {
      setActiveTab(initialTab);
      setDirty(false);
      loadSummary(patient.visit_id);
    }
  }, [open, patient?.visit_id, initialTab, loadSummary]);

  const handleClose = (nextOpen: boolean) => {
    if (!nextOpen && dirty) {
      onVisiteUpdated();
      setDirty(false);
    }
    onOpenChange(nextOpen);
  };

  const handleTabChange = (next: VisiteDrawerTab) => {
    if (activeTab === "cppt" && next === "summary" && patient?.visit_id) {
      loadSummary(patient.visit_id);
      onVisiteUpdated();
    }
    if (next === "cppt" || next === "medicine" || next === "support") {
      setDirty(true);
    }
    setActiveTab(next);
  };

  // Extract latest vitals safely (handles both systolic/systolic_bp and blood_pressure)
  const rawVitals: any = summary?.latest_vitals || null;
  const displayBP =
    rawVitals?.blood_pressure ||
    (rawVitals?.systolic && rawVitals?.diastolic
      ? `${rawVitals.systolic}/${rawVitals.diastolic}`
      : rawVitals?.systolic_bp && rawVitals?.diastolic_bp
        ? `${rawVitals.systolic_bp}/${rawVitals.diastolic_bp}`
        : patient?.latest_bp || "-");
  const displayHR = rawVitals?.heart_rate ?? patient?.latest_hr ?? null;
  const displayTemp = rawVitals?.temperature ?? patient?.latest_temp ?? null;
  const displayRR = rawVitals?.respiratory_rate ?? null;
  const displaySpO2 = rawVitals?.oxygen_saturation ?? patient?.latest_spo2 ?? null;
  const tempNum = typeof displayTemp === "string" ? parseFloat(displayTemp.replace(",", ".")) : Number(displayTemp);

  const genderLabel =
    patient?.gender === "L" || patient?.gender === "male"
      ? "Laki-laki"
      : patient?.gender === "P" || patient?.gender === "female"
        ? "Perempuan"
        : patient?.gender || "-";

  const hasAllergy = (summary?.allergies?.length || 0) > 0 || (patient?.allergy_count || 0) > 0;

  return (
    <Sheet open={open} onOpenChange={handleClose}>
      <SheetContent
        side="right"
        className="w-[96vw] sm:max-w-[1220px] xl:max-w-[1340px] p-0 flex flex-col gap-0 bg-[var(--canvas)] border-l border-[var(--line-strong)] overflow-hidden"
      >
        {patient ? (
          <>
            {/* Sticky Header */}
            <SheetHeader className="shrink-0 bg-[var(--subtle)] border-b border-[var(--line)] px-5 py-3.5 space-y-2">
              <div className="flex flex-wrap items-center gap-2 pr-8">
                <SheetTitle className="text-[15px] font-bold tracking-[-0.015em] text-[var(--ink)]">
                  {patient.name}
                </SheetTitle>

                {patient.visited_today ? (
                  <span className="inline-flex items-center gap-1 rounded-[4px] border border-[var(--wa)]/30 bg-[var(--wa-tint)] px-2 py-0.5 text-[11px] font-medium text-[var(--wa)]">
                    <CheckCircle2 className="h-3 w-3" />
                    Sudah Visite
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1 rounded-[4px] border border-amber-300 bg-amber-50 px-2 py-0.5 text-[11px] font-medium text-amber-800">
                    <Clock className="h-3 w-3" />
                    Belum Visite Hari Ini
                  </span>
                )}

                {hasAllergy && (
                  <span className="inline-flex items-center gap-1 rounded-[4px] border border-rose-300 bg-rose-50 px-2 py-0.5 text-[11px] font-medium text-rose-700">
                    <AlertTriangle className="h-3 w-3" />
                    Alergi ({summary?.allergies?.length || patient.allergy_count})
                  </span>
                )}
              </div>

              <SheetDescription className="text-[12px] text-[var(--ink-2)] flex flex-wrap items-center gap-x-2 gap-y-0.5">
                <span className="font-mono text-[11.5px] font-medium text-[var(--ink)]">
                  RM {patient.medical_record_number}
                </span>
                <span className="text-[var(--ink-3)]">·</span>
                <span>{genderLabel}</span>
                {patient.age !== undefined && patient.age > 0 && (
                  <>
                    <span className="text-[var(--ink-3)]">·</span>
                    <span>{patient.age} thn</span>
                  </>
                )}
                {patient.insurance_type && (
                  <>
                    <span className="text-[var(--ink-3)]">·</span>
                    <span className="uppercase font-medium text-[var(--ink)]">
                      {patient.insurance_type}
                    </span>
                  </>
                )}
                <span className="text-[var(--ink-3)]">·</span>
                <span>Hari ke-{summary?.days_of_stay || patient.days_of_stay || 1}</span>
              </SheetDescription>

              {/* Location + Bed Navigation Strip */}
              <div className="flex flex-wrap items-center justify-between gap-2 pt-1.5 border-t border-[var(--line)]">
                <div className="flex flex-wrap items-center gap-2 text-[11.5px] text-[var(--ink-2)]">
                  <span className="inline-flex items-center rounded-[4px] border border-[var(--line)] bg-[var(--canvas)] px-2 py-0.5 font-medium text-[var(--ink)]">
                    {patient.room_name}
                    {patient.unit_name ? ` — ${patient.unit_name}` : ""}
                    {patient.bed_number ? ` · Bed ${patient.bed_number}` : ""}
                  </span>
                  {patient.doctor_name && (
                    <span className="inline-flex items-center gap-1 text-[var(--ink-2)]">
                      <Stethoscope className="h-3.5 w-3.5 text-[var(--ink-3)]" />
                      <span>{patient.doctor_name}</span>
                    </span>
                  )}
                </div>

                <div className="flex items-center gap-1.5">
                  <div className="inline-flex items-center rounded-[5px] border border-[var(--line)] bg-[var(--canvas)] overflow-hidden">
                    <button
                      type="button"
                      onClick={onPrev}
                      disabled={totalCount <= 1 || currentIndex <= 0}
                      className="inline-flex items-center gap-1 px-2 py-1 text-[11.5px] font-medium text-[var(--ink-2)] hover:bg-[var(--hover)] hover:text-[var(--ink)] disabled:opacity-40 disabled:pointer-events-none transition-colors"
                      title="Bed Sebelumnya"
                    >
                      <ChevronLeft className="h-3.5 w-3.5" />
                      <span className="hidden sm:inline">Sebelumnya</span>
                    </button>
                    <span className="px-2 py-1 text-[11px] font-mono text-[var(--ink-3)] border-x border-[var(--line)] bg-[var(--subtle)]">
                      {currentIndex >= 0 ? currentIndex + 1 : 0}/{totalCount}
                    </span>
                    <button
                      type="button"
                      onClick={onNext}
                      disabled={totalCount <= 1 || currentIndex >= totalCount - 1}
                      className="inline-flex items-center gap-1 px-2 py-1 text-[11.5px] font-medium text-[var(--ink-2)] hover:bg-[var(--hover)] hover:text-[var(--ink)] disabled:opacity-40 disabled:pointer-events-none transition-colors"
                      title="Bed Berikutnya"
                    >
                      <span className="hidden sm:inline">Berikutnya</span>
                      <ChevronRight className="h-3.5 w-3.5" />
                    </button>
                  </div>

                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    className="h-7 px-2.5 text-[11.5px] rounded-[5px]"
                    onClick={() => {
                      handleClose(false);
                      navigate(`/visits/${patient.visit_id}`);
                    }}
                  >
                    <span>RM Lengkap</span>
                    <ExternalLink className="h-3 w-3 ml-1" />
                  </Button>
                </div>
              </div>
            </SheetHeader>

            {/* Underlined Tabs */}
            <div className="shrink-0 bg-[var(--canvas)] border-b border-[var(--line)] px-5 flex flex-wrap items-center justify-between gap-2 overflow-hidden">
              <div className="flex flex-wrap items-center gap-5">
                {(
                  [
                    { id: "summary", label: "Ringkasan", icon: Activity },
                    { id: "cppt", label: "CPPT Visite", icon: ClipboardCheck },
                    { id: "medicine", label: "Order Obat", icon: Pill },
                    { id: "support", label: "Lab & Radiologi", icon: FlaskConical },
                  ] as const
                ).map((tab) => {
                  const Icon = tab.icon;
                  const active = activeTab === tab.id;
                  return (
                    <button
                      key={tab.id}
                      type="button"
                      onClick={() => handleTabChange(tab.id)}
                      className={cn(
                        "relative flex items-center gap-1.5 py-2.5 text-[12.5px] font-medium whitespace-nowrap transition-colors",
                        active
                          ? "text-[var(--wa)]"
                          : "text-[var(--ink-2)] hover:text-[var(--ink)]"
                      )}
                    >
                      <Icon className="h-3.5 w-3.5" />
                      <span>{tab.label}</span>
                      {active && (
                        <span className="pointer-events-none absolute inset-x-0 bottom-0 h-[2px] bg-[var(--wa)]" />
                      )}
                    </button>
                  );
                })}
              </div>

              {activeTab === "summary" && (
                <button
                  type="button"
                  onClick={() => loadSummary(patient.visit_id)}
                  className="inline-flex items-center gap-1 text-[11.5px] text-[var(--ink-3)] hover:text-[var(--ink)] py-1"
                  title="Muat ulang ringkasan"
                >
                  <RefreshCw className={cn("h-3 w-3", loadingSummary && "animate-spin")} />
                  <span>Segarkan</span>
                </button>
              )}
            </div>

            {/* Body */}
            <div className="flex-1 min-w-0 overflow-y-auto overflow-x-hidden bg-[var(--canvas)]">
              {activeTab === "summary" && (
                <div className="divide-y divide-[var(--line)]">
                  {loadingSummary && !summary ? (
                    <div className="flex items-center justify-center py-16 text-[13px] text-[var(--ink-3)] gap-2">
                      <Loader2 className="h-4 w-4 animate-spin" />
                      <span>Memuat ringkasan pasien...</span>
                    </div>
                  ) : summaryError ? (
                    <div className="px-5 py-6 text-[13px] text-rose-700 bg-rose-50/60">
                      {summaryError}
                    </div>
                  ) : (
                    <>
                      {/* 1. Alergi Banner (only if present) */}
                      {summary?.allergies && summary.allergies.length > 0 && (
                        <div className="px-5 py-3 bg-rose-50/70">
                          <div className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-[0.04em] text-rose-800 mb-1.5">
                            <AlertTriangle className="h-3.5 w-3.5" />
                            <span>Alergi Aktif</span>
                          </div>
                          <div className="flex flex-wrap gap-1.5">
                            {summary.allergies.map((a) => (
                              <span
                                key={a.id}
                                className="inline-flex items-center gap-1 rounded-[4px] border border-rose-200 bg-white px-2 py-0.5 text-[12px] text-rose-900"
                              >
                                <span className="font-medium">{a.snomed_display}</span>
                                {a.criticality && (
                                  <span className="text-[10.5px] text-rose-600 uppercase">
                                    ({a.criticality})
                                  </span>
                                )}
                              </span>
                            ))}
                          </div>
                        </div>
                      )}

                      {/* 2. Tanda Vital Terakhir */}
                      <div className="px-5 py-4">
                        <div className="flex items-center justify-between mb-2.5">
                          <h4 className="text-[11px] font-semibold uppercase tracking-[0.05em] text-[var(--ink-3)]">
                            Tanda Vital Terakhir
                          </h4>
                          <span className="text-[11px] text-[var(--ink-3)] font-mono">
                            {rawVitals?.measured_at ? formatShortDateTime(rawVitals.measured_at) : "Belum ada pengukuran"}
                          </span>
                        </div>
                        <div className="grid grid-cols-5 border border-[var(--line)] rounded-[6px] divide-x divide-[var(--line)] bg-[var(--subtle)]">
                          <div className="px-3 py-2">
                            <div className="text-[10.5px] text-[var(--ink-3)]">Tekanan Darah</div>
                            <div className="text-[14px] font-semibold font-mono text-[var(--ink)] mt-0.5">
                              {displayBP}
                              {displayBP !== "-" && (
                                <span className="text-[10px] font-sans font-normal text-[var(--ink-3)] ml-1">mmHg</span>
                              )}
                            </div>
                          </div>
                          <div className="px-3 py-2">
                            <div className="text-[10.5px] text-[var(--ink-3)]">Nadi</div>
                            <div
                              className={cn(
                                "text-[14px] font-semibold font-mono mt-0.5",
                                displayHR && (displayHR > 110 || displayHR < 50)
                                  ? "text-rose-700"
                                  : "text-[var(--ink)]"
                              )}
                            >
                              {displayHR || "-"}
                              {displayHR ? (
                                <span className="text-[10px] font-sans font-normal text-[var(--ink-3)] ml-1">x/mnt</span>
                              ) : null}
                            </div>
                          </div>
                          <div className="px-3 py-2">
                            <div className="text-[10.5px] text-[var(--ink-3)]">Suhu</div>
                            <div
                              className={cn(
                                "text-[14px] font-semibold font-mono mt-0.5",
                                !Number.isNaN(tempNum) && tempNum >= 38
                                  ? "text-rose-700"
                                  : "text-[var(--ink)]"
                              )}
                            >
                              {displayTemp ? `${displayTemp}` : "-"}
                              {displayTemp ? (
                                <span className="text-[10px] font-sans font-normal text-[var(--ink-3)] ml-0.5">°C</span>
                              ) : null}
                            </div>
                          </div>
                          <div className="px-3 py-2">
                            <div className="text-[10.5px] text-[var(--ink-3)]">Respirasi</div>
                            <div className="text-[14px] font-semibold font-mono text-[var(--ink)] mt-0.5">
                              {displayRR || "-"}
                              {displayRR ? (
                                <span className="text-[10px] font-sans font-normal text-[var(--ink-3)] ml-1">x/mnt</span>
                              ) : null}
                            </div>
                          </div>
                          <div className="px-3 py-2">
                            <div className="text-[10.5px] text-[var(--ink-3)]">SpO2</div>
                            <div
                              className={cn(
                                "text-[14px] font-semibold font-mono mt-0.5",
                                displaySpO2 && displaySpO2 < 94 ? "text-rose-700" : "text-[var(--ink)]"
                              )}
                            >
                              {displaySpO2 || "-"}
                              {displaySpO2 ? (
                                <span className="text-[10px] font-sans font-normal text-[var(--ink-3)] ml-0.5">%</span>
                              ) : null}
                            </div>
                          </div>
                        </div>
                      </div>

                      {/* 3. Diagnosa + Balance Cairan */}
                      <div className="grid grid-cols-1 md:grid-cols-2 divide-y md:divide-y-0 md:divide-x divide-[var(--line)]">
                        <div className="px-5 py-4">
                          <h4 className="text-[11px] font-semibold uppercase tracking-[0.05em] text-[var(--ink-3)] mb-2">
                            Diagnosa Kerja
                          </h4>
                          {summary?.diagnoses && summary.diagnoses.length > 0 ? (
                            <ul className="space-y-1.5">
                              {summary.diagnoses.map((d) => (
                                <li key={d.id} className="text-[12.5px] text-[var(--ink)] flex items-start gap-2">
                                  <span className="font-mono text-[11px] font-semibold px-1.5 py-0.5 rounded-[4px] bg-[var(--subtle)] border border-[var(--line)] shrink-0">
                                    {d.icd_code || "-"}
                                  </span>
                                  <span className="leading-snug">
                                    {d.icd_description || d.description}
                                    {d.type === "primary" && (
                                      <span className="ml-1.5 text-[10px] font-semibold uppercase text-[var(--wa)]">
                                        Primer
                                      </span>
                                    )}
                                  </span>
                                </li>
                              ))}
                            </ul>
                          ) : patient.diagnosis ? (
                            <p className="text-[12.5px] text-[var(--ink)]">{patient.diagnosis}</p>
                          ) : (
                            <p className="text-[12px] text-[var(--ink-3)]">Belum ada diagnosa tercatat.</p>
                          )}
                        </div>

                        <div className="px-5 py-4">
                          <div className="flex items-center gap-1.5 mb-2">
                            <Droplets className="h-3.5 w-3.5 text-[var(--ink-3)]" />
                            <h4 className="text-[11px] font-semibold uppercase tracking-[0.05em] text-[var(--ink-3)]">
                              Balance Cairan (24 Jam)
                            </h4>
                          </div>
                          {summary?.fluid_balance ? (
                            <div className="grid grid-cols-3 border border-[var(--line)] rounded-[6px] divide-x divide-[var(--line)] bg-[var(--subtle)]">
                              <div className="px-2.5 py-2">
                                <div className="text-[10.5px] text-[var(--ink-3)]">Intake</div>
                                <div className="text-[13px] font-mono font-semibold text-[var(--ink)] mt-0.5">
                                  {summary.fluid_balance.total_intake} ml
                                </div>
                              </div>
                              <div className="px-2.5 py-2">
                                <div className="text-[10.5px] text-[var(--ink-3)]">Output</div>
                                <div className="text-[13px] font-mono font-semibold text-[var(--ink)] mt-0.5">
                                  {summary.fluid_balance.total_output} ml
                                </div>
                              </div>
                              <div className="px-2.5 py-2">
                                <div className="text-[10.5px] text-[var(--ink-3)]">Balance</div>
                                <div className="text-[13px] font-mono font-semibold text-[var(--ink)] mt-0.5">
                                  {summary.fluid_balance.balance > 0 ? "+" : ""}
                                  {summary.fluid_balance.balance} ml
                                </div>
                              </div>
                            </div>
                          ) : (
                            <p className="text-[12px] text-[var(--ink-3)]">Belum ada catatan cairan.</p>
                          )}
                        </div>
                      </div>

                      {/* 4. CPPT Terakhir */}
                      <div className="px-5 py-4">
                        <div className="flex items-center justify-between mb-2.5">
                          <h4 className="text-[11px] font-semibold uppercase tracking-[0.05em] text-[var(--ink-3)]">
                            CPPT Terakhir ({summary?.cppts?.length || 0})
                          </h4>
                          <Button
                            type="button"
                            variant="brand"
                            size="sm"
                            className="h-7 px-2.5 text-[11.5px] rounded-[5px]"
                            onClick={() => handleTabChange("cppt")}
                          >
                            <ClipboardCheck className="h-3.5 w-3.5 mr-1" />
                            <span>Tulis CPPT Visite</span>
                          </Button>
                        </div>

                        {summary?.cppts && summary.cppts.length > 0 ? (
                          <div className="border border-[var(--line)] rounded-[6px] divide-y divide-[var(--line)]">
                            {summary.cppts.slice(0, 3).map((cppt) => (
                              <div key={cppt.id} className="px-3.5 py-2.5 bg-[var(--canvas)]">
                                <div className="flex items-center justify-between gap-2 mb-1">
                                  <div className="flex items-center gap-2 text-[11.5px]">
                                    <span className="font-semibold text-[var(--ink)]">
                                      {cppt.created_by?.name || "-"}
                                    </span>
                                    {cppt.profession && (
                                      <span className="rounded-[4px] bg-[var(--subtle)] border border-[var(--line)] px-1.5 py-0.2 text-[10.5px] uppercase text-[var(--ink-2)]">
                                        {cppt.profession}
                                      </span>
                                    )}
                                  </div>
                                  <span className="font-mono text-[11px] text-[var(--ink-3)]">
                                    {formatShortDateTime(cppt.record_date || cppt.created_at)}
                                  </span>
                                </div>
                                <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-4 gap-y-1 text-[12px] text-[var(--ink-2)]">
                                  {cppt.subjective && (
                                    <p className="line-clamp-2">
                                      <span className="font-semibold text-[var(--ink)]">S:</span> {cppt.subjective}
                                    </p>
                                  )}
                                  {cppt.objective && (
                                    <p className="line-clamp-2">
                                      <span className="font-semibold text-[var(--ink)]">O:</span> {cppt.objective}
                                    </p>
                                  )}
                                  {cppt.assessment && (
                                    <p className="line-clamp-2">
                                      <span className="font-semibold text-[var(--ink)]">A:</span> {cppt.assessment}
                                    </p>
                                  )}
                                  {cppt.planning && (
                                    <p className="line-clamp-2">
                                      <span className="font-semibold text-[var(--ink)]">P:</span> {cppt.planning}
                                    </p>
                                  )}
                                </div>
                              </div>
                            ))}
                          </div>
                        ) : (
                          <div className="border border-dashed border-[var(--line-strong)] rounded-[6px] px-4 py-4 text-[12px] text-[var(--ink-3)] text-center">
                            Belum ada CPPT pada kunjungan rawat inap ini. Klik <span className="font-medium text-[var(--ink)]">Tulis CPPT Visite</span> untuk memulai.
                          </div>
                        )}
                      </div>

                      {/* 5. Terapi Obat Aktif */}
                      <div className="px-5 py-4">
                        <div className="flex items-center justify-between mb-2.5">
                          <h4 className="text-[11px] font-semibold uppercase tracking-[0.05em] text-[var(--ink-3)]">
                            Terapi Obat Aktif
                          </h4>
                          <button
                            type="button"
                            onClick={() => handleTabChange("medicine")}
                            className="text-[11.5px] font-medium text-[var(--wa)] hover:underline"
                          >
                            + Order Obat Baru
                          </button>
                        </div>
                        {summary?.medicine_orders && summary.medicine_orders.length > 0 ? (
                          <div className="border border-[var(--line)] rounded-[6px] overflow-hidden">
                            <table className="w-full text-[12px] border-collapse">
                              <thead>
                                <tr className="bg-[var(--subtle)] border-b border-[var(--line)] text-left text-[10.5px] uppercase tracking-[0.04em] text-[var(--ink-3)]">
                                  <th className="py-2 px-3 font-semibold">Obat</th>
                                  <th className="py-2 px-3 font-semibold">Aturan Pakai</th>
                                  <th className="py-2 px-3 font-semibold text-right">Qty</th>
                                  <th className="py-2 px-3 font-semibold">Status</th>
                                </tr>
                              </thead>
                              <tbody className="divide-y divide-[var(--line)]">
                                {summary.medicine_orders.slice(0, 4).flatMap((order) =>
                                  (order.items || []).map((item) => (
                                    <tr key={`${order.id}-${item.id}`} className="bg-[var(--canvas)]">
                                      <td className="py-2 px-3 font-medium text-[var(--ink)]">
                                        {item.medicine?.name || "-"}
                                      </td>
                                      <td className="py-2 px-3 text-[var(--ink-2)]">
                                        {[item.dosage, item.frequency, item.route].filter(Boolean).join(" · ") ||
                                          item.instructions ||
                                          "-"}
                                      </td>
                                      <td className="py-2 px-3 text-right font-mono text-[var(--ink)]">
                                        {item.quantity ?? "-"}
                                      </td>
                                      <td className="py-2 px-3">
                                        <span className="inline-flex rounded-[4px] border border-[var(--line)] bg-[var(--subtle)] px-1.5 py-0.5 text-[10.5px] uppercase text-[var(--ink-2)]">
                                          {order.status}
                                        </span>
                                      </td>
                                    </tr>
                                  ))
                                )}
                              </tbody>
                            </table>
                          </div>
                        ) : (
                          <p className="text-[12px] text-[var(--ink-3)]">Belum ada order obat.</p>
                        )}
                      </div>

                      {/* 6. Hasil Penunjang (Lab & Radiologi) */}
                      <div className="px-5 py-4">
                        <div className="flex items-center justify-between mb-2.5">
                          <h4 className="text-[11px] font-semibold uppercase tracking-[0.05em] text-[var(--ink-3)]">
                            Penunjang Terbaru (Lab / Radiologi)
                          </h4>
                          <button
                            type="button"
                            onClick={() => handleTabChange("support")}
                            className="text-[11.5px] font-medium text-[var(--wa)] hover:underline"
                          >
                            + Order Penunjang
                          </button>
                        </div>
                        {summary?.procedure_orders && summary.procedure_orders.length > 0 ? (
                          <div className="border border-[var(--line)] rounded-[6px] overflow-hidden">
                            <table className="w-full text-[12px] border-collapse">
                              <thead>
                                <tr className="bg-[var(--subtle)] border-b border-[var(--line)] text-left text-[10.5px] uppercase tracking-[0.04em] text-[var(--ink-3)]">
                                  <th className="py-2 px-3 font-semibold">Pemeriksaan</th>
                                  <th className="py-2 px-3 font-semibold">Hasil</th>
                                  <th className="py-2 px-3 font-semibold">Status</th>
                                </tr>
                              </thead>
                              <tbody className="divide-y divide-[var(--line)]">
                                {summary.procedure_orders.slice(0, 5).flatMap((order) =>
                                  (order.items || []).map((item) => {
                                    const firstRes = item.results?.[0];
                                    const hasAbnormal = item.results?.some((r) => r.is_abnormal);
                                    return (
                                      <tr key={`${order.id}-${item.id}`} className="bg-[var(--canvas)]">
                                        <td className="py-2 px-3 font-medium text-[var(--ink)]">
                                          {item.procedure?.name || "-"}
                                        </td>
                                        <td
                                          className={cn(
                                            "py-2 px-3",
                                            hasAbnormal ? "text-rose-700 font-medium" : "text-[var(--ink-2)]"
                                          )}
                                        >
                                          {firstRes
                                            ? [firstRes.result_value || firstRes.result_text, firstRes.unit]
                                                .filter(Boolean)
                                                .join(" ")
                                            : "Menunggu hasil"}
                                        </td>
                                        <td className="py-2 px-3">
                                          <span className="inline-flex rounded-[4px] border border-[var(--line)] bg-[var(--subtle)] px-1.5 py-0.5 text-[10.5px] uppercase text-[var(--ink-2)]">
                                            {order.status}
                                          </span>
                                        </td>
                                      </tr>
                                    );
                                  })
                                )}
                              </tbody>
                            </table>
                          </div>
                        ) : (
                          <p className="text-[12px] text-[var(--ink-3)]">Belum ada order laboratorium atau radiologi.</p>
                        )}
                      </div>
                    </>
                  )}
                </div>
              )}

              {activeTab === "cppt" && (
                <div className="p-5">
                  <CPPTForm key={`cppt-${patient.visit_id}`} visitId={patient.visit_id} />
                </div>
              )}

              {activeTab === "medicine" && (
                <div className="p-4 sm:p-5 min-w-0">
                  <MedicineOrderForm
                    key={`med-${patient.visit_id}`}
                    visitId={patient.visit_id}
                    registrationId={patient.registration_id}
                    sourceRoomId={patient.room_id}
                    sourceServiceType={patient.room_service_type || "rawat_inap"}
                  />
                </div>
              )}

              {activeTab === "support" && (
                <div className="flex flex-col">
                  <div className="px-5 py-2.5 bg-[var(--subtle)] border-b border-[var(--line)] flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setSupportSubTab("lab")}
                      className={cn(
                        "inline-flex items-center gap-1.5 rounded-[5px] px-3 py-1.5 text-[12px] font-medium border transition-colors",
                        supportSubTab === "lab"
                          ? "bg-[var(--wa-tint)] border-[var(--wa)]/30 text-[var(--wa)]"
                          : "bg-[var(--canvas)] border-[var(--line)] text-[var(--ink-2)] hover:text-[var(--ink)]"
                      )}
                    >
                      <FlaskConical className="h-3.5 w-3.5" />
                      <span>Order Laboratorium</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setSupportSubTab("rad")}
                      className={cn(
                        "inline-flex items-center gap-1.5 rounded-[5px] px-3 py-1.5 text-[12px] font-medium border transition-colors",
                        supportSubTab === "rad"
                          ? "bg-[var(--wa-tint)] border-[var(--wa)]/30 text-[var(--wa)]"
                          : "bg-[var(--canvas)] border-[var(--line)] text-[var(--ink-2)] hover:text-[var(--ink)]"
                      )}
                    >
                      <ScanLine className="h-3.5 w-3.5" />
                      <span>Order Radiologi</span>
                    </button>
                  </div>
                  <div className="p-5">
                    {supportSubTab === "lab" ? (
                      <LaboratoryOrderForm key={`lab-${patient.visit_id}`} visitId={patient.visit_id} />
                    ) : (
                      <RadiologyOrderForm key={`rad-${patient.visit_id}`} visitId={patient.visit_id} />
                    )}
                  </div>
                </div>
              )}
            </div>
          </>
        ) : null}
      </SheetContent>
    </Sheet>
  );
}
