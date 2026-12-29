import { useState, useEffect } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { regionsApi, type Province } from '@/lib/api';
import { useToast } from '@/hooks/use-toast';
import { setPageTitle } from '@/lib/page-title';
import { Loader2, MapPin } from 'lucide-react';
import { PageShell, PageHeader, PageContent } from '@/components/layout/page-shell';

export default function ProvinceEditPage() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { toast } = useToast();
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [province, setProvince] = useState<Province | null>(null);
  const [name, setName] = useState('');

  useEffect(() => {
    const loadData = async () => {
      if (!id) return;
      try {
        const response = await regionsApi.getProvince(id);
        setProvince(response.data.data);
        setName(response.data.data.name);
        setPageTitle(`Edit ${response.data.data.name}`);
      } catch (error) {
        toast({
          variant: "destructive",
          title: "Error!",
          description: "Gagal memuat data provinsi.",
        });
        navigate('/regions');
      } finally {
        setLoading(false);
      }
    };

    loadData();
  }, [id, navigate, toast]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    
    if (!name || !id) {
      toast({
        variant: "destructive",
        title: "Error!",
        description: "Nama provinsi wajib diisi.",
      });
      return;
    }

    setSaving(true);
    try {
      const response = await regionsApi.updateProvince(id, { name });
      toast({
        variant: "success",
        title: "Berhasil!",
        description: response.data.message,
      });
      navigate(`/regions/provinces/${id}`);
    } catch (error: any) {
      toast({
        variant: "destructive",
        title: "Error!",
        description: error.response?.data?.error || "Gagal mengupdate provinsi.",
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

  if (!province) return null;

  return (
    <PageShell>
      <PageHeader
        icon={MapPin}
        title="Edit Provinsi"
        description={`Edit data provinsi ${province.name}`}
        onBack={() => navigate(`/regions/provinces/${id}`)}
      />
      <PageContent noPadding className="flex-none min-w-0">
        <form onSubmit={handleSubmit} className="divide-y divide-[var(--line)]">
          <section className="bg-[var(--canvas)] p-5 space-y-4">
            <div>
              <h2 className="text-xs font-bold uppercase tracking-wider text-[var(--ink)]">
                Data Provinsi
              </h2>
              <p className="mt-0.5 text-[11px] text-[var(--ink-3)]">
                Perbarui nama provinsi. Kode Kemendagri bersifat tetap.
              </p>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5 max-w-2xl">
              <div className="space-y-1.5">
                <Label htmlFor="id" className="text-[11px] font-medium text-[var(--ink-2)]">Kode Provinsi</Label>
                <Input
                  id="id"
                  value={province.id}
                  disabled
                  className="h-8 rounded-[5px] text-xs font-mono bg-[var(--subtle)] text-[var(--ink-2)]"
                />
                <p className="text-[11px] text-[var(--ink-3)]">Kode provinsi tidak dapat diubah</p>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="name" className="text-[11px] font-medium text-[var(--ink-2)]">Nama Provinsi <span className="text-destructive">*</span></Label>
                <Input
                  id="name"
                  placeholder="Nama Provinsi"
                  value={name}
                  onChange={(e) => setName(e.target.value.toUpperCase())}
                  className="h-8 rounded-[5px] text-xs"
                />
              </div>
            </div>
          </section>

          <div className="flex items-center justify-between gap-2 bg-[var(--canvas)] px-5 py-3.5">
            <Button type="button" variant="outline" onClick={() => navigate(`/regions/provinces/${id}`)} className="h-8 rounded-[5px] px-4 text-xs font-medium">
              Batal
            </Button>
            <Button type="submit" variant="brand" disabled={saving} className="h-8 rounded-[5px] px-4 text-xs font-semibold gap-1.5">
              {saving && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
              Simpan Perubahan
            </Button>
          </div>
        </form>
      </PageContent>
    </PageShell>
  );
}
