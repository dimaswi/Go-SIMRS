import { useState, useEffect, useCallback, type ChangeEvent, type FormEvent } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { suppliersApi, type SupplierFormData } from "@/lib/api/suppliers";
import { useToast } from "@/hooks/use-toast";
import { setPageTitle } from "@/lib/page-title";
import { Loader2, Save, Building2 } from "lucide-react";
import { PageShell, PageHeader, PageContent } from "@/components/layout/page-shell";
import { SupplierForm } from "./components/supplier-form";

export default function SupplierEdit() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { toast } = useToast();

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [formData, setFormData] = useState<SupplierFormData>({
    code: "",
    name: "",
    address: "",
    phone: "",
    email: "",
    npwp: "",
    contact_person: "",
    contact_phone: "",
    bank_name: "",
    bank_account: "",
    bank_account_name: "",
    notes: "",
    is_active: true,
  });

  const loadData = useCallback(async () => {
    try {
      const response = await suppliersApi.getById(Number(id));
      const supplier = response.data.data;
      setFormData({
        code: supplier.code,
        name: supplier.name,
        address: supplier.address || "",
        phone: supplier.phone || "",
        email: supplier.email || "",
        npwp: supplier.npwp || "",
        contact_person: supplier.contact_person || "",
        contact_phone: supplier.contact_phone || "",
        bank_name: supplier.bank_name || "",
        bank_account: supplier.bank_account || "",
        bank_account_name: supplier.bank_account_name || "",
        notes: supplier.notes || "",
        is_active: supplier.is_active,
      });
    } catch {
      toast({
        variant: "destructive",
        title: "Error!",
        description: "Gagal memuat data supplier.",
      });
      navigate("/suppliers");
    } finally {
      setLoading(false);
    }
  }, [id, toast, navigate]);

  useEffect(() => {
    setPageTitle("Edit Supplier");
    loadData();
  }, [loadData]);

  const handleChange =
    (field: keyof SupplierFormData) =>
    (e: ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => {
      setFormData((prev) => ({ ...prev, [field]: e.target.value }));
    };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();

    if (!formData.name) {
      toast({
        variant: "destructive",
        title: "Error!",
        description: "Nama supplier wajib diisi.",
      });
      return;
    }

    setSaving(true);
    try {
      await suppliersApi.update(Number(id), formData);
      toast({
        variant: "success",
        title: "Berhasil!",
        description: "Supplier berhasil diperbarui.",
      });
      navigate("/suppliers");
    } catch (error: any) {
      toast({
        variant: "destructive",
        title: "Error!",
        description: error.response?.data?.error || "Gagal memperbarui supplier.",
      });
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center h-full">
        <Loader2 className="h-8 w-8 animate-spin text-primary" />
      </div>
    );
  }

  return (
    <PageShell>
      <PageHeader
        title="Edit Supplier"
        description={formData.code ? `${formData.code} · ${formData.name}` : "Perbarui identitas supplier, PIC, dan rekening"}
        icon={Building2}
        onBack={() => navigate("/suppliers")}
        actions={
          <Button
            type="submit"
            form="supplier-edit-form"
            size="sm"
            disabled={saving}
            className="rounded-none h-8 px-3 text-xs font-semibold gap-1.5 bg-neutral-900 text-white dark:bg-white dark:text-neutral-900 hover:bg-neutral-800 dark:hover:bg-neutral-200"
          >
            {saving ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Save className="h-3.5 w-3.5" />}
            Simpan Perubahan
          </Button>
        }
      />

      <PageContent noPadding className="flex-none min-w-0">
        <SupplierForm
          mode="edit"
          formId="supplier-edit-form"
          formData={formData}
          loading={saving}
          onChange={handleChange}
          onActiveChange={(checked) =>
            setFormData((prev) => ({ ...prev, is_active: checked }))
          }
          onSubmit={handleSubmit}
          onCancel={() => navigate("/suppliers")}
        />
      </PageContent>
    </PageShell>
  );
}
