import { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Loader2, Pill, Save } from 'lucide-react';

import { PageShell, PageHeader, PageContent } from '@/components/layout/page-shell';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { useToast } from '@/hooks/use-toast';
import { setPageTitle } from '@/lib/page-title';
import { roomsApi, getPharmacyRoomMedicines } from '@/lib/api';
import { pharmacySalesApi } from '@/lib/api/pharmacy-sales';
import {
  SaleItemsTable,
  flattenEntriesToPayload,
  validateSaleEntries,
  type RoomMedicineOption,
  type SaleCartEntry,
} from './sale-items-table';

export default function ApotekSaleCreate() {
  const navigate = useNavigate();
  const { toast } = useToast();

  const [pharmacyRooms, setPharmacyRooms] = useState<Array<{ id: number; name: string; code: string }>>([]);
  const [selectedRoomId, setSelectedRoomId] = useState<string>('');
  const [roomMedicines, setRoomMedicines] = useState<any[]>([]);
  const [loadingMedicines, setLoadingMedicines] = useState(false);

  const [buyerName, setBuyerName] = useState('');
  const [buyerPhone, setBuyerPhone] = useState('');
  const [buyerAddress, setBuyerAddress] = useState('');
  const [notes, setNotes] = useState('');

  const [entries, setEntries] = useState<SaleCartEntry[]>([]);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    setPageTitle('Tambah Penjualan Apotek');
    roomsApi
      .getPharmacyRooms()
      .then((res) => {
        const list = res.data?.data || res.data || [];
        setPharmacyRooms(list);
        if (list.length > 0) {
          setSelectedRoomId(String(list[0].id));
        }
      })
      .catch(() => {
        toast({ variant: 'destructive', title: 'Error', description: 'Gagal memuat daftar ruangan apotek.' });
      });
  }, [toast]);

  useEffect(() => {
    if (!selectedRoomId) {
      setRoomMedicines([]);
      return;
    }
    setLoadingMedicines(true);
    getPharmacyRoomMedicines(Number(selectedRoomId))
      .then((res) => {
        const list = Array.isArray(res) ? res : (res as any)?.data || [];
        setRoomMedicines(list.filter((rm: any) => (rm.quantity || 0) > 0 && rm.medicine));
      })
      .catch(() => {
        setRoomMedicines([]);
      })
      .finally(() => {
        setLoadingMedicines(false);
      });
  }, [selectedRoomId]);

  const medicineOptions: RoomMedicineOption[] = useMemo(
    () =>
      roomMedicines.map((rm: any) => ({
        medicine_id: rm.medicine.id,
        medicine_name: rm.medicine.name,
        medicine_code: rm.medicine.code || '',
        unit: rm.medicine.unit || '',
        available_stock: rm.quantity || 0,
        unit_price: Number(rm.unit_price || rm.medicine.selling_price || 0),
      })),
    [roomMedicines]
  );

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedRoomId) {
      toast({ variant: 'destructive', title: 'Validasi', description: 'Pilih ruangan apotek terlebih dahulu.' });
      return;
    }
    if (!buyerName.trim()) {
      toast({ variant: 'destructive', title: 'Validasi', description: 'Nama pembeli wajib diisi.' });
      return;
    }
    const validationErr = validateSaleEntries(entries);
    if (validationErr) {
      toast({ variant: 'destructive', title: 'Validasi', description: validationErr });
      return;
    }

    setSubmitting(true);
    try {
      const res = await pharmacySalesApi.create({
        pharmacy_room_id: Number(selectedRoomId),
        buyer_name: buyerName.trim(),
        buyer_phone: buyerPhone.trim() || undefined,
        buyer_address: buyerAddress.trim() || undefined,
        notes: notes.trim() || undefined,
        items: flattenEntriesToPayload(entries),
      });
      const created = res.data?.data;
      toast({
        title: 'Berhasil',
        description: `Transaksi ${created?.sale_number || ''} berhasil disimpan, stok terpotong, dan tagihan kasir telah dibuat.`,
      });
      navigate(`/apotek/${created?.id}`);
    } catch (error: any) {
      toast({
        variant: 'destructive',
        title: 'Gagal menyimpan',
        description: error.response?.data?.error || 'Terjadi kesalahan saat menyimpan Penjualan.',
      });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <PageShell>
      <PageHeader
        title="Tambah Penjualan Apotek"
        description="Catat penjualan langsung tanpa pendaftaran pasien; otomatis memotong stok dan membuat tagihan kasir."
        icon={Pill}
        onBack={() => navigate('/apotek')}
      />

      <PageContent noPadding className="flex-none min-w-0">
        <form onSubmit={handleSubmit} className="divide-y divide-[var(--line)]">
          {/* Compact 1-Line Buyer & Room Bar */}
          <section className="bg-[var(--canvas)] p-5 space-y-4">
            <div>
              <h2 className="text-xs font-bold uppercase tracking-wider text-[var(--ink)]">
                Data Pembeli &amp; Apotek
              </h2>
              <p className="mt-0.5 text-[11px] text-[var(--ink-3)]">
                Pilih ruangan apotek sumber stok serta identitas pembeli langsung.
              </p>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-5 gap-3.5">
              <div className="space-y-1.5">
                <Label className="text-[11px] font-medium text-[var(--ink-2)]">Ruangan Apotek <span className="text-destructive">*</span></Label>
                <Select
                  value={selectedRoomId}
                  onValueChange={(val) => {
                    setSelectedRoomId(val);
                    setEntries([]);
                  }}
                >
                  <SelectTrigger className="h-8 text-xs rounded-[5px]">
                    <SelectValue placeholder="Pilih ruangan apotek" />
                  </SelectTrigger>
                  <SelectContent>
                    {pharmacyRooms.map((r) => (
                      <SelectItem key={r.id} value={String(r.id)}>
                        {r.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-1.5">
                <Label className="text-[11px] font-medium text-[var(--ink-2)]">Nama Pembeli <span className="text-destructive">*</span></Label>
                <Input
                  value={buyerName}
                  onChange={(e) => setBuyerName(e.target.value)}
                  placeholder="Nama lengkap pembeli"
                  className="h-8 text-xs rounded-[5px]"
                  required
                />
              </div>

              <div className="space-y-1.5">
                <Label className="text-[11px] font-medium text-[var(--ink-2)]">No. HP (Opsional)</Label>
                <Input
                  value={buyerPhone}
                  onChange={(e) => setBuyerPhone(e.target.value)}
                  placeholder="08xxxxxxxxxx"
                  className="h-8 text-xs rounded-[5px] font-mono"
                />
              </div>

              <div className="space-y-1.5">
                <Label className="text-[11px] font-medium text-[var(--ink-2)]">Alamat (Opsional)</Label>
                <Input
                  value={buyerAddress}
                  onChange={(e) => setBuyerAddress(e.target.value)}
                  placeholder="Alamat pembeli"
                  className="h-8 text-xs rounded-[5px]"
                />
              </div>

              <div className="space-y-1.5">
                <Label className="text-[11px] font-medium text-[var(--ink-2)]">Catatan Transaksi</Label>
                <Input
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="Catatan tambahan..."
                  className="h-8 text-xs rounded-[5px]"
                />
              </div>
            </div>
          </section>

          <section className="bg-[var(--subtle)] p-5">
            <SaleItemsTable
              entries={entries}
              onChange={setEntries}
              medicineOptions={medicineOptions}
              disabled={!selectedRoomId}
              loadingMedicines={loadingMedicines}
              onDuplicateWarning={(msg) =>
                toast({ variant: 'destructive', title: 'Obat sudah ada', description: msg })
              }
            />
          </section>

          <div className="flex items-center justify-between gap-2 bg-[var(--canvas)] px-5 py-3.5">
            <Button
              type="button"
              variant="outline"
              className="h-8 rounded-[5px] px-4 text-xs font-medium"
              onClick={() => navigate('/apotek')}
              disabled={submitting}
            >
              Batal
            </Button>
            <Button
              type="submit"
              variant="brand"
              className="h-8 rounded-[5px] px-4 text-xs font-semibold gap-1.5"
              disabled={submitting || entries.length === 0}
            >
              {submitting ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Save className="h-3.5 w-3.5" />}
              Simpan &amp; Kirim ke Kasir
            </Button>
          </div>
        </form>
      </PageContent>
    </PageShell>
  );
}
