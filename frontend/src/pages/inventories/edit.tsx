import { useState, useEffect } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { Button } from "@/components/ui/button";
import type { ComboboxOption } from "@/components/ui/combobox";
import { inventoriesApi, type Inventory, type InventoryCategory } from "@/lib/api/inventories";
import { useToast } from "@/hooks/use-toast";
import { Loader2, Package, Save } from "lucide-react";
import { setPageTitle } from "@/lib/page-title";
import { PageShell, PageHeader, PageContent } from "@/components/layout/page-shell";
import { InventoryForm, type InventoryFormValues } from "./components/inventory-form";

export default function InventoryEdit() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { toast } = useToast();
  const [loading, setLoading] = useState(false);
  const [loadingData, setLoadingData] = useState(true);
  const [categoryOptions, setCategoryOptions] = useState<ComboboxOption[]>([]);
  const [unitOptions, setUnitOptions] = useState<ComboboxOption[]>([]);

  const [formData, setFormData] = useState<InventoryFormValues>({
    code: "",
    name: "",
    description: "",
    category: "",
    item_group: "other",
    item_scope: "both",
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
    setPageTitle("Edit Inventaris");
    loadMasterData();
    loadData();
  }, [id]);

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

  const loadData = async () => {
    try {
      const response = await inventoriesApi.getById(Number(id));
      const inventory: Inventory = response.data.data;

      setFormData({
        code: inventory.code,
        name: inventory.name,
        description: inventory.description || "",
        category: inventory.category,
        item_group: inventory.item_group || "other",
        item_scope: inventory.item_scope || "both",
        unit: inventory.unit,
        brand: inventory.brand || "",
        model: inventory.model || "",
        min_stock: inventory.min_stock,
        max_stock: inventory.max_stock,
        current_stock: inventory.current_stock,
        price: inventory.price,
        is_consumable: inventory.is_consumable,
        is_reusable: inventory.is_reusable,
        require_serial: inventory.require_serial,
        is_active: inventory.is_active,
        specifications: inventory.specifications || "",
        notes: inventory.notes || "",
      });
    } catch {
      toast({
        variant: "destructive",
        title: "Error!",
        description: "Gagal memuat data inventaris.",
      });
      navigate("/inventories");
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

    setLoading(true);

    try {
      await inventoriesApi.update(Number(id), {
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
        description: "Inventaris berhasil diperbarui.",
      });
      navigate("/inventories");
    } catch (error: any) {
      toast({
        variant: "destructive",
        title: "Error!",
        description: error.response?.data?.error || "Gagal memperbarui inventaris.",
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
        title="Edit Inventaris"
        description={formData.code ? `${formData.code} · ${formData.name}` : "Perbarui identitas, batas stok, dan properti inventaris"}
        icon={Package}
        onBack={() => navigate("/inventories")}
        actions={
          <Button
            type="submit"
            form="inventory-edit-form"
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
        <InventoryForm
          mode="edit"
          formId="inventory-edit-form"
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
