import { useState, useEffect, useCallback, useMemo } from "react";
import { useNavigate } from "react-router-dom";
import { Button } from "@/components/ui/button";
import {
  Baby,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  ExternalLink,
  Loader2,
  Plus,
  ShieldCheck,
} from "lucide-react";
import { medicalRecordsApi, signatureApi, DOCUMENT_TYPES } from "@/lib/api";
import type { BersalinRecord } from "@/lib/api";
import { newbornsApi, type NewbornVisitItem } from "@/lib/api/newborns";
import {
  NewbornRegisterDrawer,
  type NewbornMotherContext,
} from "@/components/newborn/newborn-register-drawer";
import { emitMedicalRecordTabsSaved, emitMedicalRecordTabSaved } from "./tab-indicator";
import { useToast } from "@/hooks/use-toast";
import { cn } from "@/lib/utils";

import { AsesmenAwalBersalin } from "./bersalin/asesmen-awal-form";
import { SkriningRisikoBersalin } from "./bersalin/skrining-risiko-form";
import { AsesmenMedisBersalin } from "./bersalin/asesmen-medis-form";
import { ObservasiBersalin } from "./bersalin/observasi-form";
import { PartografBersalin } from "./bersalin/partograf-form";
import { CatatanPersalinanBersalin } from "./bersalin/catatan-persalinan-form";
import { BayiBaruLahirBersalin } from "./bersalin/bayi-baru-lahir-form";

interface BersalinFormProps {
  visitId: number;
  patientId?: number;
  motherContext?: NewbornMotherContext;
  onSave?: (data: any) => void;
  isPatientDischarged?: boolean;
  initialTab?: string;
}

type BersalinSectionKey =
  | "asesmen"
  | "skrining"
  | "medis"
  | "observasi"
  | "partograf"
  | "catatan"
  | "bayi";

const BERSALIN_SECTIONS: {
  key: BersalinSectionKey;
  step: string;
  label: string;
  shortLabel: string;
}[] = [
  { key: "asesmen", step: "01", label: "Asesmen Awal", shortLabel: "Asesmen" },
  { key: "skrining", step: "02", label: "Skrining Risiko", shortLabel: "Skrining" },
  { key: "medis", step: "03", label: "Asesmen Medis", shortLabel: "Medis" },
  { key: "observasi", step: "04", label: "Observasi", shortLabel: "Observasi" },
  { key: "partograf", step: "05", label: "Partograf", shortLabel: "Partograf" },
  { key: "catatan", step: "06", label: "Catatan Persalinan", shortLabel: "Persalinan" },
  { key: "bayi", step: "07", label: "Bayi Baru Lahir", shortLabel: "Bayi" },
];

const defaultFormData: Partial<BersalinRecord> = {
  jam_datang: "",
  jam_pengkajian: "",
  anamnesis_type: "Autoanamnesis",
  keluhan_utama: "",
  pemeriksaan_fisik: {},
  genetalia: {},
  skor_norton: 0,
  skor_must: 0,
  skor_barthel: 0,
  skor_morse: 0,
  nyeri: {},
  edukasi: {},
  riwayat_medis: {},
  rencana_asuhan: {},
  ketuban_pecah_jam: "",
  mules_sejak_jam: "",
  lembar_observasi: [],
  partograf_data: {},
  laporan_tindakan: {},
  catatan_kala_1: {},
  catatan_kala_2: {},
  catatan_kala_3: {},
  bayi_baru_lahir: {},
  pemantauan_kala_4: [],
};

function normalizeSectionKey(tab?: string): BersalinSectionKey {
  const valid = BERSALIN_SECTIONS.map((s) => s.key);
  if (tab && valid.includes(tab as BersalinSectionKey)) {
    return tab as BersalinSectionKey;
  }
  return "asesmen";
}

function hasObjectValues(obj: unknown): boolean {
  if (!obj || typeof obj !== "object") return false;
  if (Array.isArray(obj)) return obj.length > 0;
  return Object.values(obj as Record<string, unknown>).some((v) => {
    if (v === null || v === undefined || v === "" || v === false) return false;
    if (Array.isArray(v)) return v.length > 0;
    if (typeof v === "object") return hasObjectValues(v);
    return true;
  });
}

