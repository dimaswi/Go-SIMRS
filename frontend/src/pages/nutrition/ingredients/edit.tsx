import { useState, useEffect } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Switch } from "@/components/ui/switch";
import { Combobox, type ComboboxOption } from "@/components/ui/combobox";
import { nutritionIngredientApi, nutritionIngredientUnitLabels } from "@/lib/api/nutrition";
import { useToast } from "@/hooks/use-toast";
import { Loader2, Save, Utensils } from "lucide-react";
import { setPageTitle } from "@/lib/page-title";
import { PageShell, PageHeader, PageContent } from "@/components/layout/page-shell";

export default function NutritionIngredientEdit() {
  const navigate = useNavigate();
  const { id } = useParams();
  const { toast } = useToast();
  const [loading, setLoading] = useState(false);
  const [loadingData, setLoadingData] = useState(true);

  const unitOptions: ComboboxOption[] = Object.entries(nutritionIngredientUnitLabels).map(([value, label]) => ({
    value,
    label,
  }));

  const [formData, setFormData] = useState({
    code: "",
    name: "",
    category: "",
    default_unit: "gram",
    default_weight: 0,
    is_active: true,
    notes: "",
  });

  useEffect(() => {
    setPageTitle("Edit Bahan Gizi");
    loadData();
  }, [id]);

  const loadData = async () => {
    try {
      const res = await nutritionIngredientApi.getById(Number(id));
      const item = res.data.data;
      setFormData({
        code: item.code || "",
        name: item.name || "",
        category: item.category || "",
        default_unit: item.default_unit || "gram",
        default_weight: item.default_weight || 0,
        is_active: item.is_active ?? true,
        notes: item.notes || "",
      });
    } catch {
      toast({ variant: "destructive", title: "Error!", description: "Gagal memuat data bahan." });
      navigate("/nutrition/ingredients");
    } finally {
      setLoadingData(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!formData.name) {
      toast({ variant: "destructive", title: "Error!", description: "Nama bahan wajib diisi." });
      return;
    }
    setLoading(true);
    try {
      await nutritionIngredientApi.update(Number(id), formData);
      toast({ variant: "success", title: "Berhasil!", description: "Bahan gizi berhasil diperbarui." });
      navigate("/nutrition/ingredients");
    } catch (error: any) {
      toast({
        variant: "destructive",
        title: "Error!",
        description: error.response?.data?.error || "Gagal memperbarui bahan gizi.",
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
        title="Edit Bahan Gizi"
        description={formData.code ? `${formData.code} · ${formData.name}` : "Perbarui master bahan baku komposisi menu"}
        icon={Utensils}
        onBack={() => navigate("/nutrition/ingredients")}
        actions={
          <Button
            type="submit"
            form="nutrition-ingredient-edit-form"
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
        <form id="nutrition-ingredient-edit-form" onSubmit={handleSubmit} className="divide-y divide-neutral-200 dark:divide-neutral-800">
          <section className="p-4 sm:p-5 space-y-4">
            <div className="border-l-2 border-neutral-900 dark:border-neutral-100 pl-2.5 text-xs font-bold uppercase tracking-wider text-neutral-900 dark:text-neutral-100">
              Informasi Bahan Baku
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              <div className="space-y-1.5">
                <Label htmlFor="code" className="text-xs font-medium">Kode Bahan</Label>
                <Input
                  id="code"
                  value={formData.code}
                  disabled
                  className="h-9 rounded-none text-xs bg-muted font-mono"
                />
              </div>

              <div className="space-y-1.5 lg:col-span-2">
                <Label htmlFor="name" className="text-xs font-medium">
                  Nama Bahan <span className="text-destructive">*</span>
                </Label>
                <Input
                  id="name"
                  value={formData.name}
                  onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                  className="h-9 rounded-none text-xs"
                  required
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="category" className="text-xs font-medium">Kategori Bahan</Label>
                <Input
                  id="category"
                  value={formData.category}
                  onChange={(e) => setFormData({ ...formData, category: e.target.value })}
                  className="h-9 rounded-none text-xs"
                />
              </div>

              <div className="space-y-1.5">
                <Label className="text-xs font-medium">Satuan Default</Label>
                <Combobox
                  options={unitOptions}
                  value={formData.default_unit}
                  onValueChange={(value) => setFormData({ ...formData, default_unit: value })}
                  placeholder="Pilih satuan..."
                  className="h-9 rounded-none text-xs"
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="default_weight" className="text-xs font-medium">Berat / Isi Default</Label>
                <Input
                  id="default_weight"
                  type="number"
                  min="0"
                  step="0.01"
                  value={formData.default_weight || ""}
                  onChange={(e) => setFormData({ ...formData, default_weight: parseFloat(e.target.value) || 0 })}
                  className="h-9 rounded-none text-xs font-mono"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <div className="space-y-1.5">
                <Label className="text-xs font-medium">Status Operasional</Label>
                <div className="h-9 flex items-center justify-between px-3 border border-neutral-200 dark:border-neutral-800 bg-neutral-50/60 dark:bg-neutral-900/40">
                  <span className="text-xs font-medium">{formData.is_active ? "Bahan Aktif" : "Nonaktif"}</span>
                  <Switch
                    checked={formData.is_active}
                    onCheckedChange={(checked) => setFormData({ ...formData, is_active: checked })}
                  />
                </div>
              </div>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="notes" className="text-xs font-medium">Catatan Tambahan</Label>
              <Textarea
                id="notes"
                value={formData.notes}
                onChange={(e) => setFormData({ ...formData, notes: e.target.value })}
                rows={2}
                className="rounded-none text-xs resize-none min-h-[64px]"
              />
            </div>
          </section>

          <div className="px-4 sm:px-5 py-3 bg-neutral-50/60 dark:bg-neutral-900/40 flex items-center justify-end gap-2">
            <Button
              type="button"
              variant="outline"
              onClick={() => navigate("/nutrition/ingredients")}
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
              {loading ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Save className="h-3.5 w-3.5" />}
              Simpan Perubahan
            </Button>
          </div>
        </form>
      </PageContent>
    </PageShell>
  );
}
