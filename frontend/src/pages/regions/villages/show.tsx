import { useEffect, useState } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { Button } from '@/components/ui/button';
import { regionsApi, type Village } from '@/lib/api';
import { useToast } from '@/hooks/use-toast';
import { setPageTitle } from '@/lib/page-title';
import { 
  Loader2, 
  Home,
  Pencil
} from 'lucide-react';
import { PageShell, PageHeader, PageContent } from '@/components/layout/page-shell';

export default function VillageShowPage() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { toast } = useToast();
  const [village, setVillage] = useState<Village | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const loadData = async () => {
      if (!id) return;
      try {
        const response = await regionsApi.getVillage(id);
        setVillage(response.data.data);
        setPageTitle(`Desa/Kelurahan ${response.data.data.name}`);
      } catch (error) {
        toast({
          variant: "destructive",
          title: "Error!",
          description: "Gagal memuat data desa/kelurahan.",
        });
        navigate('/regions');
      } finally {
        setLoading(false);
      }
    };

    loadData();
  }, [id, navigate, toast]);

  if (loading) {
    return (
      <div className="flex items-center justify-center h-full">
        <Loader2 className="h-8 w-8 animate-spin text-primary" />
      </div>
    );
  }

  if (!village) {
    return null;
  }

  const district = village.district;
  const regency = district?.regency;
  const province = regency?.province;

  return (
    <PageShell>
      <PageHeader
        icon={Home}
        title={village.name}
        description="Detail lengkap desa/kelurahan"
        onBack={() => {
          if (district) {
            navigate(`/regions/districts/${district.id}`);
          } else {
            navigate('/regions');
          }
        }}
        actions={
          <Button 
            variant="outline"
            size="sm"
            onClick={() => navigate(`/regions/villages/${id}/edit`)}
          >
            <Pencil className="mr-2 h-4 w-4" />
            Edit
          </Button>
        }
      />
      <PageContent noPadding className="flex-none min-w-0">
        <div className="divide-y divide-neutral-200 dark:divide-neutral-800">
          <section className="p-4 sm:p-5 space-y-4">
            <div className="border-l-2 border-neutral-900 dark:border-neutral-100 pl-2.5 text-xs font-bold uppercase tracking-wider text-neutral-900 dark:text-neutral-100">
              Informasi Desa / Kelurahan
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-px bg-neutral-200 dark:bg-neutral-800 border border-neutral-200 dark:border-neutral-800">
              <div className="bg-background px-3.5 py-2.5">
                <div className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">Nama Desa/Kelurahan</div>
                <div className="mt-1 text-xs font-semibold text-foreground">{village.name}</div>
              </div>
              <div className="bg-background px-3.5 py-2.5">
                <div className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">Kode Kemendagri</div>
                <div className="mt-1 text-xs font-mono font-medium text-foreground">{village.id}</div>
              </div>
              <div className="bg-background px-3.5 py-2.5">
                <div className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">Alamat Lengkap</div>
                <div className="mt-1 text-xs text-foreground">
                  {village.name}, {district?.name}, {regency?.name}, {province?.name}
                </div>
              </div>
              <div className="bg-background px-3.5 py-2.5">
                <div className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">Kode Kecamatan</div>
                <div className="mt-1 text-xs font-mono font-medium text-foreground">{village.district_id}</div>
              </div>
            </div>
          </section>
        </div>
      </PageContent>
    </PageShell>
  );
}
