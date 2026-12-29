import type { FormEvent } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { CurrencyInput } from "@/components/ui/currency-input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Switch } from "@/components/ui/switch";
import { Combobox, type ComboboxOption } from "@/components/ui/combobox";
import type { InventoryCategory, InventoryItemGroup, InventoryItemScope } from "@/lib/api/inventories";
import { Loader2, Save } from "lucide-react";

export interface InventoryFormValues {
  code?: string;
  name: string;
  description: string;
  category: InventoryCategory | "";
  item_group: InventoryItemGroup;
  item_scope: InventoryItemScope;
  unit: string;
  brand: string;
  model: string;
  min_stock: number;
  max_stock: number;
  current_stock: number;
  price: number;
  is_consumable: boolean;
  is_reusable: boolean;
  require_serial: boolean;
  is_active: boolean;
  specifications: string;
  notes: string;
}

const ITEM_GROUP_OPTIONS: ComboboxOption[] = [
  { value: "bhp", label: "BHP" },
  { value: "other", label: "Lainnya" },
];

const ITEM_SCOPE_OPTIONS: ComboboxOption[] = [
  { value: "unit", label: "Unit" },
  { value: "pharmacy", label: "Farmasi" },
  { value: "both", label: "Unit & Farmasi" },
];

interface InventoryFormProps {
  mode: "create" | "edit";
  formId?: string;
  formData: InventoryFormValues;
  setFormData: React.Dispatch<React.SetStateAction<InventoryFormValues>>;
  categoryOptions: ComboboxOption[];
  unitOptions: ComboboxOption[];
  loading: boolean;
  onSubmit: (e: FormEvent) => void;
  onCancel: () => void;
}

