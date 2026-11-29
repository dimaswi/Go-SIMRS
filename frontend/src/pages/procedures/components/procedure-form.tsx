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
        className="min-w-0 divide-y divide-neutral-200 dark:divide-neutral-800 [&_input]:h-9 [&_input]:rounded-none [&_input]:text-xs [&_textarea]:rounded-none [&_textarea]:text-xs [&_[role=combobox]]:h-9 [&_[role=combobox]]:rounded-none [&_[role=combobox]]:text-xs"
      >
        {/* Section 1: Informasi Dasar */}
        <section className="p-4 sm:p-5 space-y-4">
          <div className="border-l-2 border-neutral-900 dark:border-neutral-100 pl-2.5 text-xs font-bold uppercase tracking-wider text-neutral-900 dark:text-neutral-100">
            Informasi Dasar
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <Label htmlFor="code" className="text-[11px] font-medium text-muted-foreground">
                Kode Tindakan <span className="text-destructive">*</span>
              </Label>
              <div className="flex items-stretch">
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
                  className="h-9 w-9 rounded-none border-l-0 shrink-0 shadow-none"
                >
                  <RefreshCw className="h-3.5 w-3.5" />
                </Button>
              </div>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="name" className="text-[11px] font-medium text-muted-foreground">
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
            <Label htmlFor="description" className="text-[11px] font-medium text-muted-foreground">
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

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="space-y-1.5">
              <Label htmlFor="procedure_type" className="text-[11px] font-medium text-muted-foreground">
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
              <Label htmlFor="service_type" className="text-[11px] font-medium text-muted-foreground">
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
              <Label htmlFor="procedure_group" className="text-[11px] font-medium text-muted-foreground">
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
              <Label htmlFor="specialty" className="text-[11px] font-medium text-muted-foreground">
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
        <section className="p-4 sm:p-5 space-y-4">
          <div className="border-l-2 border-neutral-900 dark:border-neutral-100 pl-2.5 text-xs font-bold uppercase tracking-wider text-neutral-900 dark:text-neutral-100">
            Klasifikasi INA-CBG &amp; Pengkodean
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="space-y-1.5">
              <Label htmlFor="inacbg_code" className="text-[11px] font-medium text-muted-foreground">
                Kode INA-CBG
              </Label>
              <Input
                id="inacbg_code"
                value={formData.inacbg_code}
                onChange={(e) => onUpdateField("inacbg_code", e.target.value)}
                placeholder="Contoh: I-1-10-I"
                className="font-mono"
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="inacbg_name" className="text-[11px] font-medium text-muted-foreground">
                Nama INA-CBG
              </Label>
              <Input
                id="inacbg_name"
                value={formData.inacbg_name}
                onChange={(e) => onUpdateField("inacbg_name", e.target.value)}
                placeholder="Nama grup INA-CBG"
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="icd9cm_code" className="text-[11px] font-medium text-muted-foreground">
                Kode ICD-9-CM
              </Label>
              <Input
                id="icd9cm_code"
                value={formData.icd9cm_code}
                onChange={(e) => onUpdateField("icd9cm_code", e.target.value)}
                placeholder="Contoh: 89.03"
                className="font-mono"
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="icd10pcs_code" className="text-[11px] font-medium text-muted-foreground">
                Kode ICD-10-PCS
              </Label>
              <Input
                id="icd10pcs_code"
                value={formData.icd10pcs_code}
                onChange={(e) => onUpdateField("icd10pcs_code", e.target.value)}
                placeholder="Kode ICD-10-PCS"
                className="font-mono"
              />
            </div>
          </div>
        </section>

        {/* Section 3: Tarif Per Kelas Pasien */}
        <section className="p-4 sm:p-5 space-y-3 min-w-0">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="border-l-2 border-neutral-900 dark:border-neutral-100 pl-2.5 text-xs font-bold uppercase tracking-wider text-neutral-900 dark:text-neutral-100">
              Tarif Per Kelas Pasien
            </div>
            {!masterDataLoading && masterData.patient_class.length > 0 && (
              <span className="border border-neutral-200 dark:border-neutral-800 bg-neutral-50 dark:bg-neutral-900 px-2.5 py-0.5 text-[11px] font-mono text-muted-foreground">
                {masterData.patient_class.length} kelas pasien
              </span>
            )}
          </div>

          {masterDataLoading ? (
            <div className="border border-neutral-200 dark:border-neutral-800 py-8 flex items-center justify-center gap-2 text-xs text-muted-foreground">
              <Loader2 className="h-4 w-4 animate-spin" />
              Memuat data kelas pasien...
            </div>
          ) : masterData.patient_class.length === 0 ? (
            <div className="border border-dashed border-neutral-300 dark:border-neutral-700 py-8 text-center text-xs text-muted-foreground">
              Tidak ada data kelas pasien
            </div>
          ) : (
            <div className="border border-neutral-200 dark:border-neutral-800 w-full max-w-full overflow-x-auto">
              <table className="w-full text-xs">
                <thead>
                  <tr className="bg-neutral-50 dark:bg-neutral-900 text-[10px] font-semibold uppercase tracking-wider text-muted-foreground border-b border-neutral-200 dark:border-neutral-800">
                    <th className="px-2.5 py-2 text-left w-[125px] border-r border-neutral-200 dark:border-neutral-800">
                      Kelas Pasien
                    </th>
                    {TARIFF_COMPONENTS.map((comp) => (
                      <th key={comp.key} className="px-1.5 py-2 text-right leading-tight">
                        {comp.label}
                      </th>
                    ))}
                    <th className="px-2.5 py-2 text-right w-[95px] bg-neutral-100/80 dark:bg-neutral-800/80 border-l border-neutral-200 dark:border-neutral-800 whitespace-nowrap">
                      Total (Rp)
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-neutral-200 dark:divide-neutral-800">
                  {masterData.patient_class.map((pc) => (
                    <tr key={pc.code} className="hover:bg-neutral-50/40 dark:hover:bg-neutral-900/20">
                      <td className="px-2.5 py-1.5 font-medium text-foreground border-r border-neutral-200 dark:border-neutral-800 leading-tight">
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
                      <td className="px-2.5 py-1.5 text-right font-mono font-semibold text-[11px] tabular-nums bg-neutral-50/70 dark:bg-neutral-900/40 border-l border-neutral-200 dark:border-neutral-800 whitespace-nowrap">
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
        <section className="p-4 sm:p-5 space-y-4">
          <div className="border-l-2 border-neutral-900 dark:border-neutral-100 pl-2.5 text-xs font-bold uppercase tracking-wider text-neutral-900 dark:text-neutral-100">
            Pengaturan Klinis &amp; Status
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 items-end">
            <div className="space-y-1.5">
              <Label htmlFor="duration" className="text-[11px] font-medium text-muted-foreground">
                Estimasi Durasi (menit)
              </Label>
              <Input
                id="duration"
                type="number"
                min="0"
                value={formData.duration}
                onChange={(e) => onUpdateField("duration", Number(e.target.value) || 0)}
                placeholder="0"
                className="font-mono"
              />
            </div>

            <div className="h-9 border border-neutral-200 dark:border-neutral-800 px-3 flex items-center justify-between gap-2 bg-background">
              <Label htmlFor="is_surgical" className="text-xs font-medium cursor-pointer">
                Tindakan Bedah
              </Label>
              <Switch
                id="is_surgical"
                checked={formData.is_surgical}
                onCheckedChange={(v) => onUpdateField("is_surgical", v)}
              />
            </div>

            <div className="h-9 border border-neutral-200 dark:border-neutral-800 px-3 flex items-center justify-between gap-2 bg-background">
              <Label htmlFor="is_emergency" className="text-xs font-medium cursor-pointer">
                Tindakan Darurat
              </Label>
              <Switch
                id="is_emergency"
                checked={formData.is_emergency}
                onCheckedChange={(v) => onUpdateField("is_emergency", v)}
              />
            </div>

            <div className="h-9 border border-neutral-200 dark:border-neutral-800 px-3 flex items-center justify-between gap-2 bg-background">
              <Label htmlFor="is_active" className="text-xs font-medium cursor-pointer">
                Status Aktif
              </Label>
              <Switch
                id="is_active"
                checked={formData.is_active}
                onCheckedChange={(v) => onUpdateField("is_active", v)}
              />
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 items-end">
            <div className="h-9 border border-neutral-200 dark:border-neutral-800 px-3 flex items-center justify-between gap-2 bg-background">
              <Label htmlFor="requires_anesthesia" className="text-xs font-medium cursor-pointer">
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
                <Label htmlFor="anesthesia_type" className="text-[11px] font-medium text-muted-foreground">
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
      <div className="px-4 sm:px-5 py-3 bg-neutral-50/60 dark:bg-neutral-900/40 border-t border-neutral-200 dark:border-neutral-800 flex items-center justify-end gap-2">
        <Button variant="outline" type="button" asChild className="rounded-none h-8 px-4 text-xs font-medium shadow-none">
          <Link to="/procedures">Batal</Link>
        </Button>
        <Button
          type="submit"
          disabled={saving}
          className="bg-neutral-900 text-white dark:bg-white dark:text-neutral-900 hover:bg-neutral-800 dark:hover:bg-neutral-200 rounded-none h-8 px-4 text-xs font-semibold shadow-none"
        >
          {saving ? (
            <>
              <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" />
              Menyimpan...
            </>
          ) : (
            <>
              <Save className="mr-1.5 h-3.5 w-3.5" />
              {submitLabel}
            </>
          )}
        </Button>
      </div>
    </form>
  );
}
