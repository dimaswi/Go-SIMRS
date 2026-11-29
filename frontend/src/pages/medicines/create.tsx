import { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import type { ComboboxOption } from "@/components/ui/combobox";
import { medicinesApi, type MedicineCategory, type MedicineType, type MedicineForm as MedicineFormType } from "@/lib/api/medicines";
import { useToast } from "@/hooks/use-toast";
import { Pill } from "lucide-react";
import { setPageTitle } from "@/lib/page-title";
import { PageShell, PageHeader, PageContent } from "@/components/layout/page-shell";
import { MedicineForm, type MedicineFormValues } from "./components/medicine-form";

export default function MedicineCreate() {
  const navigate = useNavigate();
  const { toast } = useToast();
  const [loading, setLoading] = useState(false);
  const [categoryOptions, setCategoryOptions] = useState<ComboboxOption[]>([]);
  const [typeOptions, setTypeOptions] = useState<ComboboxOption[]>([]);
  const [formOptions, setFormOptions] = useState<ComboboxOption[]>([]);
  const [unitOptions, setUnitOptions] = useState<ComboboxOption[]>([]);

  const [formData, setFormData] = useState<MedicineFormValues>({
    name: "",
    generic_name: "",
    description: "",
    category: "" as MedicineCategory | "",
    type: "otc" as MedicineType,
    form: "" as MedicineFormType | "",
    strength: "",
    unit: "",
    unit_large: "",
    large_to_small_factor: 1,
    manufacturer: "",
    min_stock: 0,
    max_stock: 100,
    purchase_price: 0,
    selling_price: 0,
    dpho_kode_obat: "",
    dpho_nama_obat: "",
    indication: "",
    contraindication: "",
    side_effects: "",
    dosage: "",
    interaction: "",
    storage_info: "",
    is_active: true,
    require_recipe: false,
    notes: "",
  });

  useEffect(() => {
    setPageTitle("Tambah Obat");
    loadMasterData();
  }, []);

  const loadMasterData = async () => {
    try {
      const [categoriesRes, typesRes, formsRes, unitsRes] = await Promise.all([
        medicinesApi.getCategories(),
        medicinesApi.getTypes(),
        medicinesApi.getForms(),
        medicinesApi.getUnits(),
      ]);

      setCategoryOptions(
        (categoriesRes.data.data || []).map((item: { value: string; label: string }) => ({
          value: item.value,
          label: item.label,
        }))
      );
      setTypeOptions(
        (typesRes.data.data || []).map((item: { value: string; label: string }) => ({
          value: item.value,
          label: item.label,
        }))
      );
      setFormOptions(
        (formsRes.data.data || []).map((item: { value: string; label: string }) => ({
          value: item.value,
          label: item.label,
        }))
      );
      setUnitOptions(
        (unitsRes.data.data || []).map((item: { value: string; label: string }) => ({
          value: item.value,
          label: item.label,
        }))
      );
    } catch (error) {
      console.error("Failed to load master data:", error);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    if (!formData.category) {
      toast({
        variant: "destructive",
        title: "Error!",
        description: "Kategori harus dipilih.",
      });
      return;
    }

    if (!formData.form) {
      toast({
        variant: "destructive",
        title: "Error!",
        description: "Bentuk sediaan harus dipilih.",
      });
      return;
    }

    setLoading(true);
    try {
      await medicinesApi.create({
        name: formData.name,
        generic_name: formData.generic_name || undefined,
        description: formData.description || undefined,
        category: formData.category as MedicineCategory,
        type: formData.type,
        form: formData.form as MedicineFormType,
        strength: formData.strength || undefined,
        unit: formData.unit,
        unit_large: formData.unit_large || undefined,
        large_to_small_factor: formData.unit_large ? Math.max(1, Number(formData.large_to_small_factor) || 1) : 1,
        manufacturer: formData.manufacturer || undefined,
        min_stock: formData.min_stock,
        max_stock: formData.max_stock,
        purchase_price: formData.purchase_price,
        selling_price: formData.selling_price,
        dpho_kode_obat: formData.dpho_kode_obat || undefined,
        dpho_nama_obat: formData.dpho_nama_obat || undefined,
        indication: formData.indication || undefined,
        contraindication: formData.contraindication || undefined,
        side_effects: formData.side_effects || undefined,
        dosage: formData.dosage || undefined,
        interaction: formData.interaction || undefined,
        storage_info: formData.storage_info || undefined,
        is_active: formData.is_active,
        require_recipe: formData.require_recipe,
        notes: formData.notes || undefined,
      });

      toast({
        variant: "success",
        title: "Berhasil!",
        description: "Obat berhasil ditambahkan.",
      });
      navigate("/medicines");
    } catch (error: any) {
      toast({
        variant: "destructive",
        title: "Error!",
        description: error.response?.data?.error || "Gagal menambahkan obat.",
      });
    } finally {
      setLoading(false);
    }
  };

  return (
    <PageShell>
      <PageHeader
        title="Tambah Obat"
        description="Registrasi data master obat, harga beli/jual, stok batas, dan referensi klinis"
        icon={Pill}
        onBack={() => navigate("/medicines")}
      />

      <PageContent noPadding className="flex-none min-w-0">
        <MedicineForm
          mode="create"
          formData={formData}
          setFormData={setFormData}
          categoryOptions={categoryOptions}
          typeOptions={typeOptions}
          formOptions={formOptions}
          unitOptions={unitOptions}
          loading={loading}
          onSubmit={handleSubmit}
          onCancel={() => navigate("/medicines")}
        />
      </PageContent>
    </PageShell>
  );
}
