import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { regionsApi } from '@/lib/api';
import { useToast } from '@/hooks/use-toast';
import { setPageTitle } from '@/lib/page-title';
import { Loader2, MapPin } from 'lucide-react';
import { PageShell, PageHeader, PageContent } from '@/components/layout/page-shell';

export default function ProvinceCreatePage() {
  const navigate = useNavigate();
  const { toast } = useToast();
  const [loading, setLoading] = useState(false);
  const [formData, setFormData] = useState({
    id: '',
    name: ''
  });

  useEffect(() => {
    setPageTitle('Tambah Provinsi');
  }, []);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    
    if (!formData.id || !formData.name) {
      toast({
        variant: "destructive",
        title: "Error!",
        description: "Kode dan nama provinsi wajib diisi.",
      });
      return;
    }

    if (formData.id.length !== 2) {
      toast({
        variant: "destructive",
        title: "Error!",
        description: "Kode provinsi harus 2 digit.",
      });
      return;
    }

    setLoading(true);
    try {
      const response = await regionsApi.createProvince(formData);
      toast({
        variant: "success",
        title: "Berhasil!",
        description: response.data.message,
      });
      navigate('/regions');
    } catch (error: any) {
      toast({
        variant: "destructive",
        title: "Error!",
        description: error.response?.data?.error || "Gagal membuat provinsi.",
      });
    } finally {
      setLoading(false);
    }
  };

  return (
    <PageShell>
      <PageHeader
        icon={MapPin}
        title="Tambah Provinsi"
        description="Tambah data provinsi baru secara manual"
        onBack={() => navigate('/regions')}
      />
      <PageContent noPadding className="flex-none min-w-0">
        <form onSubmit={handleSubmit} className="divide-y divide-[var(--line)]">
          <section className="bg-[var(--canvas)] p-5 space-y-4">
            <div>
              <h2 className="text-xs font-bold uppercase tracking-wider text-[var(--ink)]">
                Data Provinsi
              </h2>
              <p className="mt-0.5 text-[11px] text-[var(--ink-3)]">
                Masukkan kode 2 digit Kemendagri dan nama provinsi.
              </p>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5 max-w-2xl">
              <div className="space-y-1.5">
                <Label htmlFor="id" className="text-[11px] font-medium text-[var(--ink-2)]">Kode Provinsi <span className="text-destructive">*</span></Label>
                <Input
                  id="id"
                  placeholder="Contoh: 99"
                  value={formData.id}
                  onChange={(e) => setFormData({ ...formData, id: e.target.value })}
                  maxLength={2}
                  className="h-8 rounded-[5px] text-xs font-mono"
                />
                <p className="text-[11px] text-[var(--ink-3)]">Kode 2 digit sesuai standar Kemendagri</p>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="name" className="text-[11px] font-medium text-[var(--ink-2)]">Nama Provinsi <span className="text-destructive">*</span></Label>
                <Input
                  id="name"
                  placeholder="Contoh: PROVINSI BARU"
                  value={formData.name}
                  onChange={(e) => setFormData({ ...formData, name: e.target.value.toUpperCase() })}
                  className="h-8 rounded-[5px] text-xs"
                />
              </div>
            </div>
          </section>

          <div className="flex items-center justify-between gap-2 bg-[var(--canvas)] px-5 py-3.5">
            <Button type="button" variant="outline" onClick={() => navigate('/regions')} className="h-8 rounded-[5px] px-4 text-xs font-medium">
              Batal
            </Button>
            <Button type="submit" variant="brand" disabled={loading} className="h-8 rounded-[5px] px-4 text-xs font-semibold gap-1.5">
              {loading && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
              Simpan Provinsi
            </Button>
          </div>
        </form>
      </PageContent>
    </PageShell>
  );
}
