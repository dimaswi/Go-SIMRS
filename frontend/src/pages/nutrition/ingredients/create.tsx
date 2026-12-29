import { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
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

export default function NutritionIngredientCreate() {
  const navigate = useNavigate();
  const { toast } = useToast();
  const [loading, setLoading] = useState(false);

  const unitOptions: ComboboxOption[] = Object.entries(nutritionIngredientUnitLabels).map(([value, label]) => ({
    value,
    label,
  }));

  const [formData, setFormData] = useState({
    name: "",
    category: "",
    default_unit: "gram",
    default_weight: 0,
    is_active: true,
    notes: "",
  });

  useEffect(() => {
    setPageTitle("Tambah Bahan Gizi");
  }, []);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!formData.name) {
      toast({ variant: "destructive", title: "Error!", description: "Nama bahan wajib diisi." });
      return;
    }
    setLoading(true);
    try {
      await nutritionIngredientApi.create(formData);
      toast({ variant: "success", title: "Berhasil!", description: "Bahan gizi berhasil ditambahkan." });
      navigate("/nutrition/ingredients");
    } catch (error: any) {
      toast({
        variant: "destructive",
        title: "Error!",
        description: error.response?.data?.error || "Gagal menyimpan bahan gizi.",
      });
    } finally {
      setLoading(false);
    }
  };

  return (
    <PageShell>
      <PageHeader
        title="Tambah Bahan Gizi"
        description="Registrasi master bahan baku untuk komposisi menu makanan per porsi"
        icon={Utensils}
        onBack={() => navigate("/nutrition/ingredients")}
      />

      <PageContent noPadding className="flex-none min-w-0">
        <form onSubmit={handleSubmit} className="divide-y divide-[var(--line)]">
          <section className="bg-[var(--canvas)] p-5 space-y-4">
            <div>
              <h2 className="text-xs font-bold uppercase tracking-wider text-[var(--ink)]">
                Informasi Bahan Baku
              </h2>
              <p className="mt-0.5 text-[11px] text-[var(--ink-3)]">
                Lengkapi nama bahan, kategori, satuan default, dan takaran per porsi.
              </p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3.5">
              <div className="space-y-1.5">
                <Label className="text-[11px] font-medium text-[var(--ink-2)]">Kode Bahan</Label>
                <Input
                  value="Otomatis dibuat sistem"
                  disabled
                  className="h-8 rounded-[5px] text-xs bg-[var(--subtle)] text-[var(--ink-2)] font-mono"
                />
              </div>

              <div className="space-y-1.5 lg:col-span-2">
                <Label htmlFor="name" className="text-[11px] font-medium text-[var(--ink-2)]">
                  Nama Bahan <span className="text-destructive">*</span>
                </Label>
                <Input
                  id="name"
                  value={formData.name}
                  onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                  placeholder="Contoh: Beras"
                  className="h-8 rounded-[5px] text-xs"
                  required
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="category" className="text-[11px] font-medium text-[var(--ink-2)]">
                  Kategori Bahan
                </Label>
                <Input
                  id="category"
                  value={formData.category}
                  onChange={(e) => setFormData({ ...formData, category: e.target.value })}
                  placeholder="Contoh: Karbohidrat, Bumbu, Lauk"
                  className="h-8 rounded-[5px] text-xs"
                />
              </div>

              <div className="space-y-1.5">
                <Label className="text-[11px] font-medium text-[var(--ink-2)]">Satuan Default</Label>
                <Combobox
                  options={unitOptions}
                  value={formData.default_unit}
                  onValueChange={(value) => setFormData({ ...formData, default_unit: value })}
                  placeholder="Pilih satuan..."
                  className="h-8 rounded-[5px] text-xs"
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="default_weight" className="text-[11px] font-medium text-[var(--ink-2)]">
                  Berat / Isi Default
                </Label>
                <Input
                  id="default_weight"
                  type="number"
                  min="0"
                  step="0.01"
                  value={formData.default_weight || ""}
                  onChange={(e) => setFormData({ ...formData, default_weight: parseFloat(e.target.value) || 0 })}
                  placeholder="Contoh: 500"
                  className="h-8 rounded-[5px] text-xs font-mono"
                />
              </div>
            </div>
          </section>

          <section className="bg-[var(--subtle)] p-5 space-y-4">
            <div>
              <h2 className="text-xs font-bold uppercase tracking-wider text-[var(--ink)]">
                Status &amp; Catatan
              </h2>
              <p className="mt-0.5 text-[11px] text-[var(--ink-3)]">
                Atur ketersediaan bahan dan keterangan tambahan untuk dapur gizi.
              </p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-3.5">
              <div className="space-y-1.5">
                <Label className="text-[11px] font-medium text-[var(--ink-2)]">Status Operasional</Label>
                <div className="flex h-8 items-center justify-between rounded-[5px] border border-[var(--line)] bg-[var(--canvas)] px-3">
                  <span className="text-xs font-medium text-[var(--ink)]">{formData.is_active ? "Bahan Aktif" : "Nonaktif"}</span>
                  <Switch
                    checked={formData.is_active}
                    onCheckedChange={(checked) => setFormData({ ...formData, is_active: checked })}
                  />
                </div>
              </div>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="notes" className="text-[11px] font-medium text-[var(--ink-2)]">
                Catatan Tambahan
              </Label>
              <Textarea
                id="notes"
                value={formData.notes}
                onChange={(e) => setFormData({ ...formData, notes: e.target.value })}
                placeholder="Catatan tambahan..."
                rows={2}
                className="rounded-[5px] bg-[var(--canvas)] text-xs resize-none min-h-[64px]"
              />
            </div>
          </section>

          <div className="flex items-center justify-between gap-2 bg-[var(--canvas)] px-5 py-3.5">
            <Button
              type="button"
              variant="outline"
              onClick={() => navigate("/nutrition/ingredients")}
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
              {loading ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Save className="h-3.5 w-3.5" />}
              Simpan Bahan
            </Button>
          </div>
        </form>
      </PageContent>
    </PageShell>
  );
}
