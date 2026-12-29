import { useNavigate } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { Combobox, type ComboboxOption } from "@/components/ui/combobox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import {
  ROOM_TARIFF_COMPONENTS,
  type Employee,
  type MasterData,
  type RoomTariffRequest,
} from "@/lib/api";
import { Loader2, Save } from "lucide-react";

export interface RoomFormValues {
  code?: string;
  name: string;
  queue_code: string;
  service_type: string;
  room_type: string;
  total_floors: number;
  tariff_per_day: number;
  registration_fee: number;
  facilities: string;
  description: string;
  has_bed: boolean;
  has_schedule: boolean;
  is_active: boolean;
  pic_employee_id: number | null;
  tariffs: RoomTariffRequest[];
}

interface RoomFormProps {
  mode: "create" | "edit";
  formData: RoomFormValues;
  masterData: Record<string, MasterData[]>;
  employees: Employee[];
  saving: boolean;
  onChange: (updater: (prev: RoomFormValues) => RoomFormValues) => void;
  onSubmit: (e: React.FormEvent) => void;
}

const formatCurrency = (value: number) =>
  new Intl.NumberFormat("id-ID", {
    style: "currency",
    currency: "IDR",
    minimumFractionDigits: 0,
    maximumFractionDigits: 0,
  }).format(value);