export function InventoryForm({
  mode,
  formId,
  formData,
  setFormData,
  categoryOptions,
  unitOptions,
  loading,
  onSubmit,
  onCancel,
}: InventoryFormProps) {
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
            Identitas barang, kategori, satuan, harga satuan, kelompok, merek, dan model.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-3.5">
          <div className="space-y-1.5">
            <Label htmlFor="code" className="text-[11px] font-medium text-[var(--ink-2)]">
              Kode Inventaris
            </Label>
            <Input
              id="code"
              value={mode === "create" ? "Otomatis dibuat sistem saat simpan" : formData.code || ""}
              disabled
              className="h-8 rounded-[5px] text-xs bg-[var(--subtle)] text-[var(--ink-2)] font-mono"
            />
          </div>

          <div className="space-y-1.5 md:col-span-2">
            <Label htmlFor="name" className="text-[11px] font-medium text-[var(--ink-2)]">
              Nama Inventaris <span className="text-destructive">*</span>
            </Label>
            <Input
              id="name"
              required
              placeholder="Contoh: Stetoskop Digital"
              value={formData.name}
              onChange={(e) => setFormData((prev) => ({ ...prev, name: e.target.value }))}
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
                setFormData((prev) => ({ ...prev, category: value as InventoryCategory }))
              }
              placeholder="Pilih kategori"
              searchPlaceholder="Cari kategori..."
              emptyText="Kategori tidak ditemukan"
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

          <div className="space-y-1.5">
            <Label htmlFor="price" className="text-[11px] font-medium text-[var(--ink-2)]">
              Harga Satuan
            </Label>
            <CurrencyInput
              id="price"
              placeholder="0"
              value={formData.price || 0}
              onChange={(val) =>
                setFormData((prev) => ({ ...prev, price: Number(val) || 0 }))
              }
              className="h-8 rounded-[5px] text-xs"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-3.5">
          <div className="space-y-1.5">
            <Label className="text-[11px] font-medium text-[var(--ink-2)]">Kelompok Barang</Label>
            <Combobox
              options={ITEM_GROUP_OPTIONS}
              value={formData.item_group}
              onValueChange={(value) =>
                setFormData((prev) => ({ ...prev, item_group: value as InventoryItemGroup }))
              }
              placeholder="Pilih kelompok"
              searchPlaceholder="Cari kelompok..."
              emptyText="Kelompok tidak ditemukan"
              className="h-8 rounded-[5px] text-xs"
            />
          </div>

          <div className="space-y-1.5">
            <Label className="text-[11px] font-medium text-[var(--ink-2)]">Pengelola Barang</Label>
            <Combobox
              options={ITEM_SCOPE_OPTIONS}
              value={formData.item_scope}
              onValueChange={(value) =>
                setFormData((prev) => ({ ...prev, item_scope: value as InventoryItemScope }))
              }
              placeholder="Pilih pengelola"
              searchPlaceholder="Cari pengelola..."
              emptyText="Pengelola tidak ditemukan"
              className="h-8 rounded-[5px] text-xs"
            />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="brand" className="text-[11px] font-medium text-[var(--ink-2)]">
              Merek
            </Label>
            <Input
              id="brand"
              placeholder="Contoh: Philips"
              value={formData.brand}
              onChange={(e) => setFormData((prev) => ({ ...prev, brand: e.target.value }))}
              className="h-8 rounded-[5px] text-xs"
            />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="model" className="text-[11px] font-medium text-[var(--ink-2)]">
              Model
            </Label>
            <Input
              id="model"
              placeholder="Contoh: HD-200"
              value={formData.model}
              onChange={(e) => setFormData((prev) => ({ ...prev, model: e.target.value }))}
              className="h-8 rounded-[5px] text-xs"
            />
          </div>
        </div>
      </section>

      {/* Informasi Stok */}
      <section className="bg-[var(--subtle)] p-5 space-y-4">
        <div>
          <h2 className="text-xs font-bold uppercase tracking-wider text-[var(--ink)]">
            Informasi Stok
          </h2>
          <p className="mt-0.5 text-[11px] text-[var(--ink-3)]">
            Atur stok awal serta ambang stok minimum dan maksimum untuk peringatan persediaan.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-3.5">
          <div className="space-y-1.5">
            <Label htmlFor="current_stock" className="text-[11px] font-medium text-[var(--ink-2)]">
              {mode === "create" ? "Stok Awal" : "Stok Saat Ini (Read Only)"}
            </Label>
            <Input
              id="current_stock"
              type="number"
              min={0}
              disabled={mode === "edit"}
              placeholder="0"
              value={mode === "edit" ? formData.current_stock : formData.current_stock || ""}
              onChange={(e) =>
                setFormData((prev) => ({
                  ...prev,
                  current_stock: parseInt(e.target.value) || 0,
                }))
              }
              className={`h-8 rounded-[5px] text-xs font-mono ${mode === "edit" ? "bg-[var(--rail)] text-[var(--ink-2)]" : "bg-[var(--canvas)]"}`}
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

      {/* Properti */}
      <section className="bg-[var(--canvas)] p-5 space-y-4">
        <div>
          <h2 className="text-xs font-bold uppercase tracking-wider text-[var(--ink)]">
            Properti Operasional
          </h2>
          <p className="mt-0.5 text-[11px] text-[var(--ink-3)]">
            Karakteristik pemakaian, pelacakan nomor seri, dan status aktif barang.
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          <div className="flex items-center justify-between rounded-[6px] border border-[var(--line)] bg-[var(--subtle)] px-3.5 py-2.5">
            <div>
              <Label htmlFor="is_consumable" className="text-xs font-medium text-[var(--ink)] cursor-pointer">
                Habis Pakai
              </Label>
              <p className="text-[11px] text-[var(--ink-3)]">Barang sekali pakai</p>
            </div>
            <Switch
              id="is_consumable"
              checked={formData.is_consumable}
              onCheckedChange={(checked) =>
                setFormData((prev) => ({ ...prev, is_consumable: checked }))
              }
            />
          </div>

          <div className="flex items-center justify-between rounded-[6px] border border-[var(--line)] bg-[var(--subtle)] px-3.5 py-2.5">
            <div>
              <Label htmlFor="is_reusable" className="text-xs font-medium text-[var(--ink)] cursor-pointer">
                Dipakai Ulang
              </Label>
              <p className="text-[11px] text-[var(--ink-3)]">Penggunaan berulang</p>
            </div>
            <Switch
              id="is_reusable"
              checked={formData.is_reusable}
              onCheckedChange={(checked) =>
                setFormData((prev) => ({ ...prev, is_reusable: checked }))
              }
            />
          </div>

          <div className="flex items-center justify-between rounded-[6px] border border-[var(--line)] bg-[var(--subtle)] px-3.5 py-2.5">
            <div>
              <Label htmlFor="require_serial" className="text-xs font-medium text-[var(--ink)] cursor-pointer">
                Wajib Serial Number
              </Label>
              <p className="text-[11px] text-[var(--ink-3)]">Setiap item perlu SN</p>
            </div>
            <Switch
              id="require_serial"
              checked={formData.require_serial}
              onCheckedChange={(checked) =>
                setFormData((prev) => ({ ...prev, require_serial: checked }))
              }
            />
          </div>

          <div className="flex items-center justify-between rounded-[6px] border border-[var(--line)] bg-[var(--subtle)] px-3.5 py-2.5">
            <div>
              <Label htmlFor="is_active" className="text-xs font-medium text-[var(--ink)] cursor-pointer">
                Status Aktif
              </Label>
              <p className="text-[11px] text-[var(--ink-3)]">Inventaris aktif</p>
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
      </section>

      {/* Informasi Tambahan */}
      <section className="bg-[var(--subtle)] p-5 space-y-4">
        <div>
          <h2 className="text-xs font-bold uppercase tracking-wider text-[var(--ink)]">
            Deskripsi, Spesifikasi &amp; Catatan
          </h2>
          <p className="mt-0.5 text-[11px] text-[var(--ink-3)]">
            Keterangan tambahan, spesifikasi teknis, dan catatan perawatan atau penggunaan.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-3.5">
          <div className="space-y-1.5">
            <Label htmlFor="description" className="text-[11px] font-medium text-[var(--ink-2)]">
              Deskripsi
            </Label>
            <Textarea
              id="description"
              placeholder="Deskripsi inventaris..."
              value={formData.description}
              onChange={(e) => setFormData((prev) => ({ ...prev, description: e.target.value }))}
              className="rounded-[5px] bg-[var(--canvas)] text-xs min-h-[72px] resize-none"
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="specifications" className="text-[11px] font-medium text-[var(--ink-2)]">
              Spesifikasi Teknis
            </Label>
            <Textarea
              id="specifications"
              placeholder="Spesifikasi teknis inventaris..."
              value={formData.specifications}
              onChange={(e) =>
                setFormData((prev) => ({ ...prev, specifications: e.target.value }))
              }
              className="rounded-[5px] bg-[var(--canvas)] text-xs min-h-[72px] resize-none"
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
              className="rounded-[5px] bg-[var(--canvas)] text-xs min-h-[72px] resize-none"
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
              {mode === "create" ? "Simpan Inventaris" : "Simpan Perubahan"}
            </>
          )}
        </Button>
      </div>
    </form>
  );
}
