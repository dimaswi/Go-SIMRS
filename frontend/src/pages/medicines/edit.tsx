import { useState, useEffect } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { Button } from "@/components/ui/button";
import type { ComboboxOption } from "@/components/ui/combobox";
import { medicinesApi, type Medicine, type MedicineCategory, type MedicineType, type MedicineForm as MedicineFormType } from "@/lib/api/medicines";
import { useToast } from "@/hooks/use-toast";
import { Loader2, Pill, Save } from "lucide-react";
import { setPageTitle } from "@/lib/page-title";
import { PageShell, PageHeader, PageContent } from "@/components/layout/page-shell";
import { MedicineForm, type MedicineFormValues } from "./components/medicine-form";

export default function MedicineEdit() {
  const navigate = useNavigate();
  const { id } = useParams<{ id: string }>();
  const { toast } = useToast();
  const [loading, setLoading] = useState(false);
  const [loadingData, setLoadingData] = useState(true);
  const [categoryOptions, setCategoryOptions] = useState<ComboboxOption[]>([]);
  const [typeOptions, setTypeOptions] = useState<ComboboxOption[]>([]);
  const [formOptions, setFormOptions] = useState<ComboboxOption[]>([]);
  const [unitOptions, setUnitOptions] = useState<ComboboxOption[]>([]);

  const [formData, setFormData] = useState<MedicineFormValues>({
    code: "",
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
    setPageTitle("Edit Obat");
    loadMasterData();
    loadMedicine();
  }, [id]);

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

  const loadMedicine = async () => {
    if (!id) return;
    try {
      const response = await medicinesApi.getById(parseInt(id));
      const medicine: Medicine = response.data.data;
      setFormData({
        code: medicine.code,
        name: medicine.name,
        generic_name: medicine.generic_name || "",
        description: medicine.description || "",
        category: medicine.category,
        type: medicine.type,
        form: medicine.form,
        strength: medicine.strength || "",
        unit: medicine.unit,
        unit_large: medicine.unit_large || "",
        large_to_small_factor: medicine.large_to_small_factor || 1,
        manufacturer: medicine.manufacturer || "",
        min_stock: medicine.min_stock,
        max_stock: medicine.max_stock,
        purchase_price: medicine.purchase_price,
        selling_price: medicine.selling_price,
        dpho_kode_obat: medicine.dpho_kode_obat || "",
        dpho_nama_obat: medicine.dpho_nama_obat || "",
        indication: medicine.indication || "",
        contraindication: medicine.contraindication || "",
        side_effects: medicine.side_effects || "",
        dosage: medicine.dosage || "",
        interaction: medicine.interaction || "",
        storage_info: medicine.storage_info || "",
        is_active: medicine.is_active,
        require_recipe: medicine.require_recipe,
        notes: medicine.notes || "",
      });
    } catch {
      toast({
        variant: "destructive",
        title: "Error!",
        description: "Gagal memuat data obat.",
      });
      navigate("/medicines");
    } finally {
      setLoadingData(false);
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

    if (!id) return;

    setLoading(true);
    try {
      await medicinesApi.update(parseInt(id), {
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
        description: "Obat berhasil diperbarui.",
      });
      navigate("/medicines");
    } catch (error: any) {
      toast({
        variant: "destructive",
        title: "Error!",
        description: error.response?.data?.error || "Gagal memperbarui obat.",
      });
    } finally {
      setLoading(false);
    }
  };

  if (loadingData) {
    return (
      <div className="flex items-center justify-center h-full">
        <Loader2 className="h-8 w-8 animate-spin text-primary" />
      </div>
    );
  }

  return (
    <PageShell>
      <PageHeader
        title="Edit Obat"
        description={formData.code ? `${formData.code} · ${formData.name}` : "Perbarui identitas, harga, stok, dan informasi klinis obat"}
        icon={Pill}
        onBack={() => navigate("/medicines")}
        actions={
          <Button
            type="submit"
            form="medicine-edit-form"
            size="sm"
            disabled={loading}
            className="rounded-none h-8 px-3 text-xs font-semibold gap-1.5 bg-neutral-900 text-white dark:bg-white dark:text-neutral-900 hover:bg-neutral-800 dark:hover:bg-neutral-200"
          >
            {loading ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Save className="h-3.5 w-3.5" />}
            Simpan Perubahan
          </Button>
        }
      />

      <PageContent noPadding className="flex-none min-w-0">
        <MedicineForm
          mode="edit"
          formId="medicine-edit-form"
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
