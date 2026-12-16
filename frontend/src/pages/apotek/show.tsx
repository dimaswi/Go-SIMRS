import { Fragment, useCallback, useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { format } from 'date-fns';
import { id as idLocale } from 'date-fns/locale';
import { FileText, Loader2, Pencil, Pill, Printer, Receipt, Trash2 } from 'lucide-react';

import { PageShell, PageHeader, PageContent } from '@/components/layout/page-shell';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { ConfirmDialog } from '@/components/confirm-dialog';
import { useToast } from '@/hooks/use-toast';
import { setPageTitle } from '@/lib/page-title';
import { printApi } from '@/lib/api';
import { pharmacySalesApi, type PharmacySale } from '@/lib/api/pharmacy-sales';
import { mapSaleItemsToEntries } from './sale-items-table';

const formatCurrency = (val: number) =>
  new Intl.NumberFormat('id-ID', { style: 'currency', currency: 'IDR', minimumFractionDigits: 0 }).format(val || 0);

export default function ApotekSaleShow() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { toast } = useToast();

  const [sale, setSale] = useState<PharmacySale | null>(null);
  const [loading, setLoading] = useState(true);
  const [cancelOpen, setCancelOpen] = useState(false);
  const [cancelling, setCancelling] = useState(false);
  const [printing, setPrinting] = useState(false);

  const loadSale = useCallback(async () => {
    setLoading(true);
    try {
      const res = await pharmacySalesApi.getById(Number(id));
      setSale(res.data?.data || null);
    } catch (error: any) {
      toast({
        variant: 'destructive',
        title: 'Gagal memuat detail',
        description: error.response?.data?.error || 'Transaksi tidak ditemukan.',
      });
      navigate('/apotek');
    } finally {
      setLoading(false);
    }
  }, [id, navigate, toast]);

  useEffect(() => {
    setPageTitle('Detail Penjualan Apotek');
    void loadSale();
  }, [loadSale]);

  const handlePrint = async (mode?: 'kwitansi' | 'thermal80') => {
    if (!sale?.billing_id) return;
    setPrinting(true);
    try {
      await printApi.billing(sale.billing_id, mode ? { mode } : undefined);
    } catch (error: any) {
      toast({
        variant: 'destructive',
        title: 'Gagal mencetak',
        description: error.response?.data?.error || 'Terjadi kesalahan saat mencetak dokumen.',
      });
    } finally {
      setPrinting(false);
    }
  };

  const handleCancel = async () => {
    if (!sale) return;
    setCancelling(true);
    try {
      await pharmacySalesApi.cancel(sale.id);
      toast({ title: 'Berhasil', description: 'Transaksi berhasil dibatalkan dan stok dikembalikan.' });
      setCancelOpen(false);
      await loadSale();
    } catch (error: any) {
      toast({
        variant: 'destructive',
        title: 'Gagal membatalkan',
        description: error.response?.data?.error || 'Terjadi kesalahan saat membatalkan transaksi.',
      });
    } finally {
      setCancelling(false);
    }
  };

  if (loading || !sale) {
    return (
      <PageShell>
        <PageContent>
          <div className="flex items-center justify-center h-64">
            <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
          </div>
        </PageContent>
      </PageShell>
    );
  }

  const canModify = sale.payment_status === 'unpaid' && sale.status !== 'cancelled';

  return (
    <PageShell>
      <PageHeader
        title={`Detail Penjualan (${sale.sale_number})`}
        description={`Pembeli: ${sale.buyer_name} • ${sale.pharmacy_room?.name || '-'}`}
        icon={Pill}
        onBack={() => navigate('/apotek')}
        actions={
          <div className="flex flex-wrap items-center gap-2">
            {canModify && (
              <Button variant="outline" size="sm" onClick={() => navigate(`/apotek/${sale.id}/edit`)}>
                <Pencil className="h-4 w-4 mr-1.5" />
                Edit
              </Button>
            )}
            {sale.billing_id && sale.status !== 'cancelled' && (
              <>
                <DropdownMenu>
                  <DropdownMenuTrigger asChild>
                    <Button variant="outline" size="sm" disabled={printing}>
                      {printing ? <Loader2 className="h-4 w-4 mr-1.5 animate-spin" /> : <Printer className="h-4 w-4 mr-1.5" />}
                      Cetak
                    </Button>
                  </DropdownMenuTrigger>
                  <DropdownMenuContent align="end" className="w-56">
                    <DropdownMenuItem onClick={() => handlePrint('thermal80')} disabled={printing}>
                      <Printer className="mr-2 h-4 w-4" />
                      Struk Thermal 80mm
                    </DropdownMenuItem>
                    <DropdownMenuItem onClick={() => handlePrint('kwitansi')} disabled={printing}>
                      <Receipt className="mr-2 h-4 w-4" />
                      Kwitansi (A4)
                    </DropdownMenuItem>
                    <DropdownMenuItem onClick={() => handlePrint()} disabled={printing}>
                      <FileText className="mr-2 h-4 w-4" />
                      Invoice / Rincian (A4)
                    </DropdownMenuItem>
                  </DropdownMenuContent>
                </DropdownMenu>
                <Button size="sm" onClick={() => navigate(`/billing/${sale.billing_id}?type=otc`)}>
                  <Receipt className="h-4 w-4 mr-1.5" />
                  {sale.payment_status === 'paid' ? 'Lihat Tagihan Kasir' : 'Bayar di Kasir'}
                </Button>
              </>
            )}
            {canModify && (
              <Button variant="destructive" size="sm" onClick={() => setCancelOpen(true)}>
                <Trash2 className="h-4 w-4 mr-1.5" />
                Batalkan
              </Button>
            )}
          </div>
        }
      />

      <PageContent>
        <div className="space-y-6">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
            <div className="space-y-2.5 text-xs">
              <div className="font-semibold uppercase tracking-wider text-muted-foreground">Informasi Pembeli</div>
              <div className="flex justify-between">
                <span className="text-muted-foreground">Nama Pembeli</span>
                <span className="font-semibold">{sale.buyer_name}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-muted-foreground">No. HP</span>
                <span>{sale.buyer_phone || '-'}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-muted-foreground">Alamat</span>
                <span>{sale.buyer_address || '-'}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-muted-foreground">Catatan</span>
                <span>{sale.notes || '-'}</span>
              </div>
            </div>

            <div className="space-y-2.5 text-xs">
              <div className="font-semibold uppercase tracking-wider text-muted-foreground">Informasi Transaksi & Kasir</div>
              <div className="flex justify-between">
                <span className="text-muted-foreground">No. Transaksi</span>
                <span className="font-mono font-semibold">{sale.sale_number}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-muted-foreground">Tanggal</span>
                <span>{sale.sale_date ? format(new Date(sale.sale_date), 'dd MMM yyyy HH:mm', { locale: idLocale }) : '-'}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-muted-foreground">Ruangan Apotek</span>
                <span>{sale.pharmacy_room?.name || '-'}</span>
              </div>
              <div className="flex justify-between items-center">
                <span className="text-muted-foreground">Status Pembayaran</span>
                {sale.payment_status === 'paid' ? (
                  <Badge className="bg-emerald-600 text-white text-[11px]">Lunas</Badge>
                ) : sale.payment_status === 'cancelled' ? (
                  <Badge variant="destructive" className="text-[11px]">Dibatalkan</Badge>
                ) : (
                  <Badge variant="outline" className="border-amber-500 text-amber-700 text-[11px]">Belum Bayar</Badge>
                )}
              </div>
              {sale.billing && (
                <div className="flex justify-between">
                  <span className="text-muted-foreground">No. Tagihan Kasir</span>
                  <span className="font-mono">{sale.billing.billing_number}</span>
                </div>
              )}
            </div>
          </div>

          <div className="border-t pt-5">
            <div className="overflow-x-auto border-y">
              <table className="w-full text-xs">
                <thead className="bg-muted/40 border-b">
                  <tr>
                    <th className="py-2.5 px-4 text-left font-semibold">Obat</th>
                    <th className="py-2.5 px-4 text-left font-semibold">Signa 1</th>
                    <th className="py-2.5 px-4 text-left font-semibold">Signa 2</th>
                    <th className="py-2.5 px-4 text-left font-semibold">Catatan</th>
                    <th className="py-2.5 px-4 text-right font-semibold">Jumlah</th>
                    <th className="py-2.5 px-4 text-right font-semibold">Harga Satuan</th>
                    <th className="py-2.5 px-4 text-right font-semibold">Subtotal</th>
                  </tr>
                </thead>
                <tbody className="divide-y">
                  {mapSaleItemsToEntries(sale.items || []).map((entry) => {
                    if (entry.kind === 'non_racikan') {
                      return (
                        <tr key={entry.key}>
                          <td className="py-2.5 px-4">
                            <p className="font-medium">{entry.medicine_name}</p>
                            <p className="text-[11px] text-muted-foreground font-mono">
                              {entry.medicine_code || '-'}
                            </p>
                          </td>
                          <td className="py-2.5 px-4 text-foreground">{entry.signa || '-'}</td>
                          <td className="py-2.5 px-4 text-foreground">{entry.signa2 || '-'}</td>
                          <td className="py-2.5 px-4 text-muted-foreground">{entry.notes || '-'}</td>
                          <td className="py-2.5 px-4 text-right font-mono">{entry.quantity}</td>
                          <td className="py-2.5 px-4 text-right font-mono">{formatCurrency(entry.unit_price)}</td>
                          <td className="py-2.5 px-4 text-right font-mono font-semibold">
                            {formatCurrency(entry.quantity * entry.unit_price)}
                          </td>
                        </tr>
                      );
                    }
                    const groupTotal = entry.components.reduce((sum, c) => sum + c.quantity * c.unit_price, 0);
                    return (
                      <Fragment key={entry.key}>
                        <tr className="bg-muted/20">
                          <td className="py-2.5 px-4">
                            <p className="font-semibold">{entry.racikan_name || 'Racikan'}</p>
                            <p className="text-[11px] text-muted-foreground">
                              {entry.racikan_type} • {entry.racikan_unit}
                            </p>
                          </td>
                          <td className="py-2.5 px-4 text-foreground">{entry.signa || '-'}</td>
                          <td className="py-2.5 px-4 text-foreground">{entry.signa2 || '-'}</td>
                          <td className="py-2.5 px-4 text-muted-foreground">{entry.notes || '-'}</td>
                          <td className="py-2.5 px-4 text-right font-mono font-medium">{entry.racikan_qty}</td>
                          <td className="py-2.5 px-4 text-right font-mono text-muted-foreground">-</td>
                          <td className="py-2.5 px-4 text-right font-mono font-semibold">{formatCurrency(groupTotal)}</td>
                        </tr>
                        {entry.components.map((comp, ci) => (
                          <tr key={`${entry.key}-c-${ci}`}>
                            <td className="py-1.5 px-4 pl-8 text-muted-foreground">
                              └ <span className="text-foreground">{comp.medicine_name}</span>
                            </td>
                            <td colSpan={3} className="py-1.5 px-4 text-muted-foreground">
                              {comp.dosage ? `Dosis: ${comp.dosage}` : '-'}
                            </td>
                            <td className="py-1.5 px-4 text-right font-mono">{comp.quantity}</td>
                            <td className="py-1.5 px-4 text-right font-mono">{formatCurrency(comp.unit_price)}</td>
                            <td className="py-1.5 px-4 text-right font-mono">{formatCurrency(comp.quantity * comp.unit_price)}</td>
                          </tr>
                        ))}
                      </Fragment>
                    );
                  })}
                </tbody>
                <tfoot className="bg-muted/30 border-t">
                  <tr>
                    <td colSpan={6} className="py-3 px-4 text-right font-semibold">Total Tagihan</td>
                    <td className="py-3 px-4 text-right font-mono font-bold text-sm">{formatCurrency(sale.total_amount)}</td>
                  </tr>
                </tfoot>
              </table>
            </div>
          </div>
        </div>
      </PageContent>

      <ConfirmDialog
        open={cancelOpen}
        onOpenChange={setCancelOpen}
        onConfirm={handleCancel}
        title="Batalkan Penjualan?"
        description={
          <>
            Transaksi <strong className="font-mono">{sale.sale_number}</strong> akan dibatalkan, stok obat dikembalikan ke ruangan, dan tagihan kasir dibatalkan.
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
