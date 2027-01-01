import { useCallback, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { format } from 'date-fns';
import { id as idLocale } from 'date-fns/locale';
import { Eye, Loader2, Pencil, Pill, Plus, Receipt, Search, Trash2, RefreshCw } from 'lucide-react';

import { PageShell, PageHeader, PageToolbar, FilterBar, FilterPill, PageContent } from '@/components/layout/page-shell';
import { Input } from '@/components/ui/input';
import { DataTable } from '@/components/ui/data-table';
import { type ColumnDef } from '@/components/ui/data-table-utils';
import { Button } from '@/components/ui/button';
import { SimpleTooltip } from '@/components/ui/tooltip';
import { Badge } from '@/components/ui/badge';
import { ConfirmDialog } from '@/components/confirm-dialog';
import { useToast } from '@/hooks/use-toast';
import { setPageTitle } from '@/lib/page-title';
import { pharmacySalesApi, type PharmacySale } from '@/lib/api/pharmacy-sales';

const formatCurrency = (val: number) =>
  new Intl.NumberFormat('id-ID', { style: 'currency', currency: 'IDR', minimumFractionDigits: 0 }).format(val || 0);

export default function ApotekSalesIndex() {
  const navigate = useNavigate();
  const { toast } = useToast();

  const [sales, setSales] = useState<PharmacySale[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [paymentFilter, setPaymentFilter] = useState<'all' | 'unpaid' | 'paid' | 'cancelled'>('all');
  const [cancelTarget, setCancelTarget] = useState<PharmacySale | null>(null);
  const [cancelling, setCancelling] = useState(false);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const res = await pharmacySalesApi.getAll({
        search: search.trim() || undefined,
        payment_status: paymentFilter !== 'all' ? paymentFilter : undefined,
        limit: 100,
      });
      setSales(res.data?.data || []);
    } catch (error: any) {
      toast({
        variant: 'destructive',
        title: 'Gagal memuat data',
        description: error.response?.data?.error || 'Gagal memuat daftar Penjualan apotek.',
      });
    } finally {
      setLoading(false);
    }
  }, [search, paymentFilter, toast]);

  useEffect(() => {
    setPageTitle('Apotek — Penjualan');
    void loadData();
  }, [loadData]);

  const handleCancelSale = async () => {
    if (!cancelTarget) return;
    setCancelling(true);
    try {
      await pharmacySalesApi.cancel(cancelTarget.id);
      toast({ title: 'Berhasil', description: `Transaksi ${cancelTarget.sale_number} dibatalkan dan stok dikembalikan.` });
      setCancelTarget(null);
      await loadData();
    } catch (error: any) {
      toast({
        variant: 'destructive',
        title: 'Gagal membatalkan',
        description: error.response?.data?.error || 'Gagal membatalkan transaksi.',
      });
    } finally {
      setCancelling(false);
    }
  };

  const columns: ColumnDef<PharmacySale>[] = [
    {
      accessorKey: 'sale_number',
      header: 'No. Transaksi',
      cell: ({ row }) => (
        <div>
          <p className="font-mono font-semibold text-xs">{row.original.sale_number}</p>
          <p className="text-[11px] text-muted-foreground">
            {row.original.sale_date ? format(new Date(row.original.sale_date), 'dd MMM yyyy HH:mm', { locale: idLocale }) : '-'}
          </p>
        </div>
      ),
    },
    {
      accessorKey: 'buyer_name',
      header: 'Pembeli',
      cell: ({ row }) => (
        <div>
          <p className="font-medium text-xs">{row.original.buyer_name}</p>
          {row.original.buyer_phone && (
            <p className="text-[11px] text-muted-foreground">{row.original.buyer_phone}</p>
          )}
        </div>
      ),
    },
    {
      id: 'pharmacy_room',
      header: 'Ruangan Apotek',
      cell: ({ row }) => <span className="text-xs">{row.original.pharmacy_room?.name || '-'}</span>,
    },
    {
      id: 'items_count',
      header: 'Item',
      cell: ({ row }) => <span className="text-xs font-mono">{row.original.items?.length || 0} item</span>,
    },
    {
      accessorKey: 'total_amount',
      header: 'Total',
      cell: ({ row }) => <span className="text-xs font-semibold font-mono">{formatCurrency(row.original.total_amount)}</span>,
    },
    {
      accessorKey: 'payment_status',
      header: 'Status Pembayaran',
      cell: ({ row }) => {
        const ps = row.original.payment_status;
        if (ps === 'paid') return <Badge className="bg-emerald-600 text-white text-[11px]">Lunas</Badge>;
        if (ps === 'cancelled') return <Badge variant="destructive" className="text-[11px]">Dibatalkan</Badge>;
        return <Badge variant="outline" className="border-amber-500 text-amber-700 text-[11px]">Belum Bayar</Badge>;
      },
    },
    {
      id: 'actions',
      header: () => <div className="text-right">Aksi</div>,
      cell: ({ row }) => {
        const sale = row.original;
        const canModify = sale.payment_status === 'unpaid' && sale.status !== 'cancelled';
        return (
          <div className="flex items-center justify-end gap-1">
            <SimpleTooltip content="Lihat Detail">
              <Button variant="outline" size="icon" className="h-7 w-7 rounded-[5px]" onClick={() => navigate(`/apotek/${sale.id}`)}>
                <Eye className="h-3.5 w-3.5" />
              </Button>
            </SimpleTooltip>
            {canModify && (
              <SimpleTooltip content="Edit Transaksi">
                <Button variant="outline" size="icon" className="h-7 w-7 rounded-[5px] border-amber-200 text-amber-600 hover:bg-amber-50 hover:text-amber-700" onClick={() => navigate(`/apotek/${sale.id}/edit`)}>
                  <Pencil className="h-3.5 w-3.5" />
                </Button>
              </SimpleTooltip>
            )}
            {sale.billing_id && sale.status !== 'cancelled' && (
              <SimpleTooltip content="Buka di Kasir">
                <Button
                  variant="outline"
                  size="icon"
                  className="h-7 w-7 rounded-[5px] border-blue-200 text-blue-600 hover:bg-blue-50 hover:text-blue-700"
                  onClick={() => navigate(`/billing/${sale.billing_id}?type=otc`)}
                >
                  <Receipt className="h-3.5 w-3.5" />
                </Button>
              </SimpleTooltip>
            )}
            {canModify && (
              <SimpleTooltip content="Batalkan Transaksi">
                <Button
                  variant="outline"
                  size="icon"
                  className="h-7 w-7 rounded-[5px] border-rose-200 text-rose-600 hover:bg-rose-50 hover:text-rose-700"
                  onClick={() => setCancelTarget(sale)}
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </Button>
              </SimpleTooltip>
            )}
          </div>
        );
      },
    },
  ];

  return (
    <PageShell>
      <PageHeader
        title="Apotek — Penjualan"
        description="Penjualan obat langsung tanpa pendaftaran pasien; stok ruangan, kartu stok digital, dan tagihan kasir tercatat otomatis."
        icon={Pill}
        actions={
          <div className="flex items-center gap-1.5">
            <SimpleTooltip content="Muat Ulang Data">
              <Button
                variant="outline"
                size="icon"
                className="h-8 w-8 rounded-[5px]"
                onClick={() => void loadData()}
                disabled={loading}
              >
                <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
              </Button>
            </SimpleTooltip>
            <Button size="sm" className="h-8 rounded-none" onClick={() => navigate('/apotek/create')}>
              <Plus className="h-3.5 w-3.5 mr-1.5" />
              Penjualan Baru
            </Button>
          </div>
        }
      />

      <PageToolbar>
        <div className="relative flex-1 min-w-[220px] max-w-sm">
          <Search className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-muted-foreground" />
          <Input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Cari no. transaksi, nama pembeli, atau no. HP..."
            className="h-8 pl-8 text-xs"
          />
        </div>
        <FilterBar>
          <FilterPill active={paymentFilter === 'all'} onClick={() => setPaymentFilter('all')}>
            Semua
          </FilterPill>
          <FilterPill active={paymentFilter === 'unpaid'} onClick={() => setPaymentFilter('unpaid')}>
            Belum Bayar
          </FilterPill>
          <FilterPill active={paymentFilter === 'paid'} onClick={() => setPaymentFilter('paid')}>
            Lunas
          </FilterPill>
          <FilterPill active={paymentFilter === 'cancelled'} onClick={() => setPaymentFilter('cancelled')}>
            Dibatalkan
          </FilterPill>
        </FilterBar>
      </PageToolbar>

      <PageContent>
        {loading ? (
          <div className="flex items-center justify-center h-48">
            <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
          </div>
        ) : (
          <DataTable columns={columns} data={sales} showSearch={false} />
        )}
      </PageContent>

      <ConfirmDialog
        open={Boolean(cancelTarget)}
        onOpenChange={(open) => {
          if (!open) setCancelTarget(null);
        }}
        onConfirm={handleCancelSale}
        title="Batalkan Penjualan?"
        description={
          <>
            Transaksi <strong className="font-mono">{cancelTarget?.sale_number}</strong> atas nama{' '}
            <strong>{cancelTarget?.buyer_name}</strong> akan dibatalkan, stok obat dikembalikan ke ruangan, dan tagihan kasir dibatalkan.
          </>
        }
        confirmText="Ya, Batalkan"
        cancelText="Tutup"
        variant="destructive"
        loading={cancelling}
      />
    </PageShell>
  );
}
