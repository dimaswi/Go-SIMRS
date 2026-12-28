import { useState, useEffect, useMemo } from "react";
import { Button } from "@/components/ui/button";
import { X, ClipboardList, FileCheck2 } from "lucide-react";
import type { Registration } from "@/lib/api/queue";
import { cn } from "@/lib/utils";
import { GeneralConsentForm } from "./general-consent-form";
import { GeneralConsentInpatientForm } from "./general-consent-inpatient-form";

interface RegistrationConsentManagerProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  registration: Registration;
}

export function RegistrationConsentManager({
  open,
  onOpenChange,
  registration,
}: RegistrationConsentManagerProps) {
  const [activeTab, setActiveTab] = useState<string>("");

  const tabs = useMemo(() => {
    const type = registration.registration_type;
    const isEmergency =
      type === "emergency" || registration.destination_room?.service_type === "gawat_darurat";

    return [
      {
        id: isEmergency ? "general_emergency" : "general_outpatient",
        label: "Persetujuan Umum",
        code: "RM-02",
        icon: <ClipboardList className="w-4 h-4" />,
      },
      {
        id: "general_inpatient",
        label: "Persetujuan Rawat Inap",
        code: "RM-03",
        icon: <FileCheck2 className="w-4 h-4" />,
      },
    ];
  }, [registration.registration_type, registration.destination_room?.service_type]);

  useEffect(() => {
    if (open && tabs.length > 0 && (!activeTab || !tabs.some((t) => t.id === activeTab))) {
      setActiveTab(tabs[0].id);
    }
  }, [open, tabs, activeTab]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        onOpenChange(false);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, onOpenChange]);

  if (!open) return null;

  const patientName = registration.patient?.nama_lengkap || registration.patient?.name || "-";
  const patientNoRm = registration.patient?.no_rm || registration.patient?.medical_record_number || "-";
  const visitId = registration.visit?.id;
  const inpatientVisitId =
    registration.visits?.find((v) => v.visit_type === "inpatient" && v.status !== "cancelled")?.id ||
    visitId;

  return (
    <div className="fixed inset-0 z-50 flex flex-col overflow-hidden bg-[var(--subtle)] p-3 sm:p-4 animate-in fade-in duration-150">
      <div className="flex flex-1 min-h-0 flex-col rounded-[6px] border border-[var(--line)] bg-[var(--canvas)] overflow-hidden">
        {/* Top Unified Warm Paper Header */}
        <div className="shrink-0 flex flex-wrap items-center justify-between gap-3 border-b border-[var(--line)] bg-[var(--canvas)] px-5 py-3.5">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="size-8 rounded-[6px] bg-[var(--wa-tint)] text-[var(--wa)] border border-[var(--wa)]/15 flex items-center justify-center shrink-0">
              <FileCheck2 className="size-4" />
            </div>
            <div className="min-w-0">
              <h2 className="text-sm font-bold uppercase tracking-tight text-[var(--ink)]">
                Manajemen Consent
              </h2>
              <div className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] font-mono text-[var(--ink-3)]">
                <span className="font-sans font-semibold text-[var(--ink)]">
                  {patientName}
                </span>
                <span>•</span>
                <span>RM {patientNoRm}</span>
                <span>•</span>
                <span>{registration.registration_number}</span>
              </div>
            </div>
          </div>

          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => onOpenChange(false)}
            className="h-8 rounded-[5px] px-3 text-xs"
          >
            <X className="w-3.5 h-3.5 mr-1.5" />
            Tutup
          </Button>
        </div>

        {/* Workspace Container */}
        <div className="flex flex-1 min-h-0 flex-col md:flex-row overflow-hidden">
          {tabs.length > 1 && (
            <aside className="shrink-0 w-full md:w-56 border-b md:border-b-0 md:border-r border-[var(--line)] bg-[var(--rail)] p-2.5">
              <div className="px-2 pb-1.5 text-[10px] font-bold uppercase tracking-wider text-[var(--ink-3)] hidden md:block">
                Daftar Dokumen
              </div>
              <nav className="flex md:flex-col gap-1 overflow-x-auto md:overflow-x-visible">
                {tabs.map((tab) => {
                  const isActive = activeTab === tab.id;
                  return (
                    <button
                      key={tab.id}
                      type="button"
                      onClick={() => setActiveTab(tab.id)}
                      className={cn(
                        "flex items-center gap-2.5 rounded-[5px] px-3 py-2 text-left text-xs transition-colors border shrink-0 md:shrink",
                        isActive
                          ? "border-[var(--wa)]/30 bg-[var(--canvas)] font-semibold text-[var(--ink)] shadow-[0_1px_2px_rgba(24,23,21,0.06)]"
                          : "border-transparent text-[var(--ink-2)] font-medium hover:bg-[var(--canvas)]/60 hover:text-[var(--ink)]"
                      )}
                    >
                      <span className={cn("shrink-0", isActive ? "text-[var(--wa)]" : "text-[var(--ink-3)]")}>{tab.icon}</span>
                      <div className="min-w-0">
                        <div className="truncate">{tab.label}</div>
                        <div className="font-mono text-[10px] text-[var(--ink-3)]">{tab.code}</div>
                      </div>
                    </button>
                  );
                })}
              </nav>
            </aside>
          )}

          {/* Main Form Area */}
          <main className="flex flex-1 min-h-0 min-w-0 flex-col overflow-hidden bg-[var(--canvas)]">
            {!visitId ? (
              <div className="flex flex-1 items-center justify-center p-8 text-xs text-[var(--ink-3)]">
                Data kunjungan untuk pendaftaran ini belum tersedia.
              </div>
            ) : activeTab === "general_outpatient" || activeTab === "general_emergency" ? (
              <GeneralConsentForm visitId={visitId} />
            ) : activeTab === "general_inpatient" ? (
              <GeneralConsentInpatientForm visitId={inpatientVisitId || visitId} />
            ) : null}
          </main>
        </div>
      </div>
    </div>
  );
}
