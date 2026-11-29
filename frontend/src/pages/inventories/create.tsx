import { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import type { ComboboxOption } from "@/components/ui/combobox";
import { inventoriesApi, type InventoryCategory, type InventoryItemGroup, type InventoryItemScope } from "@/lib/api/inventories";
import { useToast } from "@/hooks/use-toast";
import { Package } from "lucide-react";
import { setPageTitle } from "@/lib/page-title";
import { PageShell, PageHeader, PageContent } from "@/components/layout/page-shell";
import { InventoryForm, type InventoryFormValues } from "./components/inventory-form";

export default function InventoryCreate() {
  const navigate = useNavigate();
  const { toast } = useToast();
  const [loading, setLoading] = useState(false);
  const [categoryOptions, setCategoryOptions] = useState<ComboboxOption[]>([]);
  const [unitOptions, setUnitOptions] = useState<ComboboxOption[]>([]);

  const [formData, setFormData] = useState<InventoryFormValues>({
    name: "",
    description: "",
    category: "" as InventoryCategory | "",
    item_group: "other" as InventoryItemGroup,
    item_scope: "both" as InventoryItemScope,
    unit: "",
    brand: "",
    model: "",
    min_stock: 0,
    max_stock: 100,
    current_stock: 0,
    price: 0,
    is_consumable: false,
    is_reusable: true,
    require_serial: false,
    is_active: true,
    specifications: "",
    notes: "",
  });

  useEffect(() => {
    setPageTitle("Tambah Inventaris");
    loadMasterData();
  }, []);

  const loadMasterData = async () => {
    try {
      const [categoriesRes, unitsRes] = await Promise.all([
        inventoriesApi.getCategories(),
        inventoriesApi.getUnits(),
      ]);

      setCategoryOptions(
        (categoriesRes.data.data || []).map((item: { code: string; name: string }) => ({
          value: item.code,
          label: item.name,
        }))
      );

      setUnitOptions(
        (unitsRes.data.data || []).map((item: { code: string; name: string }) => ({
          value: item.code,
          label: item.name,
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

    setLoading(true);

    try {
      await inventoriesApi.create({
        name: formData.name,
        description: formData.description || undefined,
        category: formData.category as InventoryCategory,
        item_group: formData.item_group,
        item_scope: formData.item_scope,
        unit: formData.unit,
        brand: formData.brand || undefined,
        model: formData.model || undefined,
        min_stock: formData.min_stock,
        max_stock: formData.max_stock,
        current_stock: formData.current_stock,
        price: formData.price,
        is_consumable: formData.is_consumable,
        is_reusable: formData.is_reusable,
        require_serial: formData.require_serial,
        is_active: formData.is_active,
        specifications: formData.specifications || undefined,
        notes: formData.notes || undefined,
      });

      toast({
        variant: "success",
        title: "Berhasil!",
        description: "Inventaris berhasil ditambahkan.",
      });
      navigate("/inventories");
    } catch (error: any) {
      toast({
        variant: "destructive",
        title: "Error!",
        description: error.response?.data?.error || "Gagal menambahkan inventaris.",
      });
    } finally {
      setLoading(false);
    }
  };

  return (
    <PageShell>
      <PageHeader
        title="Tambah Inventaris"
        description="Registrasi master inventaris, batas stok, harga, dan properti operasional"
        icon={Package}
        onBack={() => navigate("/inventories")}
      />

      <PageContent noPadding className="flex-none min-w-0">
        <InventoryForm
          mode="create"
          formData={formData}
          setFormData={setFormData}
          categoryOptions={categoryOptions}
          unitOptions={unitOptions}
          loading={loading}
          onSubmit={handleSubmit}
          onCancel={() => navigate("/inventories")}
        />
      </PageContent>
    </PageShell>
  );
}