export function BersalinForm({
  visitId,
  motherContext,
  onSave,
  isPatientDischarged = false,
  initialTab = "asesmen",
}: BersalinFormProps) {
  const navigate = useNavigate();
  const { toast } = useToast();

  const [activeSection, setActiveSection] = useState<BersalinSectionKey>(() =>
    normalizeSectionKey(initialTab)
  );
  const [loading, setLoading] = useState(true);
  const [hasUnsavedChanges, setHasUnsavedChanges] = useState(false);
  const [formData, setFormData] = useState<Partial<BersalinRecord>>(defaultFormData);
  const [newborns, setNewborns] = useState<NewbornVisitItem[]>([]);
  const [newbornDrawerOpen, setNewbornDrawerOpen] = useState(false);
  const [signatureStatus, setSignatureStatus] = useState<{
    is_signed: boolean;
    signer_name?: string;
    signed_at?: string;
  } | null>(null);

  useEffect(() => {
    if (initialTab) {
      setActiveSection(normalizeSectionKey(initialTab));
    }
  }, [initialTab]);

  const loadNewborns = useCallback(async () => {
    try {
      const res = await newbornsApi.getVisitNewborns(visitId);
      setNewborns(res.data.data || []);
    } catch {
      setNewborns([]);
    }
  }, [visitId]);

  useEffect(() => {
    const loadData = async () => {
      try {
        setLoading(true);
        const response = await medicalRecordsApi.getBersalinRecord(visitId);
        if (response.data && response.data.id) {
          setFormData(response.data);
          setHasUnsavedChanges(false);

          emitMedicalRecordTabsSaved(
            [
              "bersalin-asesmen",
              "bersalin-skrining",
              "bersalin-medis",
              "bersalin-observasi",
              "bersalin-partograf",
              "bersalin-catatan",
              "bersalin-bayi",
            ],
            true
          );
        }
      } catch (error) {
        console.error("Failed to load bersalin record:", error);
      } finally {
        setLoading(false);
      }
    };

    const checkSignatureStatus = async () => {
      try {
        const res = await signatureApi.getDocumentSignature(DOCUMENT_TYPES.BERSALIN, visitId);
        setSignatureStatus(res.data);
      } catch {
        setSignatureStatus({ is_signed: false });
      }
    };

    loadData();
    checkSignatureStatus();
    loadNewborns();
  }, [visitId, loadNewborns]);

  const isReadOnly = Boolean(isPatientDischarged || signatureStatus?.is_signed);

  const handleChange = useCallback(
    (field: keyof BersalinRecord, value: any) => {
      setFormData((prev: Partial<BersalinRecord>) => ({ ...prev, [field]: value }));
      setHasUnsavedChanges(true);
      emitMedicalRecordTabSaved(`bersalin-${activeSection}`, false);
    },
    [activeSection]
  );

  const handleSubmit = async (e?: React.FormEvent) => {
    e?.preventDefault();
    if (isReadOnly) return;

    try {
      await medicalRecordsApi.saveBersalinRecord(visitId, formData);
      setHasUnsavedChanges(false);
      emitMedicalRecordTabsSaved(
        [
          "bersalin-asesmen",
          "bersalin-skrining",
          "bersalin-medis",
          "bersalin-observasi",
          "bersalin-partograf",
          "bersalin-catatan",
          "bersalin-bayi",
        ],
        true
      );
      toast({
        variant: "success",
        title: "Berhasil",
        description: "Data Rekam Medis Bersalin berhasil disimpan.",
      });
      if (onSave) onSave(formData);
    } catch (error: any) {
      toast({
        variant: "destructive",
        title: "Gagal menyimpan",
        description: error?.response?.data?.error || "Gagal menyimpan data bersalin.",
      });
    }
  };

  const filledSections = useMemo<Record<BersalinSectionKey, boolean>>(
    () => ({
      asesmen: Boolean(
        formData.jam_datang ||
          formData.keluhan_utama ||
          hasObjectValues(formData.pemeriksaan_fisik) ||
          hasObjectValues(formData.genetalia)
      ),
      skrining: Boolean(
        formData.skor_norton ||
          formData.skor_must ||
          formData.skor_barthel ||
          formData.skor_morse ||
          hasObjectValues(formData.nyeri) ||
          hasObjectValues(formData.edukasi)
      ),
      medis: Boolean(
        hasObjectValues(formData.riwayat_medis) || hasObjectValues(formData.rencana_asuhan)
      ),
      observasi: Boolean(
        formData.ketuban_pecah_jam ||
          formData.mules_sejak_jam ||
          hasObjectValues(formData.lembar_observasi)
      ),
      partograf: Boolean(hasObjectValues(formData.partograf_data)),
      catatan: Boolean(
        hasObjectValues(formData.catatan_kala_1) ||
          hasObjectValues(formData.catatan_kala_2) ||
          hasObjectValues(formData.catatan_kala_3) ||
          hasObjectValues(formData.pemantauan_kala_4)
      ),
      bayi: Boolean(hasObjectValues(formData.bayi_baru_lahir) || newborns.length > 0),
    }),
    [formData, newborns.length]
  );

  const activeIdx = BERSALIN_SECTIONS.findIndex((s) => s.key === activeSection);
  const prevSection = activeIdx > 0 ? BERSALIN_SECTIONS[activeIdx - 1] : null;
  const nextSection =
    activeIdx < BERSALIN_SECTIONS.length - 1 ? BERSALIN_SECTIONS[activeIdx + 1] : null;

  if (loading) {
    return (
      <div className="p-8 flex items-center justify-center gap-2 text-xs text-muted-foreground">
        <Loader2 className="h-4 w-4 animate-spin" />
        <span>Memuat Rekam Medis Bersalin...</span>
      </div>
    );
  }

  return (
    <div className="-mx-4 sm:-mx-5 -my-4 sm:-my-5">
      {/* Top Stepper Bar — Warm Paper Segmented Tabs */}
      <div className="bg-[var(--canvas)] border-b border-[var(--line)]">
        <div className="px-4 sm:px-5 py-2.5 flex flex-wrap items-center justify-between gap-2.5">
          <div className="inline-flex items-center gap-0.5 rounded-[6px] border border-[var(--line)] bg-[var(--rail)] p-0.5 overflow-x-auto max-w-full">
            {BERSALIN_SECTIONS.map((sec) => {
              const active = activeSection === sec.key;
              const filled = filledSections[sec.key];
              return (
                <button
                  key={sec.key}
                  type="button"
                  onClick={() => setActiveSection(sec.key)}
                  className={cn(
                    "h-7 px-2.5 rounded-[4px] text-xs transition-colors flex items-center gap-1.5 shrink-0",
                    active
                      ? "bg-[var(--canvas)] text-[var(--ink)] font-semibold shadow-[0_1px_2px_rgba(24,23,21,0.06)]"
                      : "text-[var(--ink-2)] font-medium hover:text-[var(--ink)]"
                  )}
                >
                  <span className={cn("font-mono text-[10px]", active ? "text-[var(--wa)] font-bold" : "text-[var(--ink-3)]")}>
                    {sec.step}
                  </span>
                  <span>{sec.shortLabel}</span>
                  {filled && (
                    <CheckCircle2 className="h-3 w-3 shrink-0 text-[var(--wa)]" />
                  )}
                </button>
              );
            })}
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {signatureStatus?.is_signed && (
              <span className="inline-flex items-center gap-1 font-mono text-[10px] font-semibold uppercase px-2 py-0.5 rounded-[4px] border border-[var(--wa)]/25 bg-[var(--wa-tint)] text-[var(--wa)]">
                <ShieldCheck className="h-3 w-3" />
                Tertandatangani
              </span>
            )}
            {!isReadOnly && hasUnsavedChanges && (
              <span className="font-mono text-[10px] font-semibold uppercase px-2 py-0.5 rounded-[4px] border border-amber-500/30 bg-amber-500/10 text-amber-700 dark:text-amber-300">
                Belum Disimpan
              </span>
            )}
            {motherContext && (
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="h-8 rounded-[5px] px-2.5 text-xs font-medium"
                onClick={() => setNewbornDrawerOpen(true)}
              >
                <Baby className="h-3.5 w-3.5 mr-1.5 text-[var(--wa)]" />
                Daftarkan Bayi
                {newborns.length > 0 && (
                  <span className="ml-1.5 font-mono text-[10px] px-1.5 py-0.2 rounded-[4px] bg-[var(--wa-tint)] text-[var(--wa)]">
                    {newborns.length}
                  </span>
                )}
              </Button>
            )}
          </div>
        </div>
      </div>

      {/* Active Section Content — Dense Warm Paper Form Layout */}
      <form onSubmit={handleSubmit}>
        <fieldset
          disabled={isReadOnly}
          className="bg-[var(--subtle)] divide-y divide-[var(--line)] [&_label]:text-[11px] [&_label]:font-semibold [&_label]:uppercase [&_label]:tracking-wider [&_label]:text-[var(--ink-2)] [&_input]:h-8 [&_input]:rounded-[5px] [&_input]:text-xs [&_input]:bg-[var(--canvas)] [&_input]:border-[var(--line)] [&_input]:shadow-none [&_[role=combobox]]:h-8 [&_[role=combobox]]:rounded-[5px] [&_[role=combobox]]:text-xs [&_[role=combobox]]:bg-[var(--canvas)] [&_[role=combobox]]:border-[var(--line)] [&_[role=combobox]]:shadow-none [&_textarea]:rounded-[5px] [&_textarea]:text-xs [&_textarea]:bg-[var(--canvas)] [&_textarea]:border-[var(--line)] [&_textarea]:shadow-none [&_.shadow-sm]:shadow-none"
        >
            {activeSection === "asesmen" && (
              <AsesmenAwalBersalin
                formData={formData}
                onChange={handleChange}
                isReadOnly={isReadOnly}
              />
            )}

            {activeSection === "skrining" && (
              <SkriningRisikoBersalin
                formData={formData}
                onChange={handleChange}
                isReadOnly={isReadOnly}
              />
            )}

            {activeSection === "medis" && (
              <AsesmenMedisBersalin
                formData={formData}
                onChange={handleChange}
                isReadOnly={isReadOnly}
              />
            )}

            {activeSection === "observasi" && (
              <ObservasiBersalin
                formData={formData}
                onChange={handleChange}
                isReadOnly={isReadOnly}
              />
            )}

            {activeSection === "partograf" && (
              <PartografBersalin
                formData={formData}
                onChange={handleChange}
                isReadOnly={isReadOnly}
              />
            )}

            {activeSection === "catatan" && (
              <CatatanPersalinanBersalin
                formData={formData}
                onChange={handleChange}
                isReadOnly={isReadOnly}
              />
            )}

            {activeSection === "bayi" && (
              <BayiBaruLahirBersalin
                formData={formData}
                onChange={handleChange}
                isReadOnly={isReadOnly}
              />
            )}
          </fieldset>

          {/* Newborn Inpatient Registration Section */}
          {activeSection === "bayi" && (
            <section className="px-4 sm:px-5 py-4 border-t border-[var(--line)] bg-[var(--canvas)] space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <div className="border-l-2 border-[var(--wa)] pl-2.5 text-xs font-bold uppercase tracking-wider text-[var(--ink)]">
                    Rawat Inap Bayi Baru Lahir
                  </div>
                  <p className="text-[11px] text-[var(--ink-3)] mt-1 pl-3">
                    Buat No. RM, registrasi rawat inap, dan billing bayi (rawat gabung, bed perinatologi, & kembar).
                  </p>
                </div>
                {motherContext && (
                  <Button
                    type="button"
                    variant="brand"
                    size="sm"
                    className="h-8 rounded-[5px] px-3 text-xs font-medium"
                    onClick={() => setNewbornDrawerOpen(true)}
                  >
                    <Plus className="h-3.5 w-3.5 mr-1.5" />
                    Daftarkan Bayi ke Rawat Inap
                  </Button>
                )}
              </div>

              <div className="divide-y divide-[var(--line)] border-t border-[var(--line)]">
                {newborns.length === 0 ? (
                  <div className="py-4 text-xs text-[var(--ink-3)]">
                    Belum ada bayi yang didaftarkan ke Rawat Inap dari persalinan ini.
                  </div>
                ) : (
                  newborns.map((baby) => (
                    <div
                      key={baby.id}
                      className="py-2.5 flex flex-wrap items-center justify-between gap-3 text-xs"
                    >
                      <div className="min-w-0 space-y-0.5">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="font-semibold text-[var(--ink)]">
                            {baby.registration?.patient?.nama_lengkap || "Bayi"}
                          </span>
                          <span className="font-mono text-[10px] px-1.5 py-0.5 rounded-[4px] border border-[var(--line)] bg-[var(--subtle)] text-[var(--ink-2)]">
                            RM {baby.registration?.patient?.no_rm}
                          </span>
                          <span className="font-mono text-[10px] uppercase px-1.5 py-0.5 rounded-[4px] border border-[var(--wa)]/25 bg-[var(--wa-tint)] text-[var(--wa)]">
                            {baby.is_rooming_in ? "Rawat Gabung" : "Bed Bayi"}
                          </span>
                        </div>
                        <p className="text-[11px] text-[var(--ink-3)] font-mono">
                          {baby.registration?.registration_number} · {baby.room?.name || "Rawat Inap"}
                          {baby.bed ? ` · Bed ${baby.bed.bed_number}` : ""}
                          {baby.complaint ? ` · ${baby.complaint}` : ""}
                        </p>
                      </div>
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        className="h-7 rounded-[5px] px-2.5 text-[11px] font-medium shrink-0"
                        onClick={() => navigate(`/visits/${baby.id}`)}
                      >
                        Buka RM Bayi
                        <ExternalLink className="h-3 w-3 ml-1.5" />
                      </Button>
                    </div>
                  ))
                )}
              </div>
            </section>
          )}

        {/* Bottom Stepper Strip */}
        <div className="px-4 sm:px-5 py-2.5 border-t border-[var(--line)] bg-[var(--canvas)] flex items-center justify-between gap-2">
          <div>
            {prevSection && (
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="h-8 rounded-[5px] px-3 text-xs font-medium"
                onClick={() => setActiveSection(prevSection.key)}
              >
                <ChevronLeft className="h-3.5 w-3.5 mr-1" />
                {prevSection.step} · {prevSection.shortLabel}
              </Button>
            )}
          </div>

          <div className="flex items-center gap-2">
            {nextSection && (
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="h-8 rounded-[5px] px-3 text-xs font-medium"
                onClick={() => setActiveSection(nextSection.key)}
              >
                {nextSection.step} · {nextSection.shortLabel}
                <ChevronRight className="h-3.5 w-3.5 ml-1" />
              </Button>
            )}
          </div>
        </div>
      </form>

      {motherContext && (
        <NewbornRegisterDrawer
          open={newbornDrawerOpen}
          onOpenChange={setNewbornDrawerOpen}
          motherContext={motherContext}
          prefill={{
            jenisKelamin:
              (formData.bayi_baru_lahir as Record<string, string> | undefined)?.jenis_kelamin === "P"
                ? "P"
                : "L",
            birthWeight: String(
              (formData.bayi_baru_lahir as Record<string, unknown> | undefined)?.berat ?? ""
            ),
            birthLength: String(
              (formData.bayi_baru_lahir as Record<string, unknown> | undefined)?.panjang ?? ""
            ),
          }}
          onSuccess={() => {
            loadNewborns();
          }}
        />
      )}
    </div>
  );
}
