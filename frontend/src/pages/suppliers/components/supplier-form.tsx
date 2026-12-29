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
    <form id={formId} onSubmit={onSubmit} className="divide-y divide-[var(--line)]">
      {/* Informasi Dasar & Alamat */}
      <section className="bg-[var(--canvas)] p-5 space-y-4">
        <div>
          <h2 className="text-xs font-bold uppercase tracking-wider text-[var(--ink)]">
            Informasi Dasar &amp; Alamat
          </h2>
          <p className="mt-0.5 text-[11px] text-[var(--ink-3)]">
            Identitas pemasok, NPWP, status aktif, kontak utama, dan alamat perusahaan.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-3.5">
          <div className="space-y-1.5 md:col-span-2">
            <Label htmlFor="name" className="text-[11px] font-medium text-[var(--ink-2)]">
              Nama Supplier <span className="text-destructive">*</span>
            </Label>
            <Input
              id="name"
              placeholder="PT. Farmasi Sejahtera"
              value={formData.name || ""}
              onChange={onChange("name")}
              className="h-8 rounded-[5px] text-xs"
              required
            />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="npwp" className="text-[11px] font-medium text-[var(--ink-2)]">
              NPWP
            </Label>
            <Input
              id="npwp"
              placeholder="00.000.000.0-000.000"
              value={formData.npwp || ""}
              onChange={onChange("npwp")}
              className="h-8 rounded-[5px] text-xs font-mono"
            />
          </div>

          <div className="space-y-1.5">
            <Label className="text-[11px] font-medium text-[var(--ink-2)]">Status Supplier</Label>
            <div className="flex h-8 items-center justify-between rounded-[5px] border border-[var(--line)] bg-[var(--subtle)] px-3">
              <span className="text-xs font-medium text-[var(--ink)]">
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

        <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
          <div className="space-y-1.5">
            <Label htmlFor="phone" className="text-[11px] font-medium text-[var(--ink-2)]">
              Nomor Telepon
            </Label>
            <Input
              id="phone"
              placeholder="021-12345678"
              value={formData.phone || ""}
              onChange={onChange("phone")}
              className="h-8 rounded-[5px] text-xs font-mono"
            />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="email" className="text-[11px] font-medium text-[var(--ink-2)]">
              Email
            </Label>
            <Input
              id="email"
              type="email"
              placeholder="supplier@example.com"
              value={formData.email || ""}
              onChange={onChange("email")}
              className="h-8 rounded-[5px] text-xs"
            />
          </div>
        </div>

        <div className="space-y-1.5">
          <Label htmlFor="address" className="text-[11px] font-medium text-[var(--ink-2)]">
            Alamat Lengkap
          </Label>
          <Textarea
            id="address"
            placeholder="Jl. Raya Industri No. 123, Kota"
            value={formData.address || ""}
            onChange={onChange("address")}
            rows={2}
            className="rounded-[5px] text-xs resize-none min-h-[64px]"
          />
        </div>
      </section>

      {/* Contact Person & Informasi Bank */}
      <section className="bg-[var(--subtle)] p-5 space-y-4">
        <div>
          <h2 className="text-xs font-bold uppercase tracking-wider text-[var(--ink)]">
            Contact Person &amp; Informasi Bank
          </h2>
          <p className="mt-0.5 text-[11px] text-[var(--ink-3)]">
            Penanggung jawab pengadaan serta rekening bank untuk pembayaran tagihan.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
          <div className="space-y-1.5">
            <Label htmlFor="contact_person" className="text-[11px] font-medium text-[var(--ink-2)]">
              Nama Kontak (PIC)
            </Label>
            <Input
              id="contact_person"
              placeholder="Budi Santoso"
              value={formData.contact_person || ""}
              onChange={onChange("contact_person")}
              className="h-8 rounded-[5px] bg-[var(--canvas)] text-xs"
            />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="contact_phone" className="text-[11px] font-medium text-[var(--ink-2)]">
              No. HP Kontak
            </Label>
            <Input
              id="contact_phone"
              placeholder="08123456789"
              value={formData.contact_phone || ""}
              onChange={onChange("contact_phone")}
              className="h-8 rounded-[5px] bg-[var(--canvas)] text-xs font-mono"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-3.5">
          <div className="space-y-1.5">
            <Label htmlFor="bank_name" className="text-[11px] font-medium text-[var(--ink-2)]">
              Nama Bank
            </Label>
            <Input
              id="bank_name"
              placeholder="Bank Mandiri / BCA / BRI"
              value={formData.bank_name || ""}
              onChange={onChange("bank_name")}
              className="h-8 rounded-[5px] bg-[var(--canvas)] text-xs"
            />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="bank_account" className="text-[11px] font-medium text-[var(--ink-2)]">
              Nomor Rekening
            </Label>
            <Input
              id="bank_account"
              placeholder="1234567890"
              value={formData.bank_account || ""}
              onChange={onChange("bank_account")}
              className="h-8 rounded-[5px] bg-[var(--canvas)] text-xs font-mono"
            />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="bank_account_name" className="text-[11px] font-medium text-[var(--ink-2)]">
              Atas Nama Rekening
            </Label>
            <Input
              id="bank_account_name"
              placeholder="PT. Farmasi Sejahtera"
              value={formData.bank_account_name || ""}
              onChange={onChange("bank_account_name")}
              className="h-8 rounded-[5px] bg-[var(--canvas)] text-xs"
            />
          </div>
        </div>
      </section>

      {/* Catatan Tambahan */}
      <section className="bg-[var(--canvas)] p-5 space-y-4">
        <div>
          <h2 className="text-xs font-bold uppercase tracking-wider text-[var(--ink)]">
            Catatan Tambahan
          </h2>
          <p className="mt-0.5 text-[11px] text-[var(--ink-3)]">
            Ketentuan pengiriman, tempo pembayaran, atau catatan khusus lainnya.
          </p>
        </div>

        <div className="space-y-1.5">
          <Label htmlFor="notes" className="text-[11px] font-medium text-[var(--ink-2)]">
            Catatan Supplier
          </Label>
          <Textarea
            id="notes"
            placeholder="Catatan tambahan tentang supplier..."
            value={formData.notes || ""}
            onChange={onChange("notes")}
            rows={2}
            className="rounded-[5px] text-xs resize-none min-h-[64px]"
          />
        </div>
      </section>

      {/* Footer Action Bar */}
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
              {mode === "create" ? "Simpan Supplier" : "Simpan Perubahan"}
            </>
          )}
        </Button>
      </div>
    </form>
  );
}
