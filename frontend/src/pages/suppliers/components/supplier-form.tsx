import type { ChangeEvent, FormEvent } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Switch } from "@/components/ui/switch";
import type { SupplierFormData } from "@/lib/api/suppliers";
import { Loader2, Save } from "lucide-react";

interface SupplierFormProps {
  mode: "create" | "edit";
  formId?: string;
  formData: SupplierFormData;
  loading: boolean;
  onChange: (
    field: keyof SupplierFormData
  ) => (e: ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => void;
  onActiveChange: (checked: boolean) => void;
  onSubmit: (e: FormEvent) => void;
  onCancel: () => void;
}

export function SupplierForm({
  mode,
  formId,
  formData,
  loading,
  onChange,
  onActiveChange,
  onSubmit,
  onCancel,
}: SupplierFormProps) {
  return (
    <form id={formId} onSubmit={onSubmit} className="divide-y divide-neutral-200 dark:divide-neutral-800">
      {/* Informasi Dasar & Alamat */}
      <section className="p-4 sm:p-5 space-y-4">
        <div className="border-l-2 border-neutral-900 dark:border-neutral-100 pl-2.5 text-xs font-bold uppercase tracking-wider text-neutral-900 dark:text-neutral-100">
          Informasi Dasar & Alamat
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="space-y-1.5 md:col-span-2">
            <Label htmlFor="name" className="text-xs font-medium">
              Nama Supplier <span className="text-destructive">*</span>
            </Label>
            <Input
              id="name"
              placeholder="PT. Farmasi Sejahtera"
              value={formData.name || ""}
              onChange={onChange("name")}
              className="h-9 rounded-none text-xs"
              required
            />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="npwp" className="text-xs font-medium">
              NPWP
            </Label>
            <Input
              id="npwp"
              placeholder="00.000.000.0-000.000"
              value={formData.npwp || ""}
              onChange={onChange("npwp")}
              className="h-9 rounded-none text-xs font-mono"
            />
          </div>

          <div className="space-y-1.5">
            <Label className="text-xs font-medium">Status Supplier</Label>
            <div className="h-9 flex items-center justify-between px-3 border border-neutral-200 dark:border-neutral-800 bg-neutral-50/60 dark:bg-neutral-900/40">
              <span className="text-xs font-medium">
                {formData.is_active ? "Aktif" : "Nonaktif"}
              </span>
              <Switch
                id="is_active"
                checked={formData.is_active ?? true}
                onCheckedChange={onActiveChange}
              />
            </div>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="space-y-1.5">
            <Label htmlFor="phone" className="text-xs font-medium">
              Nomor Telepon
            </Label>
            <Input
              id="phone"
              placeholder="021-12345678"
              value={formData.phone || ""}
              onChange={onChange("phone")}
              className="h-9 rounded-none text-xs font-mono"
            />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="email" className="text-xs font-medium">
              Email
            </Label>
            <Input
              id="email"
              type="email"
              placeholder="supplier@example.com"
              value={formData.email || ""}
              onChange={onChange("email")}
              className="h-9 rounded-none text-xs"
            />
          </div>
        </div>

        <div className="space-y-1.5">
          <Label htmlFor="address" className="text-xs font-medium">
            Alamat Lengkap
          </Label>
          <Textarea
            id="address"
            placeholder="Jl. Raya Industri No. 123, Kota"
            value={formData.address || ""}
            onChange={onChange("address")}
            rows={2}
            className="rounded-none text-xs resize-none min-h-[64px]"
          />
        </div>
      </section>

      {/* Contact Person & Informasi Bank */}
      <section className="p-4 sm:p-5 space-y-4">
        <div className="border-l-2 border-neutral-900 dark:border-neutral-100 pl-2.5 text-xs font-bold uppercase tracking-wider text-neutral-900 dark:text-neutral-100">
          Contact Person & Informasi Bank
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="space-y-1.5">
            <Label htmlFor="contact_person" className="text-xs font-medium">
              Nama Kontak (PIC)
            </Label>
            <Input
              id="contact_person"
              placeholder="Budi Santoso"
              value={formData.contact_person || ""}
              onChange={onChange("contact_person")}
              className="h-9 rounded-none text-xs"
            />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="contact_phone" className="text-xs font-medium">
              No. HP Kontak
            </Label>
            <Input
              id="contact_phone"
              placeholder="08123456789"
              value={formData.contact_phone || ""}
              onChange={onChange("contact_phone")}
              className="h-9 rounded-none text-xs font-mono"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div className="space-y-1.5">
            <Label htmlFor="bank_name" className="text-xs font-medium">
              Nama Bank
            </Label>
            <Input
              id="bank_name"
              placeholder="Bank Mandiri / BCA / BRI"
              value={formData.bank_name || ""}
              onChange={onChange("bank_name")}
              className="h-9 rounded-none text-xs"
            />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="bank_account" className="text-xs font-medium">
              Nomor Rekening
            </Label>
            <Input
              id="bank_account"
              placeholder="1234567890"
              value={formData.bank_account || ""}
              onChange={onChange("bank_account")}
              className="h-9 rounded-none text-xs font-mono"
            />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="bank_account_name" className="text-xs font-medium">
              Atas Nama Rekening
            </Label>
            <Input
              id="bank_account_name"
              placeholder="PT. Farmasi Sejahtera"
              value={formData.bank_account_name || ""}
              onChange={onChange("bank_account_name")}
              className="h-9 rounded-none text-xs"
            />
          </div>
        </div>
      </section>

      {/* Catatan Tambahan */}
      <section className="p-4 sm:p-5 space-y-4">
        <div className="border-l-2 border-neutral-900 dark:border-neutral-100 pl-2.5 text-xs font-bold uppercase tracking-wider text-neutral-900 dark:text-neutral-100">
          Catatan Tambahan
        </div>

        <div className="space-y-1.5">
          <Label htmlFor="notes" className="text-xs font-medium">
            Catatan Supplier
          </Label>
          <Textarea
            id="notes"
            placeholder="Catatan tambahan tentang supplier..."
            value={formData.notes || ""}
            onChange={onChange("notes")}
            rows={2}
            className="rounded-none text-xs resize-none min-h-[64px]"
          />
        </div>
      </section>

      {/* Footer Action Bar */}
      <div className="px-4 sm:px-5 py-3 bg-neutral-50/60 dark:bg-neutral-900/40 flex items-center justify-end gap-2">
        <Button
          type="button"
          variant="outline"
          onClick={onCancel}
          disabled={loading}
          className="rounded-none h-8 px-4 text-xs"
        >
          Batal
        </Button>
        <Button
          type="submit"
          disabled={loading}
          className="bg-neutral-900 text-white dark:bg-white dark:text-neutral-900 hover:bg-neutral-800 dark:hover:bg-neutral-200 rounded-none h-8 px-4 text-xs font-semibold gap-1.5"
        >
          {loading ? (
            <>
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
              Menyimpan...
            </>
          ) : (
            <>
              <Save className="h-3.5 w-3.5" />
              {mode === "create" ? "Simpan Supplier" : "Simpan Perubahan"}
            </>
          )}
        </Button>
      </div>
    </form>
  );
}
