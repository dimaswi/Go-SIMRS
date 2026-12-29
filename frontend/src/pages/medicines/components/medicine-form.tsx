import type { FormEvent } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { CurrencyInput } from "@/components/ui/currency-input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Switch } from "@/components/ui/switch";
import { Combobox, type ComboboxOption } from "@/components/ui/combobox";
import type { MedicineCategory, MedicineType, MedicineForm as MedicineFormType } from "@/lib/api/medicines";
import { DPHOMappingField } from "../dpho-mapping-field";
import { Loader2, Save } from "lucide-react";

export interface MedicineFormValues {
  code?: string;
  name: string;
  generic_name: string;
  description: string;
  category: MedicineCategory | "";
  type: MedicineType;
  form: MedicineFormType | "";
  strength: string;
  unit: string;
  unit_large: string;
  large_to_small_factor: number;
  manufacturer: string;
  min_stock: number;
  max_stock: number;
  purchase_price: number;
  selling_price: number;
  dpho_kode_obat: string;
  dpho_nama_obat: string;
  indication: string;
  contraindication: string;
  side_effects: string;
  dosage: string;
  interaction: string;
  storage_info: string;
  is_active: boolean;
  require_recipe: boolean;
  notes: string;
}

interface MedicineFormProps {
  mode: "create" | "edit";
  formId?: string;
  formData: MedicineFormValues;
  setFormData: React.Dispatch<React.SetStateAction<MedicineFormValues>>;
  categoryOptions: ComboboxOption[];
  typeOptions: ComboboxOption[];
  formOptions: ComboboxOption[];
  unitOptions: ComboboxOption[];
  loading: boolean;
  onSubmit: (e: FormEvent) => void;
  onCancel: () => void;
}