export function RoomForm({
  mode,
  formData,
  masterData,
  employees,
  saving,
  onChange,
  onSubmit,
}: RoomFormProps) {
  const navigate = useNavigate();

  const serviceTypeOptions: ComboboxOption[] = (masterData.service_type || []).map((item) => ({
    value: item.code,
    label: item.name,
  }));

  const roomTypeOptions: ComboboxOption[] = (masterData.room_type || []).map((item) => ({
    value: item.code,
    label: item.name,
  }));

  const employeeOptions: ComboboxOption[] = employees.map((emp) => ({
    value: emp.id.toString(),
    label: `${emp.nama_lengkap} (${emp.nik})`,
  }));

  const updateTariff = (patientClass: string, component: string, value: number) => {
    onChange((prev) => ({
      ...prev,
      tariffs:
        prev.tariffs?.map((t) =>
          t.patient_class === patientClass
            ? ({ ...t, [component]: value } as unknown as RoomTariffRequest)
            : t
        ) || [],
    }));
  };

  const getTariffValue = (patientClass: string, component: string): number => {
    const tariff = formData.tariffs?.find((t) => t.patient_class === patientClass);
    return tariff ? (tariff[component as keyof RoomTariffRequest] as number) || 0 : 0;
  };

  const calculateRowTotal = (patientClass: string): number => {
    const tariff = formData.tariffs?.find((t) => t.patient_class === patientClass);
    if (!tariff) return 0;
    return ROOM_TARIFF_COMPONENTS.reduce(
      (sum: number, comp: any) => sum + ((tariff[comp.key as keyof RoomTariffRequest] as number) || 0),
      0
    );
  };

  const patientClasses = masterData.patient_class || [];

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
              Informasi Dasar Ruangan
            </h2>
            <p className="mt-0.5 text-[11px] text-[var(--ink-3)]">
              Atur identitas ruangan, kode antrean, jenis layanan, tipe ruangan, dan penanggung jawab.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-3.5">
            <div className="space-y-1.5">
              <Label className="text-[11px] font-medium text-[var(--ink-2)]">Kode Ruangan</Label>
              <Input
                value={mode === "create" ? "Otomatis dibuat sistem saat simpan" : formData.code || ""}
                disabled
                className="bg-[var(--subtle)] font-mono text-[var(--ink-2)]"
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="name" className="text-[11px] font-medium text-[var(--ink-2)]">
                Nama Ruangan <span className="text-destructive">*</span>
              </Label>
              <Input
                id="name"
                required
                placeholder="Contoh: BIR ALI"
                value={formData.name}
                onChange={(e) => onChange((prev) => ({ ...prev, name: e.target.value }))}
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="queue_code" className="text-[11px] font-medium text-[var(--ink-2)]">
                Kode Antrean <span className="text-[var(--ink-3)]">(opsional)</span>
              </Label>
              <Input
                id="queue_code"
                placeholder="Contoh: A, B, L, R (A001, B001)"
                maxLength={5}
                value={formData.queue_code}
                onChange={(e) =>
                  onChange((prev) => ({ ...prev, queue_code: e.target.value.toUpperCase() }))
                }
                className="font-mono uppercase"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-3.5">
            <div className="space-y-1.5">
              <Label className="text-[11px] font-medium text-[var(--ink-2)]">
                Jenis Layanan <span className="text-destructive">*</span>
              </Label>
              <Combobox
                options={serviceTypeOptions}
                value={formData.service_type}
                onValueChange={(value) => onChange((prev) => ({ ...prev, service_type: value }))}
                placeholder="Pilih jenis layanan"
                searchPlaceholder="Cari layanan..."
              />
            </div>

            <div className="space-y-1.5">
              <Label className="text-[11px] font-medium text-[var(--ink-2)]">
                Tipe Ruangan <span className="text-destructive">*</span>
              </Label>
              <Combobox
                options={roomTypeOptions}
                value={formData.room_type}
                onValueChange={(value) => onChange((prev) => ({ ...prev, room_type: value }))}
                placeholder="Pilih tipe ruangan"
                searchPlaceholder="Cari tipe..."
              />
            </div>

            <div className="space-y-1.5">
              <Label className="text-[11px] font-medium text-[var(--ink-2)]">Penanggung Jawab</Label>
              <Combobox
                options={employeeOptions}
                value={formData.pic_employee_id?.toString() || ""}
                onValueChange={(value) =>
                  onChange((prev) => ({
                    ...prev,
                    pic_employee_id: value ? parseInt(value) : null,
                  }))
                }
                placeholder="Pilih penanggung jawab"
                searchPlaceholder="Cari karyawan..."
              />
            </div>
          </div>
        </section>

        {/* Section 2: Kapasitas, Fitur & Fasilitas */}
        <section className="bg-[var(--subtle)] p-5 space-y-4">
          <div>
            <h2 className="text-xs font-bold uppercase tracking-wider text-[var(--ink)]">
              Fitur, Kapasitas &amp; Fasilitas
            </h2>
            <p className="mt-0.5 text-[11px] text-[var(--ink-3)]">
              Tentukan ketersediaan tempat tidur, jadwal praktik, status aktif, dan fasilitas ruangan.
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 items-end">
            <div className="flex h-10 items-center justify-between gap-2 rounded-[6px] border border-[var(--line)] bg-[var(--canvas)] px-3.5">
              <Label htmlFor="has_bed" className="text-xs font-medium text-[var(--ink)] cursor-pointer">
                Punya Tempat Tidur
              </Label>
              <Switch
                id="has_bed"
                checked={formData.has_bed}
                onCheckedChange={(checked) => onChange((prev) => ({ ...prev, has_bed: checked }))}
              />
            </div>

            <div className="flex h-10 items-center justify-between gap-2 rounded-[6px] border border-[var(--line)] bg-[var(--canvas)] px-3.5">
              <Label htmlFor="has_schedule" className="text-xs font-medium text-[var(--ink)] cursor-pointer">
                Butuh Jadwal
              </Label>
              <Switch
                id="has_schedule"
                checked={formData.has_schedule}
                onCheckedChange={(checked) =>
                  onChange((prev) => ({ ...prev, has_schedule: checked }))
                }
              />
            </div>

            <div className="flex h-10 items-center justify-between gap-2 rounded-[6px] border border-[var(--line)] bg-[var(--canvas)] px-3.5">
              <Label htmlFor="is_active" className="text-xs font-medium text-[var(--ink)] cursor-pointer">
                Ruangan Aktif
              </Label>
              <Switch
                id="is_active"
                checked={formData.is_active}
                onCheckedChange={(checked) => onChange((prev) => ({ ...prev, is_active: checked }))}
              />
            </div>

            {formData.service_type === "rawat_inap" && (
              <div className="space-y-1.5">
                <Label htmlFor="total_floors" className="text-[11px] font-medium text-[var(--ink-2)]">
                  Jumlah Lantai
                </Label>
                <Input
                  id="total_floors"
                  type="number"
                  min={1}
                  value={formData.total_floors}
                  onChange={(e) =>
                    onChange((prev) => ({ ...prev, total_floors: parseInt(e.target.value) || 1 }))
                  }
                  className="bg-[var(--canvas)] font-mono"
                />
              </div>
            )}
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
            <div className="space-y-1.5">
              <Label htmlFor="facilities" className="text-[11px] font-medium text-[var(--ink-2)]">
                Fasilitas
              </Label>
              <Textarea
                id="facilities"
                value={formData.facilities}
                onChange={(e) => onChange((prev) => ({ ...prev, facilities: e.target.value }))}
                placeholder="Contoh: AC, TV, Kamar Mandi Dalam, dll."
                rows={2}
                className="bg-[var(--canvas)]"
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="description" className="text-[11px] font-medium text-[var(--ink-2)]">
                Deskripsi
              </Label>
              <Textarea
                id="description"
                value={formData.description}
                onChange={(e) => onChange((prev) => ({ ...prev, description: e.target.value }))}
                placeholder="Keterangan tambahan tentang ruangan"
                rows={2}
                className="bg-[var(--canvas)]"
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
            {patientClasses.length > 0 && (
              <span className="rounded-[5px] border border-[var(--line)] bg-[var(--subtle)] px-2.5 py-0.5 text-[11px] font-mono text-[var(--ink-2)]">
                {patientClasses.length} kelas pasien
              </span>
            )}
          </div>

          {patientClasses.length === 0 ? (
            <div className="rounded-[6px] border border-[var(--line)] bg-[var(--subtle)] py-8 text-center text-xs text-[var(--ink-3)]">
              Tidak ada data kelas pasien
            </div>
          ) : (
            <div className="overflow-x-auto rounded-[6px] border border-[var(--line)] w-full max-w-full">
              <table className="w-full text-xs">
                <thead>
                  <tr className="bg-[var(--subtle)] text-[10px] font-semibold uppercase tracking-wider text-[var(--ink-3)] border-b border-[var(--line)]">
                    <th className="px-2.5 py-2 text-left w-[140px] border-r border-[var(--line)]">
                      Kelas Pasien
                    </th>
                    {ROOM_TARIFF_COMPONENTS.map((comp: any) => (
                      <th key={comp.key} className="px-2 py-2 text-right leading-tight">
                        {comp.label}
                      </th>
                    ))}
                    <th className="px-2.5 py-2 text-right w-[120px] bg-[var(--rail)] border-l border-[var(--line)] whitespace-nowrap text-[var(--ink-2)]">
                      Total
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--line)]">
                  {patientClasses.map((pc: { code: string; name: string }) => (
                    <tr key={pc.code} className="hover:bg-[var(--subtle)]/60">
                      <td className="px-2.5 py-1.5 font-medium text-[var(--ink)] border-r border-[var(--line)] leading-tight">
                        {pc.name}
                      </td>
                      {ROOM_TARIFF_COMPONENTS.map((comp: any) => (
                        <td key={comp.key} className="p-1.5">
                          <Input
                            type="number"
                            min="0"
                            className="!h-8 px-2 text-right font-mono text-xs [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none"
                            value={getTariffValue(pc.code, comp.key) || ""}
                            onChange={(e) =>
                              updateTariff(pc.code, comp.key, Number(e.target.value) || 0)
                            }
                            placeholder="0"
                          />
                        </td>
                      ))}
                      <td className="px-2.5 py-1.5 text-right font-mono font-semibold text-xs tabular-nums text-[var(--ink)] bg-[var(--subtle)]/70 border-l border-[var(--line)] whitespace-nowrap">
                        {formatCurrency(calculateRowTotal(pc.code))}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      </fieldset>

      {/* Footer Bar */}
      <div className="flex items-center justify-between gap-2 border-t border-[var(--line)] bg-[var(--canvas)] px-5 py-3.5">
        <Button
          type="button"
          variant="outline"
          onClick={() => navigate("/rooms")}
          className="h-8 rounded-[5px] px-4 text-xs font-medium"
        >
          Batal
        </Button>
        <Button
          type="submit"
          variant="brand"
          disabled={saving}
          className="h-8 rounded-[5px] px-4 text-xs font-semibold gap-1.5"
        >
          {saving ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Save className="h-3.5 w-3.5" />}
          {mode === "edit" ? "Simpan Perubahan" : "Simpan Ruangan"}
        </Button>
      </div>
    </form>
  );
}
