import { useState, useEffect } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { regionsApi, type Province, type Regency, type District } from '@/lib/api';
import { useToast } from '@/hooks/use-toast';
import { setPageTitle } from '@/lib/page-title';
import { Loader2, Home } from 'lucide-react';
import { PageShell, PageHeader, PageContent } from '@/components/layout/page-shell';

export default function VillageCreatePage() {
  const { districtId } = useParams<{ districtId: string }>();
  const navigate = useNavigate();
  const { toast } = useToast();
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [provinces, setProvinces] = useState<Province[]>([]);
  const [regencies, setRegencies] = useState<Regency[]>([]);
  const [districts, setDistricts] = useState<District[]>([]);
  const [selectedProvinceId, setSelectedProvinceId] = useState('');
  const [selectedRegencyId, setSelectedRegencyId] = useState('');
  const [formData, setFormData] = useState({
    id: '',
    district_id: districtId || '',
    name: ''
  });

  useEffect(() => {
    setPageTitle('Tambah Desa/Kelurahan');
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

  useEffect(() => {
    const loadDistricts = async () => {
      if (!selectedRegencyId) {
        setDistricts([]);
        return;
      }
      try {
        const response = await regionsApi.getDistricts(selectedRegencyId);
        setDistricts(response.data.data);
      } catch (error) {
        toast({
          variant: "destructive",
          title: "Error!",
          description: "Gagal memuat data kecamatan.",
        });
      }
    };
    loadDistricts();
  }, [selectedRegencyId, toast]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    
    if (!formData.id || !formData.name || !formData.district_id) {
      toast({
        variant: "destructive",
        title: "Error!",
        description: "Semua field wajib diisi.",
      });
      return;
    }

    if (formData.id.length !== 10) {
      toast({
        variant: "destructive",
        title: "Error!",
        description: "Kode desa/kelurahan harus 10 digit.",
      });
      return;
    }

    setSaving(true);
    try {
      const response = await regionsApi.createVillage(formData);
      toast({
        variant: "success",
        title: "Berhasil!",
        description: response.data.message,
      });
      navigate(`/regions/districts/${formData.district_id}`);
    } catch (error: any) {
      toast({
        variant: "destructive",
        title: "Error!",
        description: error.response?.data?.error || "Gagal membuat desa/kelurahan.",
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
        icon={Home}
        title="Tambah Desa/Kelurahan"
        description="Tambah data desa/kelurahan baru secara manual"
        onBack={() => navigate(-1)}
      />
      <PageContent noPadding className="flex-none min-w-0">
        <form onSubmit={handleSubmit} className="divide-y divide-[var(--line)]">
          <section className="bg-[var(--canvas)] p-5 space-y-4">
            <div>
              <h2 className="text-xs font-bold uppercase tracking-wider text-[var(--ink)]">
                Data Desa / Kelurahan
              </h2>
              <p className="mt-0.5 text-[11px] text-[var(--ink-3)]">
                Pilih hierarki wilayah induk lalu masukkan kode 10 digit dan nama desa/kelurahan.
              </p>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3.5 max-w-4xl">
              <div className="space-y-1.5">
                <Label className="text-[11px] font-medium text-[var(--ink-2)]">Provinsi</Label>
                <Select
                  value={selectedProvinceId}
                  onValueChange={(value) => {
                    setSelectedProvinceId(value);
                    setSelectedRegencyId('');
                    setFormData({ ...formData, district_id: '' });
                  }}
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
                <Label className="text-[11px] font-medium text-[var(--ink-2)]">Kabupaten/Kota</Label>
                <Select
                  value={selectedRegencyId}
                  onValueChange={(value) => {
                    setSelectedRegencyId(value);
                    setFormData({ ...formData, district_id: '' });
                  }}
                  disabled={!selectedProvinceId}
                >
                  <SelectTrigger className="h-8 rounded-[5px] text-xs">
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
                <Label className="text-[11px] font-medium text-[var(--ink-2)]">Kecamatan <span className="text-destructive">*</span></Label>
                <Select
                  value={formData.district_id}
                  onValueChange={(value) => setFormData({ ...formData, district_id: value })}
                  disabled={!selectedRegencyId}
                >
                  <SelectTrigger className="h-8 rounded-[5px] text-xs">
                    <SelectValue placeholder="Pilih Kecamatan" />
                  </SelectTrigger>
                  <SelectContent>
                    {districts.map((district) => (
                      <SelectItem key={district.id} value={district.id}>
                        {district.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="id" className="text-[11px] font-medium text-[var(--ink-2)]">Kode Desa/Kelurahan <span className="text-destructive">*</span></Label>
                <Input
                  id="id"
                  placeholder="Contoh: 9999999999"
                  value={formData.id}
                  onChange={(e) => setFormData({ ...formData, id: e.target.value })}
                  maxLength={10}
                  className="h-8 rounded-[5px] text-xs font-mono"
                />
                <p className="text-[11px] text-[var(--ink-3)]">Kode 10 digit sesuai standar Kemendagri</p>
              </div>

              <div className="space-y-1.5 lg:col-span-2">
                <Label htmlFor="name" className="text-[11px] font-medium text-[var(--ink-2)]">Nama Desa/Kelurahan <span className="text-destructive">*</span></Label>
                <Input
                  id="name"
                  placeholder="Contoh: DESA BARU atau KELURAHAN BARU"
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
              Simpan Desa/Kelurahan
            </Button>
          </div>
        </form>
      </PageContent>
    </PageShell>
  );
}
