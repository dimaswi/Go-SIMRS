import { useState, useEffect, type ChangeEvent, type FormEvent } from "react";
import { useNavigate } from "react-router-dom";
import { suppliersApi, type SupplierFormData } from "@/lib/api/suppliers";
import { useToast } from "@/hooks/use-toast";
import { Building2 } from "lucide-react";
import { setPageTitle } from "@/lib/page-title";
import { PageShell, PageHeader, PageContent } from "@/components/layout/page-shell";
import { SupplierForm } from "./components/supplier-form";

export default function SupplierCreate() {
  const navigate = useNavigate();
  const { toast } = useToast();
  const [loading, setLoading] = useState(false);

  const [formData, setFormData] = useState<SupplierFormData>({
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

  useEffect(() => {
    setPageTitle("Tambah Supplier");
  }, []);

  const handleChange =
    (field: keyof SupplierFormData) =>
    (e: ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => {
      setFormData((prev) => ({ ...prev, [field]: e.target.value }));
    };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();

    if (!formData.name.trim()) {
      toast({
        variant: "destructive",
        title: "Error!",
        description: "Nama supplier wajib diisi.",
      });
      return;
    }

    setLoading(true);
    try {
      await suppliersApi.create(formData);
      toast({
        variant: "success",
        title: "Berhasil!",
        description: "Supplier berhasil ditambahkan.",
      });
      navigate("/suppliers");
    } catch (error: any) {
      toast({
        variant: "destructive",
        title: "Error!",
        description: error.response?.data?.error || "Gagal menambahkan supplier.",
      });
    } finally {
      setLoading(false);
    }
  };

  return (
    <PageShell>
      <PageHeader
        title="Tambah Supplier"
        description="Registrasi pemasok farmasi, BHP, atau inventaris rumah sakit"
        icon={Building2}
        onBack={() => navigate("/suppliers")}
      />

      <PageContent noPadding className="flex-none min-w-0">
        <SupplierForm
          mode="create"
          formData={formData}
          loading={loading}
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
