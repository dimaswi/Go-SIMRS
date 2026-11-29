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
        <form onSubmit={handleSubmit} className="divide-y divide-neutral-200 dark:divide-neutral-800">
          <section className="p-4 sm:p-5 space-y-4">
            <div className="border-l-2 border-neutral-900 dark:border-neutral-100 pl-2.5 text-xs font-bold uppercase tracking-wider text-neutral-900 dark:text-neutral-100">
              Data Provinsi
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 max-w-2xl">
              <div className="space-y-1.5">
                <Label htmlFor="id" className="text-xs font-medium">Kode Provinsi <span className="text-destructive">*</span></Label>
                <Input
                  id="id"
                  placeholder="Contoh: 99"
                  value={formData.id}
                  onChange={(e) => setFormData({ ...formData, id: e.target.value })}
                  maxLength={2}
                  className="h-9 rounded-none text-xs font-mono"
                />
                <p className="text-[11px] text-muted-foreground">Kode 2 digit sesuai standar Kemendagri</p>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="name" className="text-xs font-medium">Nama Provinsi <span className="text-destructive">*</span></Label>
                <Input
                  id="name"
                  placeholder="Contoh: PROVINSI BARU"
                  value={formData.name}
                  onChange={(e) => setFormData({ ...formData, name: e.target.value.toUpperCase() })}
                  className="h-9 rounded-none text-xs"
                />
              </div>
            </div>
          </section>

          <div className="px-4 sm:px-5 py-3 bg-neutral-50/60 dark:bg-neutral-900/40 flex items-center justify-end gap-2">
            <Button type="button" variant="outline" onClick={() => navigate('/regions')} className="rounded-none h-8 px-4 text-xs">
              Batal
            </Button>
            <Button type="submit" disabled={loading} className="bg-neutral-900 text-white dark:bg-white dark:text-neutral-900 hover:bg-neutral-800 dark:hover:bg-neutral-200 rounded-none h-8 px-4 text-xs font-semibold">
              {loading && <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" />}
              Simpan
            </Button>
          </div>
        </form>
      </PageContent>
    </PageShell>
  );
}