export function MedicineForm({
  mode,
  formId,
  formData,
  setFormData,
  categoryOptions,
  typeOptions,
  formOptions,
  unitOptions,
  loading,
  onSubmit,
  onCancel,
}: MedicineFormProps) {
  return (
    <form
      id={formId}
      onSubmit={onSubmit}
      className="divide-y divide-[var(--line)]"
    >
      {/* Informasi Dasar */}
      <section className="bg-[var(--canvas)] p-5 space-y-4">
        <div>
          <h2 className="text-xs font-bold uppercase tracking-wider text-[var(--ink)]">
            Informasi Dasar &amp; Klasifikasi
          </h2>
          <p className="mt-0.5 text-[11px] text-[var(--ink-3)]">
            Identitas obat, golongan, bentuk sediaan, satuan, serta pemetaan DPHO BPJS.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-3.5">
          <div className="space-y-1.5">
            <Label className="text-[11px] font-medium text-[var(--ink-2)]">Kode Obat</Label>
            <Input
              value={mode === "create" ? "Otomatis dibuat sistem saat simpan" : formData.code || ""}
              disabled
              className="h-8 rounded-[5px] text-xs bg-[var(--subtle)] text-[var(--ink-2)] font-mono"
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="name" className="text-[11px] font-medium text-[var(--ink-2)]">
              Nama Obat <span className="text-destructive">*</span>
            </Label>
            <Input
              id="name"
              required
              placeholder="Contoh: Paracetamol 500mg"
              value={formData.name}
              onChange={(e) => setFormData((prev) => ({ ...prev, name: e.target.value }))}
              className="h-8 rounded-[5px] text-xs"
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="generic_name" className="text-[11px] font-medium text-[var(--ink-2)]">
              Nama Generik
            </Label>
            <Input
              id="generic_name"
              placeholder="Contoh: Paracetamol"
              value={formData.generic_name}
              onChange={(e) => setFormData((prev) => ({ ...prev, generic_name: e.target.value }))}
              className="h-8 rounded-[5px] text-xs"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-3.5">
          <div className="space-y-1.5">
            <Label className="text-[11px] font-medium text-[var(--ink-2)]">
              Kategori <span className="text-destructive">*</span>
            </Label>
            <Combobox
              options={categoryOptions}
              value={formData.category}
              onValueChange={(value) =>
                setFormData((prev) => ({ ...prev, category: value as MedicineCategory }))
              }
              placeholder="Pilih kategori"
              searchPlaceholder="Cari kategori..."
              emptyText="Kategori tidak ditemukan"
              className="h-8 rounded-[5px] text-xs"
            />
          </div>
          <div className="space-y-1.5">
            <Label className="text-[11px] font-medium text-[var(--ink-2)]">
              Golongan Obat <span className="text-destructive">*</span>
            </Label>
            <Combobox
              options={typeOptions}
              value={formData.type}
              onValueChange={(value) =>
                setFormData((prev) => ({ ...prev, type: value as MedicineType }))
              }
              placeholder="Pilih golongan"
              searchPlaceholder="Cari golongan..."
              emptyText="Golongan tidak ditemukan"
              className="h-8 rounded-[5px] text-xs"
            />
          </div>
          <div className="space-y-1.5">
            <Label className="text-[11px] font-medium text-[var(--ink-2)]">
              Bentuk Sediaan <span className="text-destructive">*</span>
            </Label>
            <Combobox
              options={formOptions}
              value={formData.form}
              onValueChange={(value) =>
                setFormData((prev) => ({ ...prev, form: value as MedicineFormType }))
              }
              placeholder="Pilih bentuk"
              searchPlaceholder="Cari bentuk..."
              emptyText="Bentuk tidak ditemukan"
              className="h-8 rounded-[5px] text-xs"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
          <div className="space-y-1.5">
            <Label htmlFor="strength" className="text-[11px] font-medium text-[var(--ink-2)]">
              Kekuatan / Dosis
            </Label>
            <Input
              id="strength"
              placeholder="Contoh: 500mg, 10ml"
              value={formData.strength}
              onChange={(e) => setFormData((prev) => ({ ...prev, strength: e.target.value }))}
              className="h-8 rounded-[5px] text-xs"
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="unit" className="text-[11px] font-medium text-[var(--ink-2)]">
              Satuan <span className="text-destructive">*</span>
            </Label>
            <Combobox
              options={unitOptions}
              value={formData.unit}
              onValueChange={(value) => setFormData((prev) => ({ ...prev, unit: value }))}
              placeholder="Pilih satuan..."
              searchPlaceholder="Cari satuan..."
              emptyText="Satuan tidak ditemukan"
              className="h-8 rounded-[5px] text-xs"
            />
          </div>
        </div>

        <DPHOMappingField
          valueCode={formData.dpho_kode_obat}
          valueName={formData.dpho_nama_obat}
          onChange={(mapping: { code: string; name: string }) =>
            setFormData((prev) => ({
              ...prev,
              dpho_kode_obat: mapping.code,
              dpho_nama_obat: mapping.name,
            }))
          }
          onClear={() =>
            setFormData((prev) => ({
              ...prev,
              dpho_kode_obat: "",
              dpho_nama_obat: "",
            }))
          }
        />
      </section>

      {/* Harga & Stok */}
      <section className="bg-[var(--subtle)] p-5 space-y-4">
        <div>
          <h2 className="text-xs font-bold uppercase tracking-wider text-[var(--ink)]">
            Harga &amp; Batas Stok
          </h2>
          <p className="mt-0.5 text-[11px] text-[var(--ink-3)]">
            Atur harga beli (HNA), harga jual (HET), serta ambang stok minimum dan maksimum.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-3.5">
          <div className="space-y-1.5">
            <Label htmlFor="purchase_price" className="text-[11px] font-medium text-[var(--ink-2)]">
              Harga Beli (HNA)
            </Label>
            <CurrencyInput
              id="purchase_price"
              placeholder="0"
              value={formData.purchase_price || 0}
              onChange={(val) =>
                setFormData((prev) => ({ ...prev, purchase_price: Number(val) || 0 }))
              }
              className="h-8 rounded-[5px] bg-[var(--canvas)] text-xs"
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="selling_price" className="text-[11px] font-medium text-[var(--ink-2)]">
              Harga Jual (HET)
            </Label>
            <CurrencyInput
              id="selling_price"
              placeholder="0"
              value={formData.selling_price || 0}
              onChange={(val) =>
                setFormData((prev) => ({ ...prev, selling_price: Number(val) || 0 }))
              }
              className="h-8 rounded-[5px] bg-[var(--canvas)] text-xs"
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="min_stock" className="text-[11px] font-medium text-[var(--ink-2)]">
              Stok Minimum
            </Label>
            <Input
              id="min_stock"
              type="number"
              min={0}
              placeholder="0"
              value={formData.min_stock || ""}
              onChange={(e) =>
                setFormData((prev) => ({ ...prev, min_stock: parseInt(e.target.value) || 0 }))
              }
              className="h-8 rounded-[5px] bg-[var(--canvas)] text-xs font-mono"
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="max_stock" className="text-[11px] font-medium text-[var(--ink-2)]">
              Stok Maksimum
            </Label>
            <Input
              id="max_stock"
              type="number"
              min={0}
              placeholder="100"
              value={formData.max_stock || ""}
              onChange={(e) =>
                setFormData((prev) => ({ ...prev, max_stock: parseInt(e.target.value) || 0 }))
              }
              className="h-8 rounded-[5px] bg-[var(--canvas)] text-xs font-mono"
            />
          </div>
        </div>
      </section>

      {/* Informasi Medis */}
      <section className="bg-[var(--canvas)] p-5 space-y-4">
        <div>
          <h2 className="text-xs font-bold uppercase tracking-wider text-[var(--ink)]">
            Informasi Medis &amp; Klinis
          </h2>
          <p className="mt-0.5 text-[11px] text-[var(--ink-3)]">
            Referensi farmakologis untuk telaah resep dan edukasi pasien.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
          <div className="space-y-1.5">
            <Label htmlFor="indication" className="text-[11px] font-medium text-[var(--ink-2)]">
              Indikasi
            </Label>
            <Textarea
              id="indication"
              placeholder="Indikasi penggunaan obat..."
              value={formData.indication}
              onChange={(e) => setFormData((prev) => ({ ...prev, indication: e.target.value }))}
              className="rounded-[5px] text-xs min-h-[64px] resize-none"
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="contraindication" className="text-[11px] font-medium text-[var(--ink-2)]">
              Kontraindikasi
            </Label>
            <Textarea
              id="contraindication"
              placeholder="Kondisi di mana obat tidak boleh digunakan..."
              value={formData.contraindication}
              onChange={(e) =>
                setFormData((prev) => ({ ...prev, contraindication: e.target.value }))
              }
              className="rounded-[5px] text-xs min-h-[64px] resize-none"
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="dosage" className="text-[11px] font-medium text-[var(--ink-2)]">
              Dosis
            </Label>
            <Textarea
              id="dosage"
              placeholder="Petunjuk dosis penggunaan..."
              value={formData.dosage}
              onChange={(e) => setFormData((prev) => ({ ...prev, dosage: e.target.value }))}
              className="rounded-[5px] text-xs min-h-[64px] resize-none"
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="side_effects" className="text-[11px] font-medium text-[var(--ink-2)]">
              Efek Samping
            </Label>
            <Textarea
              id="side_effects"
              placeholder="Efek samping yang mungkin terjadi..."
              value={formData.side_effects}
              onChange={(e) => setFormData((prev) => ({ ...prev, side_effects: e.target.value }))}
              className="rounded-[5px] text-xs min-h-[64px] resize-none"
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="interaction" className="text-[11px] font-medium text-[var(--ink-2)]">
              Interaksi Obat
            </Label>
            <Textarea
              id="interaction"
              placeholder="Interaksi dengan obat lain..."
              value={formData.interaction}
              onChange={(e) => setFormData((prev) => ({ ...prev, interaction: e.target.value }))}
              className="rounded-[5px] text-xs min-h-[64px] resize-none"
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="storage_info" className="text-[11px] font-medium text-[var(--ink-2)]">
              Penyimpanan
            </Label>
            <Textarea
              id="storage_info"
              placeholder="Cara penyimpanan obat..."
              value={formData.storage_info}
              onChange={(e) => setFormData((prev) => ({ ...prev, storage_info: e.target.value }))}
              className="rounded-[5px] text-xs min-h-[64px] resize-none"
            />
          </div>
        </div>
      </section>

      {/* Properti & Catatan Tambahan */}
      <section className="bg-[var(--subtle)] p-5 space-y-4">
        <div>
          <h2 className="text-xs font-bold uppercase tracking-wider text-[var(--ink)]">
            Properti &amp; Catatan Tambahan
          </h2>
          <p className="mt-0.5 text-[11px] text-[var(--ink-3)]">
            Pengaturan resep dokter, status ketersediaan obat, dan keterangan tambahan.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
          <div className="flex items-center justify-between rounded-[6px] border border-[var(--line)] bg-[var(--canvas)] px-3.5 py-2.5">
            <div>
              <Label htmlFor="require_recipe" className="text-xs font-medium text-[var(--ink)] cursor-pointer">
                Butuh Resep Dokter
              </Label>
              <p className="text-[11px] text-[var(--ink-3)]">
                Obat hanya bisa diberikan dengan resep
              </p>
            </div>
            <Switch
              id="require_recipe"
              checked={formData.require_recipe}
              onCheckedChange={(checked) =>
                setFormData((prev) => ({ ...prev, require_recipe: checked }))
              }
            />
          </div>
          <div className="flex items-center justify-between rounded-[6px] border border-[var(--line)] bg-[var(--canvas)] px-3.5 py-2.5">
            <div>
              <Label htmlFor="is_active" className="text-xs font-medium text-[var(--ink)] cursor-pointer">
                Status Obat Aktif
              </Label>
              <p className="text-[11px] text-[var(--ink-3)]">
                Status obat aktif/tersedia di modul layanan
              </p>
            </div>
            <Switch
              id="is_active"
              checked={formData.is_active}
              onCheckedChange={(checked) =>
                setFormData((prev) => ({ ...prev, is_active: checked }))
              }
            />
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
          <div className="space-y-1.5">
            <Label htmlFor="description" className="text-[11px] font-medium text-[var(--ink-2)]">
              Deskripsi
            </Label>
            <Textarea
              id="description"
              placeholder="Deskripsi obat..."
              value={formData.description}
              onChange={(e) => setFormData((prev) => ({ ...prev, description: e.target.value }))}
              className="rounded-[5px] bg-[var(--canvas)] text-xs min-h-[64px] resize-none"
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="notes" className="text-[11px] font-medium text-[var(--ink-2)]">
              Catatan
            </Label>
            <Textarea
              id="notes"
              placeholder="Catatan tambahan..."
              value={formData.notes}
              onChange={(e) => setFormData((prev) => ({ ...prev, notes: e.target.value }))}
              className="rounded-[5px] bg-[var(--canvas)] text-xs min-h-[64px] resize-none"
            />
          </div>
        </div>
      </section>

      {/* Action Footer */}
      <div className="flex items-center justify-between gap-2 bg-[var(--canvas)] px-5 py-3.5">
        <Button
          type="button"
          variant="outline"
          onClick={onCancel}
          disabled={loading}
          className="h-8 rounded-[5px] px-4 text-xs font-medium"
        >
          Batal
        </Button>
        <Button
          type="submit"
          variant="brand"
          disabled={loading}
          className="h-8 rounded-[5px] px-4 text-xs font-semibold gap-1.5"
        >
          {loading ? (
            <>
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
              Menyimpan...
            </>
          ) : (
            <>
              <Save className="h-3.5 w-3.5" />
              {mode === "create" ? "Simpan Obat" : "Simpan Perubahan"}
            </>
          )}
        </Button>
      </div>
    </form>
  );
}
