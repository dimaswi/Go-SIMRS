import { useState, useEffect } from 'react';
import { Button } from '@/components/ui/button';
import { Banknote, AlertCircle, StopCircle, RefreshCw } from 'lucide-react';
import { cashierShiftApi } from '@/lib/api/cashier-shifts';
import type { CashierShift } from '@/lib/api/cashier-shifts';
import { useToast } from '@/hooks/use-toast';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { useAuthStore } from '@/lib/store';
import { usePermission } from '@/hooks/usePermission';

export function CashierShiftWidget() {
  const { user } = useAuthStore();
  const { toast } = useToast();
  const { hasAnyPermission, hasPermission } = usePermission();

  const [shift, setShift] = useState<CashierShift | null>(null);
  const [loading, setLoading] = useState(true);

  const [openModalOpen, setOpenModalOpen] = useState(false);
  const [closeModalOpen, setCloseModalOpen] = useState(false);

  const [openingBalance, setOpeningBalance] = useState(0);
  const [actualBalance, setActualBalance] = useState(0);
  const [notes, setNotes] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const canSeeShiftWidget = hasAnyPermission([
    'cashier_shifts.view',
    'cashier_shifts.open',
    'cashier_shifts.close',
  ]);
  const canViewShift = hasPermission('cashier_shifts.view');
  const canOpenShift = hasPermission('cashier_shifts.open');
  const canCloseShift = hasPermission('cashier_shifts.close');

  const fetchShift = async () => {
    if (!canViewShift) {
      setShift(null);
      setLoading(false);
      return;
    }

    try {
      setLoading(true);
      const current = await cashierShiftApi.getCurrent();
      setShift(current);
    } catch (error: any) {
      console.error('Failed to fetch shift:', error);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (user?.id && canSeeShiftWidget) {
      fetchShift();
    } else {
      setShift(null);
      setLoading(false);
    }
  }, [user?.id, canSeeShiftWidget, canViewShift]);

  if (!user || !canSeeShiftWidget) return null;

  const handleOpenShift = async () => {
    if (!canOpenShift) {
      toast({
        variant: 'destructive',
        title: 'Akses Ditolak',
        description: 'Anda tidak memiliki permission untuk membuka shift kasir.',
      });
      return;
    }

    try {
      setSubmitting(true);
      const newShift = await cashierShiftApi.openShift({
        opening_balance: openingBalance,
        notes: notes,
      });
      setShift(newShift);
      toast({ title: 'Shift Dibuka', description: 'Anda telah berhasil membuka shift kasir.' });
      setOpenModalOpen(false);
      setOpeningBalance(0);
      setNotes('');
    } catch (error: any) {
      toast({
        variant: 'destructive',
        title: 'Gagal',
        description: error.response?.data?.error || 'Gagal membuka shift kasir',
      });
    } finally {
      setSubmitting(false);
    }
  };

  const handleCloseShift = async () => {
    if (!canCloseShift) {
      toast({
        variant: 'destructive',
        title: 'Akses Ditolak',
        description: 'Anda tidak memiliki permission untuk menutup shift kasir.',
      });
      return;
    }

    try {
      setSubmitting(true);
      await cashierShiftApi.closeShift({
        actual_balance: actualBalance,
        notes: notes,
      });
      setShift(null);
      toast({ title: 'Shift Ditutup', description: 'Anda telah berhasil menutup shift kasir.' });
      setCloseModalOpen(false);
      setActualBalance(0);
      setNotes('');
    } catch (error: any) {
      toast({
        variant: 'destructive',
        title: 'Gagal',
        description: error.response?.data?.error || 'Gagal menutup shift kasir',
      });
    } finally {
      setSubmitting(false);
    }
  };

  const formatCurrency = (val: number) => {
    return new Intl.NumberFormat('id-ID', {
      style: 'currency',
      currency: 'IDR',
      minimumFractionDigits: 0,
    }).format(val);
  };

  return (
    <>
      <Button
        variant={shift ? 'outline' : 'destructive'}
        size="sm"
        className={`h-8 gap-1.5 rounded-full px-3 text-xs font-semibold ${
          shift
            ? 'border-emerald-500 text-emerald-700 bg-emerald-50 hover:bg-emerald-100 hover:text-emerald-800'
            : ''
        }`}
        onClick={() => (shift ? setCloseModalOpen(true) : setOpenModalOpen(true))}
        disabled={loading || (!shift && !canOpenShift) || (!!shift && !canCloseShift)}
      >
        {loading ? (
          <RefreshCw className="h-3.5 w-3.5 animate-spin" />
        ) : shift ? (
          <>
            <div className="h-2 w-2 rounded-full bg-emerald-500 animate-pulse" />
            Shift Aktif
          </>
        ) : (
          <>
            <AlertCircle className="h-3.5 w-3.5" />
            Buka Shift
          </>
        )}
      </Button>

      {/* MODAL BUKA SHIFT */}
      <Dialog
        open={openModalOpen}
        onOpenChange={(open) => {
          if (open) {
            setOpeningBalance(0);
            setNotes('');
          }
          setOpenModalOpen(open);
        }}
      >
        <DialogContent className="sm:max-w-[440px] p-0 gap-0 overflow-hidden bg-[var(--canvas)] border-[var(--line-strong)]">
          <DialogHeader className="bg-[var(--subtle)] border-b border-[var(--line)] px-5 py-3.5">
            <DialogTitle className="text-[14px] font-bold text-[var(--ink)]">
              Buka Shift Kasir
            </DialogTitle>
            <DialogDescription className="text-[12px] text-[var(--ink-2)]">
              Masukkan saldo modal awal tunai di laci kasir untuk memulai shift transaksi.
            </DialogDescription>
          </DialogHeader>

          <div className="px-5 py-4 space-y-4">
            <div className="space-y-1.5">
              <Label
                htmlFor="opening-balance"
                className="text-[11px] font-semibold uppercase tracking-[0.04em] text-[var(--ink-3)]"
              >
                Modal Awal (Tunai di Laci Kasir)
              </Label>
              <div className="flex items-center rounded-[5px] border border-[var(--line)] bg-[var(--canvas)] overflow-hidden focus-within:border-[var(--wa)] transition-colors">
                <span className="h-9 px-3 flex items-center bg-[var(--subtle)] border-r border-[var(--line)] text-[12px] font-semibold text-[var(--ink-2)] select-none">
                  Rp
                </span>
                <Input
                  id="opening-balance"
                  type="number"
                  min={0}
                  className="h-9 border-0 rounded-none font-mono text-[13px] bg-transparent focus-visible:ring-0 focus-visible:ring-offset-0"
                  value={openingBalance || ''}
                  onChange={(e) => setOpeningBalance(Math.max(0, parseFloat(e.target.value) || 0))}
                  placeholder="0"
                />
              </div>
              <p className="text-[11.5px] font-mono text-[var(--ink-3)]">
                {formatCurrency(openingBalance)}
              </p>
            </div>

            <div className="space-y-1.5">
              <Label
                htmlFor="opening-notes"
                className="text-[11px] font-semibold uppercase tracking-[0.04em] text-[var(--ink-3)]"
              >
                Catatan Tambahan (Opsional)
              </Label>
              <Textarea
                id="opening-notes"
                placeholder="Misal: Kondisi laci kasir atau catatan serah terima..."
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                rows={3}
                className="text-[12.5px] rounded-[5px] resize-none"
              />
            </div>
          </div>

          <DialogFooter className="bg-[var(--subtle)] border-t border-[var(--line)] px-5 py-3 flex items-center justify-end gap-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="h-8 px-3 text-[12px] rounded-[5px]"
              onClick={() => setOpenModalOpen(false)}
              disabled={submitting}
            >
              Batal
            </Button>
            <Button
              type="button"
              variant="brand"
              size="sm"
              className="h-8 px-3.5 text-[12px] rounded-[5px]"
              onClick={handleOpenShift}
              disabled={submitting || !canOpenShift}
            >
              {submitting ? (
                <RefreshCw className="mr-1.5 h-3.5 w-3.5 animate-spin" />
              ) : (
                <Banknote className="mr-1.5 h-3.5 w-3.5" />
              )}
              <span>Buka Transaksi</span>
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* MODAL TUTUP SHIFT */}
      <Dialog
        open={closeModalOpen}
        onOpenChange={(open) => {
          if (open && shift) {
            setActualBalance(0);
            setNotes('');
          }
          setCloseModalOpen(open);
        }}
      >
        <DialogContent className="sm:max-w-[440px] p-0 gap-0 overflow-hidden bg-[var(--canvas)] border-[var(--line-strong)]">
          <DialogHeader className="bg-[var(--subtle)] border-b border-[var(--line)] px-5 py-3.5">
            <DialogTitle className="text-[14px] font-bold text-[var(--ink)]">
              Tutup Shift Kasir
            </DialogTitle>
            <DialogDescription className="text-[12px] text-[var(--ink-2)]">
              Hitung uang fisik aktual di laci kasir lalu masukkan totalnya sebelum mengakhiri shift.
            </DialogDescription>
          </DialogHeader>

          <div className="px-5 py-4 space-y-4">
            <div className="rounded-[6px] border border-[var(--line)] bg-[var(--subtle)] divide-y divide-[var(--line)] text-[12px]">
              <div className="flex items-center justify-between px-3 py-2">
                <span className="text-[var(--ink-3)]">Waktu Buka</span>
                <span className="font-mono font-medium text-[var(--ink)]">
                  {shift ? new Date(shift.start_time).toLocaleString('id-ID') : '-'}
                </span>
              </div>
              <div className="flex items-center justify-between px-3 py-2">
                <span className="text-[var(--ink-3)]">Modal Awal</span>
                <span className="font-mono font-semibold text-[var(--ink)]">
                  {shift ? formatCurrency(shift.opening_balance) : '-'}
                </span>
              </div>
            </div>

            <div className="space-y-1.5">
              <Label
                htmlFor="actual-balance"
                className="text-[11px] font-semibold uppercase tracking-[0.04em] text-[var(--ink-3)]"
              >
                Uang Fisik Aktual (Hitungan Kasir)
              </Label>
              <div className="flex items-center rounded-[5px] border border-[var(--line)] bg-[var(--canvas)] overflow-hidden focus-within:border-[var(--wa)] transition-colors">
                <span className="h-9 px-3 flex items-center bg-[var(--subtle)] border-r border-[var(--line)] text-[12px] font-semibold text-[var(--ink-2)] select-none">
                  Rp
                </span>
                <Input
                  id="actual-balance"
                  type="number"
                  min={0}
                  className="h-9 border-0 rounded-none font-mono text-[13px] bg-transparent focus-visible:ring-0 focus-visible:ring-offset-0"
                  value={actualBalance || ''}
                  onChange={(e) => setActualBalance(Math.max(0, parseFloat(e.target.value) || 0))}
                  placeholder="0"
                />
              </div>
              <p className="text-[11.5px] font-mono text-[var(--ink-3)]">
                {formatCurrency(actualBalance)}
              </p>
            </div>

            <div className="space-y-1.5">
              <Label
                htmlFor="closing-notes"
                className="text-[11px] font-semibold uppercase tracking-[0.04em] text-[var(--ink-3)]"
              >
                Catatan Penutupan (Opsional)
              </Label>
              <Textarea
                id="closing-notes"
                placeholder="Tambahkan keterangan jika ada selisih uang atau kendala lainnya..."
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                rows={3}
                className="text-[12.5px] rounded-[5px] resize-none"
              />
            </div>
          </div>

          <DialogFooter className="bg-[var(--subtle)] border-t border-[var(--line)] px-5 py-3 flex items-center justify-end gap-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="h-8 px-3 text-[12px] rounded-[5px]"
              onClick={() => setCloseModalOpen(false)}
              disabled={submitting}
            >
              Batal
            </Button>
            <Button
              type="button"
              variant="destructive"
              size="sm"
              className="h-8 px-3.5 text-[12px] rounded-[5px]"
              onClick={handleCloseShift}
              disabled={submitting || !canCloseShift}
            >
              {submitting ? (
                <RefreshCw className="mr-1.5 h-3.5 w-3.5 animate-spin" />
              ) : (
                <StopCircle className="mr-1.5 h-3.5 w-3.5" />
              )}
              <span>Tutup Shift</span>
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
