import { useState, useEffect } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { regionsApi, type Province, type Regency } from '@/lib/api';
import { useToast } from '@/hooks/use-toast';
import { setPageTitle } from '@/lib/page-title';
import { Loader2, Map } from 'lucide-react';
import { PageShell, PageHeader, PageContent } from '@/components/layout/page-shell';

export default function DistrictCreatePage() {
  const { regencyId } = useParams<{ regencyId: string }>();
  const navigate = useNavigate();
  const { toast } = useToast();
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [provinces, setProvinces] = useState<Province[]>([]);
  const [regencies, setRegencies] = useState<Regency[]>([]);
  const [selectedProvinceId, setSelectedProvinceId] = useState('');
  const [formData, setFormData] = useState({
    id: '',
    regency_id: regencyId || '',
    name: ''
  });

  useEffect(() => {
    setPageTitle('Tambah Kecamatan');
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

  useEffect(() => {
    const loadRegencies = async () => {
      if (!selectedProvinceId) {
        setRegencies([]);
        return;
      }
      try {
        const response = await regionsApi.getRegencies(selectedProvinceId);
        setRegencies(response.data.data);
      } catch (error) {
        toast({
          variant: "destructive",
          title: "Error!",
          description: "Gagal memuat data kabupaten/kota.",
        });
      }
    };
    loadRegencies();
  }, [selectedProvinceId, toast]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    
    if (!formData.id || !formData.name || !formData.regency_id) {
      toast({
        variant: "destructive",
        title: "Error!",
        description: "Semua field wajib diisi.",
      });
      return;
    }

    if (formData.id.length !== 7) {
      toast({
        variant: "destructive",
        title: "Error!",
        description: "Kode kecamatan harus 7 digit.",
      });
      return;
    }

    setSaving(true);
    try {
      const response = await regionsApi.createDistrict(formData);
      toast({
        variant: "success",
        title: "Berhasil!",
        description: response.data.message,
      });
      navigate(`/regions/regencies/${formData.regency_id}`);
    } catch (error: any) {
      toast({
        variant: "destructive",
        title: "Error!",
        description: error.response?.data?.error || "Gagal membuat kecamatan.",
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
        icon={Map}
        title="Tambah Kecamatan"
        description="Tambah data kecamatan baru secara manual"
        onBack={() => navigate(-1)}
      />
      <PageContent noPadding className="flex-none min-w-0">
        <form onSubmit={handleSubmit} className="divide-y divide-neutral-200 dark:divide-neutral-800">
          <section className="p-4 sm:p-5 space-y-4">
            <div className="border-l-2 border-neutral-900 dark:border-neutral-100 pl-2.5 text-xs font-bold uppercase tracking-wider text-neutral-900 dark:text-neutral-100">
              Data Kecamatan
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 max-w-3xl">
              <div className="space-y-1.5">
                <Label className="text-xs font-medium">Provinsi</Label>
                <Select
                  value={selectedProvinceId}
                  onValueChange={(value) => {
                    setSelectedProvinceId(value);
                    setFormData({ ...formData, regency_id: '' });
                  }}
                >
                  <SelectTrigger className="h-9 rounded-none text-xs">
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
                <Label className="text-xs font-medium">Kabupaten/Kota <span className="text-destructive">*</span></Label>
                <Select
                  value={formData.regency_id}
                  onValueChange={(value) => setFormData({ ...formData, regency_id: value })}
                  disabled={!selectedProvinceId}
                >
                  <SelectTrigger className="h-9 rounded-none text-xs">
                    <SelectValue placeholder="Pilih Kabupaten/Kota" />
                  </SelectTrigger>
                  <SelectContent>
                    {regencies.map((regency) => (
                      <SelectItem key={regency.id} value={regency.id}>
                        {regency.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="id" className="text-xs font-medium">Kode Kecamatan <span className="text-destructive">*</span></Label>
                <Input
                  id="id"
                  placeholder="Contoh: 9999999"
                  value={formData.id}
                  onChange={(e) => setFormData({ ...formData, id: e.target.value })}
                  maxLength={7}
                  className="h-9 rounded-none text-xs font-mono"
                />
                <p className="text-[11px] text-muted-foreground">Kode 7 digit sesuai standar Kemendagri</p>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="name" className="text-xs font-medium">Nama Kecamatan <span className="text-destructive">*</span></Label>
                <Input
                  id="name"
                  placeholder="Contoh: KECAMATAN BARU"
                  value={formData.name}
                  onChange={(e) => setFormData({ ...formData, name: e.target.value.toUpperCase() })}
                  className="h-9 rounded-none text-xs"
                />
              </div>
            </div>
          </section>

          <div className="px-4 sm:px-5 py-3 bg-neutral-50/60 dark:bg-neutral-900/40 flex items-center justify-end gap-2">
            <Button type="button" variant="outline" onClick={() => navigate(-1)} className="rounded-none h-8 px-4 text-xs">
              Batal
            </Button>
            <Button type="submit" disabled={saving} className="bg-neutral-900 text-white dark:bg-white dark:text-neutral-900 hover:bg-neutral-800 dark:hover:bg-neutral-200 rounded-none h-8 px-4 text-xs font-semibold">
              {saving && <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" />}
              Simpan
            </Button>
          </div>
        </form>
      </PageContent>
    </PageShell>
  );
}
