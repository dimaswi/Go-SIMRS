import { Link } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { Combobox, type ComboboxOption } from "@/components/ui/combobox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import type { MasterData } from "@/lib/api/master-data";
import {
  PROCEDURE_TYPES,
  TARIFF_COMPONENTS,
  type CreateProcedureRequest,
  type PatientClass,
  type ProcedureType,
} from "@/lib/api/procedures";
import { Loader2, RefreshCw, Save } from "lucide-react";

export interface ProcedureMasterDataState {
  procedure_service_type: MasterData[];
  procedure_group: MasterData[];
  procedure_specialty: MasterData[];
  patient_class: MasterData[];
  anesthesia_type: MasterData[];
}

interface ProcedureFormProps {
  formData: CreateProcedureRequest;
  masterData: ProcedureMasterDataState;
  masterDataLoading: boolean;
  saving: boolean;
  submitLabel?: string;
  onGenerateCode: () => void;
  onUpdateField: (field: keyof CreateProcedureRequest, value: any) => void;
  onUpdateTariff: (patientClass: PatientClass, component: string, value: number) => void;
  onSubmit: (e: React.FormEvent) => void;
}

const formatNumber = (value: number): string => new Intl.NumberFormat("id-ID").format(value);

export function ProcedureForm({
  formData,
  masterData,
  masterDataLoading,
  saving,
  submitLabel = "Simpan",
  onGenerateCode,
  onUpdateField,
  onUpdateTariff,
  onSubmit,
}: ProcedureFormProps) {
  const serviceTypeOptions: ComboboxOption[] = (masterData.procedure_service_type || []).map((item) => ({
    value: item.code,
    label: item.name,
  }));

  const procedureGroupOptions: ComboboxOption[] = (masterData.procedure_group || []).map((item) => ({
    value: item.code,
    label: item.name,
  }));

  const specialtyOptions: ComboboxOption[] = (masterData.procedure_specialty || []).map((item) => ({
    value: item.code,
    label: item.name,
  }));

  const anesthesiaTypeOptions: ComboboxOption[] = (masterData.anesthesia_type || []).map((item) => ({
    value: item.code,
    label: item.name,
  }));

  const procedureTypeOptions: ComboboxOption[] = PROCEDURE_TYPES.map((item) => ({
    value: item.code,
    label: item.label,
  }));

  const getTariffValue = (patientClass: PatientClass, component: string): number => {
    const tariff = formData.tariffs?.find((t) => t.patient_class === patientClass);
    return tariff ? (tariff as any)[component] || 0 : 0;
  };

  const calculateRowTotal = (patientClass: PatientClass): number => {
    const tariff = formData.tariffs?.find((t) => t.patient_class === patientClass);
    if (!tariff) return 0;
    return TARIFF_COMPONENTS.reduce((sum, comp) => sum + ((tariff as any)[comp.key] || 0), 0);
  };

  return (
    <form onSubmit={onSubmit} className="flex flex-col min-w-0">
      <fieldset
        disabled={saving}
        className="min-w-0 divide-y divide-[var(--line)] [&_input]:h-8 [&_input]:rounded-[5px] [&_input]:text-xs [&_textarea]:rounded-[5px] [&_textarea]:text-xs [&_[role=combobox]]:h-8 [&_[role=combobox]]:rounded-[5px] [&_[role=combobox]]:text-xs"
      >
        {/* Section 1: Informasi Dasar */}
        <section className="bg-[var(--canvas)] p-5 space-y-4">
          <div>
            <h2 className="text-xs font-bold uppercase tracking-wider text-[var(--ink)]">
              Informasi Dasar
            </h2>
            <p className="mt-0.5 text-[11px] text-[var(--ink-3)]">
              Lengkapi kode, nama tindakan, deskripsi, jenis layanan, kelompok, dan spesialisasi.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
            <div className="space-y-1.5">
              <Label htmlFor="code" className="text-[11px] font-medium text-[var(--ink-2)]">
                Kode Tindakan <span className="text-destructive">*</span>
              </Label>
              <div className="flex items-stretch gap-1.5">
                <Input
                  id="code"
                  value={formData.code}
                  onChange={(e) => onUpdateField("code", e.target.value)}
                  placeholder="Contoh: TDK001"
                  required
                  className="flex-1 font-mono"
                />
                <Button
                  type="button"
                  variant="outline"
                  size="icon"
                  onClick={onGenerateCode}
                  title="Generate Kode Otomatis"
                  className="h-8 w-8 rounded-[5px] shrink-0"
                >
                  <RefreshCw className="h-3.5 w-3.5" />
                </Button>
              </div>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="name" className="text-[11px] font-medium text-[var(--ink-2)]">
                Nama Tindakan <span className="text-destructive">*</span>
              </Label>
              <Input
                id="name"
                value={formData.name}
                onChange={(e) => onUpdateField("name", e.target.value)}
                placeholder="Contoh: Konsultasi Dokter Umum"
                required
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="description" className="text-[11px] font-medium text-[var(--ink-2)]">
              Deskripsi
            </Label>
            <Textarea
              id="description"
              value={formData.description}
              onChange={(e) => onUpdateField("description", e.target.value)}
              placeholder="Deskripsi tindakan (opsional)..."
              rows={2}
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
            <div className="space-y-1.5">
              <Label htmlFor="procedure_type" className="text-[11px] font-medium text-[var(--ink-2)]">
                Jenis Tindakan <span className="text-destructive">*</span>
              </Label>
              <Combobox
                options={procedureTypeOptions}
                value={formData.procedure_type}
                onValueChange={(v) => onUpdateField("procedure_type", v as ProcedureType)}
                placeholder="Pilih jenis tindakan"
                searchPlaceholder="Cari jenis tindakan..."
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="service_type" className="text-[11px] font-medium text-[var(--ink-2)]">
                Jenis Layanan
              </Label>
              <Combobox
                options={serviceTypeOptions}
                value={formData.service_type}
                onValueChange={(v) => onUpdateField("service_type", v)}
                placeholder="Pilih jenis layanan"
                searchPlaceholder="Cari jenis layanan..."
                loading={masterDataLoading}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="procedure_group" className="text-[11px] font-medium text-[var(--ink-2)]">
                Kelompok Tindakan
              </Label>
              <Combobox
                options={procedureGroupOptions}
                value={formData.procedure_group}
                onValueChange={(v) => onUpdateField("procedure_group", v)}
                placeholder="Pilih kelompok"
                searchPlaceholder="Cari kelompok tindakan..."
                loading={masterDataLoading}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="specialty" className="text-[11px] font-medium text-[var(--ink-2)]">
                Spesialisasi
              </Label>
              <Combobox
                options={specialtyOptions}
                value={formData.specialty}
                onValueChange={(v) => onUpdateField("specialty", v)}
                placeholder="Pilih spesialisasi"
                searchPlaceholder="Cari spesialisasi..."
                loading={masterDataLoading}
              />
            </div>
          </div>
        </section>

        {/* Section 2: Klasifikasi INA-CBG */}
        <section className="bg-[var(--subtle)] p-5 space-y-4">
          <div>
            <h2 className="text-xs font-bold uppercase tracking-wider text-[var(--ink)]">
              Klasifikasi INA-CBG &amp; Pengkodean
            </h2>
            <p className="mt-0.5 text-[11px] text-[var(--ink-3)]">
              Pemetaan kode klaim INA-CBG, ICD-9-CM, dan ICD-10-PCS untuk integrasi BPJS &amp; SatuSehat.
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
            <div className="space-y-1.5">
              <Label htmlFor="inacbg_code" className="text-[11px] font-medium text-[var(--ink-2)]">
                Kode INA-CBG
              </Label>
              <Input
                id="inacbg_code"
                value={formData.inacbg_code}
                onChange={(e) => onUpdateField("inacbg_code", e.target.value)}
                placeholder="Contoh: I-1-10-I"
                className="bg-[var(--canvas)] font-mono"
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="inacbg_name" className="text-[11px] font-medium text-[var(--ink-2)]">
                Nama INA-CBG
              </Label>
              <Input
                id="inacbg_name"
                value={formData.inacbg_name}
                onChange={(e) => onUpdateField("inacbg_name", e.target.value)}
                placeholder="Nama grup INA-CBG"
                className="bg-[var(--canvas)]"
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="icd9cm_code" className="text-[11px] font-medium text-[var(--ink-2)]">
                Kode ICD-9-CM
              </Label>
              <Input
                id="icd9cm_code"
                value={formData.icd9cm_code}
                onChange={(e) => onUpdateField("icd9cm_code", e.target.value)}
                placeholder="Contoh: 89.03"
                className="bg-[var(--canvas)] font-mono"
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="icd10pcs_code" className="text-[11px] font-medium text-[var(--ink-2)]">
                Kode ICD-10-PCS
              </Label>
              <Input
                id="icd10pcs_code"
                value={formData.icd10pcs_code}
                onChange={(e) => onUpdateField("icd10pcs_code", e.target.value)}
                placeholder="Kode ICD-10-PCS"
                className="bg-[var(--canvas)] font-mono"
              />
            </div>
          </div>
        </section>

        {/* Section 3: Tarif Per Kelas Pasien */}
        <section className="bg-[var(--canvas)] p-5 space-y-3 min-w-0">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-xs font-bold uppercase tracking-wider text-[var(--ink)]">
                Tarif Per Kelas Pasien
              </h2>
              <p className="mt-0.5 text-[11px] text-[var(--ink-3)]">
                Isi rincian komponen tarif per kelas pasien. Total dihitung otomatis.
              </p>
            </div>
            {!masterDataLoading && masterData.patient_class.length > 0 && (
              <span className="rounded-[5px] border border-[var(--line)] bg-[var(--subtle)] px-2.5 py-0.5 text-[11px] font-mono text-[var(--ink-2)]">
                {masterData.patient_class.length} kelas pasien
              </span>
            )}
          </div>

          {masterDataLoading ? (
            <div className="rounded-[6px] border border-[var(--line)] bg-[var(--subtle)] py-8 flex items-center justify-center gap-2 text-xs text-[var(--ink-3)]">
              <Loader2 className="h-4 w-4 animate-spin" />
              Memuat data kelas pasien...
            </div>
          ) : masterData.patient_class.length === 0 ? (
            <div className="rounded-[6px] border border-[var(--line)] bg-[var(--subtle)] py-8 text-center text-xs text-[var(--ink-3)]">
              Tidak ada data kelas pasien
            </div>
          ) : (
            <div className="overflow-x-auto rounded-[6px] border border-[var(--line)] w-full max-w-full">
              <table className="w-full text-xs">
                <thead>
                  <tr className="bg-[var(--subtle)] text-[10px] font-semibold uppercase tracking-wider text-[var(--ink-3)] border-b border-[var(--line)]">
                    <th className="px-2.5 py-2 text-left w-[125px] border-r border-[var(--line)]">
                      Kelas Pasien
                    </th>
                    {TARIFF_COMPONENTS.map((comp) => (
                      <th key={comp.key} className="px-1.5 py-2 text-right leading-tight">
                        {comp.label}
                      </th>
                    ))}
                    <th className="px-2.5 py-2 text-right w-[95px] bg-[var(--rail)] border-l border-[var(--line)] whitespace-nowrap text-[var(--ink-2)]">
                      Total (Rp)
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--line)]">
                  {masterData.patient_class.map((pc) => (
                    <tr key={pc.code} className="hover:bg-[var(--subtle)]/60">
                      <td className="px-2.5 py-1.5 font-medium text-[var(--ink)] border-r border-[var(--line)] leading-tight">
                        {pc.name}
                      </td>
                      {TARIFF_COMPONENTS.map((comp) => (
                        <td key={comp.key} className="p-1">
                          <Input
                            type="number"
                            min="0"
                            className="!h-8 px-1.5 text-right font-mono text-[11px] [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none"
                            value={getTariffValue(pc.code as PatientClass, comp.key) || ""}
                            onChange={(e) =>
                              onUpdateTariff(pc.code as PatientClass, comp.key, Number(e.target.value) || 0)
                            }
                            placeholder="0"
                          />
                        </td>
                      ))}
                      <td className="px-2.5 py-1.5 text-right font-mono font-semibold text-[11px] tabular-nums text-[var(--ink)] bg-[var(--subtle)]/70 border-l border-[var(--line)] whitespace-nowrap">
                        Rp {formatNumber(calculateRowTotal(pc.code as PatientClass))}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>

        {/* Section 4: Detail & Status Tindakan */}
        <section className="bg-[var(--subtle)] p-5 space-y-4">
          <div>
            <h2 className="text-xs font-bold uppercase tracking-wider text-[var(--ink)]">
              Pengaturan Klinis &amp; Status
            </h2>
            <p className="mt-0.5 text-[11px] text-[var(--ink-3)]">
              Atur estimasi durasi, kategori bedah/darurat, kebutuhan anestesi, dan status aktif.
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 items-end">
            <div className="space-y-1.5">
              <Label htmlFor="duration" className="text-[11px] font-medium text-[var(--ink-2)]">
                Estimasi Durasi (menit)
              </Label>
              <Input
                id="duration"
                type="number"
                min="0"
                value={formData.duration}
                onChange={(e) => onUpdateField("duration", Number(e.target.value) || 0)}
                placeholder="0"
                className="bg-[var(--canvas)] font-mono"
              />
            </div>

            <div className="flex h-10 items-center justify-between gap-2 rounded-[6px] border border-[var(--line)] bg-[var(--canvas)] px-3.5">
              <Label htmlFor="is_surgical" className="text-xs font-medium text-[var(--ink)] cursor-pointer">
                Tindakan Bedah
              </Label>
              <Switch
                id="is_surgical"
                checked={formData.is_surgical}
                onCheckedChange={(v) => onUpdateField("is_surgical", v)}
              />
            </div>

            <div className="flex h-10 items-center justify-between gap-2 rounded-[6px] border border-[var(--line)] bg-[var(--canvas)] px-3.5">
              <Label htmlFor="is_emergency" className="text-xs font-medium text-[var(--ink)] cursor-pointer">
                Tindakan Darurat
              </Label>
              <Switch
                id="is_emergency"
                checked={formData.is_emergency}
                onCheckedChange={(v) => onUpdateField("is_emergency", v)}
              />
            </div>

            <div className="flex h-10 items-center justify-between gap-2 rounded-[6px] border border-[var(--line)] bg-[var(--canvas)] px-3.5">
              <Label htmlFor="is_active" className="text-xs font-medium text-[var(--ink)] cursor-pointer">
                Status Aktif
              </Label>
              <Switch
                id="is_active"
                checked={formData.is_active}
                onCheckedChange={(v) => onUpdateField("is_active", v)}
              />
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5 items-end">
            <div className="flex h-10 items-center justify-between gap-2 rounded-[6px] border border-[var(--line)] bg-[var(--canvas)] px-3.5">
              <Label htmlFor="requires_anesthesia" className="text-xs font-medium text-[var(--ink)] cursor-pointer">
                Memerlukan Anestesi
              </Label>
              <Switch
                id="requires_anesthesia"
                checked={formData.requires_anesthesia}
                onCheckedChange={(v) => onUpdateField("requires_anesthesia", v)}
              />
            </div>

            {formData.requires_anesthesia && (
              <div className="space-y-1.5">
                <Label htmlFor="anesthesia_type" className="text-[11px] font-medium text-[var(--ink-2)]">
                  Jenis Anestesi
                </Label>
                <Combobox
                  options={anesthesiaTypeOptions}
                  value={formData.anesthesia_type}
                  onValueChange={(v) => onUpdateField("anesthesia_type", v)}
                  placeholder="Pilih jenis anestesi"
                  searchPlaceholder="Cari jenis anestesi..."
                  loading={masterDataLoading}
                />
              </div>
            )}
          </div>
        </section>
      </fieldset>

      {/* Footer Bar */}
      <div className="flex items-center justify-between gap-2 border-t border-[var(--line)] bg-[var(--canvas)] px-5 py-3.5">
        <Button variant="outline" type="button" asChild className="h-8 rounded-[5px] px-4 text-xs font-medium">
          <Link to="/procedures">Batal</Link>
        </Button>
        <Button
          type="submit"
          variant="brand"
          disabled={saving}
          className="h-8 rounded-[5px] px-4 text-xs font-semibold gap-1.5"
        >
          {saving ? (
            <>
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
              Menyimpan...
            </>
          ) : (
            <>
              <Save className="h-3.5 w-3.5" />
              {submitLabel}
            </>
          )}
        </Button>
      </div>
    </form>
  );
}
