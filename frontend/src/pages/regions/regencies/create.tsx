import { useState, useEffect } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { regionsApi, type Province } from '@/lib/api';
import { useToast } from '@/hooks/use-toast';
import { setPageTitle } from '@/lib/page-title';
import { Loader2, Building2 } from 'lucide-react';
import { PageShell, PageHeader, PageContent } from '@/components/layout/page-shell';

export default function RegencyCreatePage() {
  const { provinceId } = useParams<{ provinceId: string }>();
  const navigate = useNavigate();
  const { toast } = useToast();
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [provinces, setProvinces] = useState<Province[]>([]);
  const [formData, setFormData] = useState({
    id: '',
    province_id: provinceId || '',
    name: ''
  });

  useEffect(() => {
    setPageTitle('Tambah Kabupaten/Kota');
    const loadProvinces = async () => {
      try {
        const response = await regionsApi.getProvinces();
        setProvinces(response.data.data);
      } catch (error) {
        toast({
          variant: "destructive",
          title: "Error!",
          description: "Gagal memuat data provinsi.",
        });
      } finally {
        setLoading(false);
      }
    };
    loadProvinces();
  }, [toast]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    
    if (!formData.id || !formData.name || !formData.province_id) {
      toast({
        variant: "destructive",
        title: "Error!",
        description: "Semua field wajib diisi.",
      });
      return;
    }

    if (formData.id.length !== 4) {
      toast({
        variant: "destructive",
        title: "Error!",
        description: "Kode kabupaten/kota harus 4 digit.",
      });
      return;
    }

    setSaving(true);
    try {
      const response = await regionsApi.createRegency(formData);
      toast({
        variant: "success",
        title: "Berhasil!",
        description: response.data.message,
      });
      navigate(`/regions/provinces/${formData.province_id}`);
    } catch (error: any) {
      toast({
        variant: "destructive",
        title: "Error!",
        description: error.response?.data?.error || "Gagal membuat kabupaten/kota.",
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
        icon={Building2}
        title="Tambah Kabupaten/Kota"
        description="Tambah data kabupaten/kota baru secara manual"
        onBack={() => navigate(-1)}
      />
      <PageContent noPadding className="flex-none min-w-0">
        <form onSubmit={handleSubmit} className="divide-y divide-[var(--line)]">
          <section className="bg-[var(--canvas)] p-5 space-y-4">
            <div>
              <h2 className="text-xs font-bold uppercase tracking-wider text-[var(--ink)]">
                Data Kabupaten / Kota
              </h2>
              <p className="mt-0.5 text-[11px] text-[var(--ink-3)]">
                Pilih provinsi induk dan lengkapi kode 4 digit serta nama kabupaten/kota.
              </p>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3.5 max-w-3xl">
              <div className="space-y-1.5">
                <Label htmlFor="province_id" className="text-[11px] font-medium text-[var(--ink-2)]">Provinsi <span className="text-destructive">*</span></Label>
                <Select
                  value={formData.province_id}
                  onValueChange={(value) => setFormData({ ...formData, province_id: value })}
                >
                  <SelectTrigger className="h-8 rounded-[5px] text-xs">
                    <SelectValue placeholder="Pilih Provinsi" />
                  </SelectTrigger>
                  <SelectContent>
                    {provinces.map((province) => (
                      <SelectItem key={province.id} value={province.id}>
                        {province.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="id" className="text-[11px] font-medium text-[var(--ink-2)]">Kode Kabupaten/Kota <span className="text-destructive">*</span></Label>
                <Input
                  id="id"
                  placeholder="Contoh: 9999"
                  value={formData.id}
                  onChange={(e) => setFormData({ ...formData, id: e.target.value })}
                  maxLength={4}
                  className="h-8 rounded-[5px] text-xs font-mono"
                />
                <p className="text-[11px] text-[var(--ink-3)]">Kode 4 digit standar Kemendagri</p>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="name" className="text-[11px] font-medium text-[var(--ink-2)]">Nama Kabupaten/Kota <span className="text-destructive">*</span></Label>
                <Input
                  id="name"
                  placeholder="Contoh: KABUPATEN BARU"
                  value={formData.name}
                  onChange={(e) => setFormData({ ...formData, name: e.target.value.toUpperCase() })}
                  className="h-8 rounded-[5px] text-xs"
                />
              </div>
            </div>
          </section>

          <div className="flex items-center justify-between gap-2 bg-[var(--canvas)] px-5 py-3.5">
            <Button type="button" variant="outline" onClick={() => navigate(-1)} className="h-8 rounded-[5px] px-4 text-xs font-medium">
              Batal
            </Button>
            <Button type="submit" variant="brand" disabled={saving} className="h-8 rounded-[5px] px-4 text-xs font-semibold gap-1.5">
              {saving && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
              Simpan Kabupaten/Kota
            </Button>
          </div>
        </form>
      </PageContent>
    </PageShell>
  );
}
