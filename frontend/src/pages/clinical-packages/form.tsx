import { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { PageShell, PageHeader, PageContent } from '@/components/layout/page-shell';
import { Combobox } from '@/components/ui/combobox';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import { Textarea } from '@/components/ui/textarea';
import type { ClinicalPackage, ClinicalPackageInput } from '@/lib/api/clinical-packages';
import { medicinesApi, type Medicine } from '@/lib/api/medicines';
import { proceduresApi, type Procedure } from '@/lib/api/procedures';
import { useToast } from '@/hooks/use-toast';
import { Loader2, Package, RefreshCw, Save, Trash2 } from 'lucide-react';

interface ProcedureFormItem {
  procedure_id: number;
  procedure?: Procedure;
  notes: string;
}

interface MedicineFormItem {
  medicine_id: number;
  medicine?: Medicine;
  quantity: number;
  unit: string;
  signa: string;
  notes: string;
}

interface ClinicalPackageFormProps {
  title: string;
  submitLabel: string;
  initialData?: ClinicalPackage | null;
  loading?: boolean;
  saving?: boolean;
  onSubmit: (data: ClinicalPackageInput) => Promise<void>;
}

const PROCEDURE_TYPE_LABELS: Record<string, string> = {
  consultation: 'Konsultasi',
  radiology: 'Radiologi',
  laboratory: 'Laboratorium',
  medical: 'Medis',
};

const SIGNA_OPTIONS = [
  '3 x 1 Setelah Makan',
  '3 x 1 Sebelum Makan',
  '3 x 1 Bersama Makan',
  '2 x 1 Setelah Makan',
  '2 x 1 Sebelum Makan',
  '2 x 1 Pagi & Malam',
  '1 x 1 Pagi Hari Setelah Makan',
  '1 x 1 Malam Hari Setelah Makan',
  '1 x 1 Sebelum Tidur',
  '4 x 1 Setelah Makan',
  '1 x 1 Tablet Bila Perlu (PRN)',
  '3 x 1 Sendok Takar (5 ml)',
  '2 x 1 Sendok Takar (5 ml)',
  '1 x 1 Sendok Takar (5 ml)',
  '1 x 1 Tetes Pada Mata/Telinga',
  '2 x 1 Tetes Pada Mata/Telinga',
  '3 x 1 Tetes Pada Mata/Telinga',
  'Oleskan Tipis 2x Sehari (Topikal)',
  'Oleskan Tipis 3x Sehari (Topikal)',
  'Bila Perlu / Jika Demam (P.R.N)',
  'Bila Nyeri (P.R.N)',
  'Sebelum Makan',
  'Setelah Makan',
  '1x Sehari',
  '2x Sehari',
  '3x Sehari',
  'Habiskan',
].map((s) => ({ value: s, label: s }));

const generatePackageCode = () => `PKT${Date.now().toString().slice(-6)}`;

export function ClinicalPackageForm({
  title,
  submitLabel,
  initialData,
  loading = false,
  saving = false,
  onSubmit,
}: ClinicalPackageFormProps) {
  const navigate = useNavigate();
  const { toast } = useToast();

  const [code, setCode] = useState(() => (initialData?.code ? initialData.code : generatePackageCode()));
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [isActive, setIsActive] = useState(true);
  const [notes, setNotes] = useState('');

  const [procedureItems, setProcedureItems] = useState<ProcedureFormItem[]>([]);
  const [medicineItems, setMedicineItems] = useState<MedicineFormItem[]>([]);

  const [selectedProcedureId, setSelectedProcedureId] = useState('');
  const [selectedMedicineId, setSelectedMedicineId] = useState('');

  const [allProcedures, setAllProcedures] = useState<Procedure[]>([]);
  const [allMedicines, setAllMedicines] = useState<Medicine[]>([]);
  const [referenceLoading, setReferenceLoading] = useState(true);

  useEffect(() => {
    const loadReferences = async () => {
      try {
        const [proceduresRes, medicinesRes] = await Promise.all([
          proceduresApi.getAll({ is_active: true, limit: 1000 }),
          medicinesApi.getAll({ is_active: true, limit: 1000 }),
        ]);

        const procedures = proceduresRes.data.data || [];
        const medicines = medicinesRes.data.data || [];

        setAllProcedures(procedures);
        setAllMedicines(medicines);
      } catch (error) {
        console.error('Failed to load references:', error);
        toast({ variant: 'destructive', title: 'Error!', description: 'Gagal memuat master tindakan dan obat.' });
      } finally {
        setReferenceLoading(false);
      }
    };

    loadReferences();
  }, [toast]);

  useEffect(() => {
    if (initialData) {
      setCode(initialData.code || '');
      setName(initialData.name || '');
      setDescription(initialData.description || '');
      setIsActive(initialData.is_active ?? true);
      setNotes(initialData.notes || '');

      setProcedureItems(
        (initialData.procedure_items || []).map((item) => ({
          procedure_id: item.procedure_id,
          procedure: item.procedure,
          notes: item.notes || '',
        }))
      );

      setMedicineItems(
        (initialData.medicine_items || []).map((item) => {
          const signaValue =
            item.instructions ||
            item.dosage ||
            (item.frequency ? `${item.frequency} ${item.instructions || ''}`.trim() : '');

          return {
            medicine_id: item.medicine_id,
            medicine: item.medicine,
            quantity: item.quantity || 1,
            unit: item.unit || item.medicine?.unit || '',
            signa: signaValue || '',
            notes: item.notes || '',
          };
        })
      );
    } else {
      setCode(generatePackageCode());
    }
  }, [initialData]);

  const availableProcedures = useMemo(() => {
    const selectedIds = new Set(procedureItems.map((item) => item.procedure_id));
    return allProcedures.filter((item) => !selectedIds.has(item.id));
  }, [allProcedures, procedureItems]);

  const availableMedicines = useMemo(() => {
    const selectedIds = new Set(medicineItems.map((item) => item.medicine_id));
    return allMedicines.filter((item) => !selectedIds.has(item.id));
  }, [allMedicines, medicineItems]);

  const addProcedure = (procedureIdValue: string) => {
    const procedureId = Number(procedureIdValue);
    const procedure = allProcedures.find((item) => item.id === procedureId);
    if (!procedure) return;

    setProcedureItems((prev) => [
      ...prev,
      {
        procedure_id: procedure.id,
        procedure,
        notes: '',
      },
    ]);
    setSelectedProcedureId('');
  };

  const addMedicine = (medicineIdValue: string) => {
    const medicineId = Number(medicineIdValue);
    const medicine = allMedicines.find((item) => item.id === medicineId);
    if (!medicine) return;

    setMedicineItems((prev) => [
      ...prev,
      {
        medicine_id: medicine.id,
        medicine,
        quantity: 1,
        unit: medicine.unit || '',
        signa: '',
        notes: '',
      },
    ]);
    setSelectedMedicineId('');
  };

  const updateMedicineItem = (index: number, field: keyof MedicineFormItem, value: string | number) => {
    setMedicineItems((prev) =>
      prev.map((currentItem, currentIndex) =>
        currentIndex === index ? { ...currentItem, [field]: value } : currentItem
      )
    );
  };

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();

    if (!name.trim()) {
      toast({ variant: 'destructive', title: 'Error!', description: 'Nama paket tindakan wajib diisi.' });
      return;
    }

    if (procedureItems.length === 0 && medicineItems.length === 0) {
      toast({ variant: 'destructive', title: 'Error!', description: 'Tambahkan minimal satu tindakan atau obat dalam paket.' });
      return;
    }

    await onSubmit({
      code: code.trim() || undefined,
      name: name.trim(),
      description: description.trim(),
      is_active: isActive,
      notes: notes.trim(),
      procedure_items: procedureItems.map((item, index) => ({
        procedure_id: item.procedure_id,
        notes: item.notes,
        sort_order: index + 1,
      })),
      medicine_items: medicineItems.map((item, index) => ({
        medicine_id: item.medicine_id,
        quantity: Math.max(item.quantity || 1, 1),
        unit: item.unit,
        dosage: item.signa,
        frequency: item.signa,
        instructions: item.signa,
        notes: item.notes,
        sort_order: index + 1,
      })),
    });
  };

  if (loading) {
    return (
      <PageShell>
        <PageHeader title={title} description="Memuat data paket tindakan..." icon={Package} onBack={() => navigate('/clinical-packages')} />
        <PageContent noPadding className="p-8 flex items-center justify-center min-h-[220px]">
          <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
        </PageContent>
      </PageShell>
    );
  }

  return (
    <PageShell>
      <PageHeader
        title={title}
        description="Susun paket tindakan medis dan obat standar yang siap ditugaskan ke ruangan"
        icon={Package}
        onBack={() => navigate('/clinical-packages')}
        badges={
          <Badge
            variant={isActive ? 'default' : 'secondary'}
            className="rounded-none text-[10px] font-mono uppercase tracking-wider h-5 px-2"
          >
            {isActive ? 'Aktif' : 'Nonaktif'}
          </Badge>
        }
      />
      <PageContent noPadding className="flex-none">
        <form id="package-form" onSubmit={handleSubmit} className="flex flex-col min-w-0">
          <fieldset
            disabled={saving}
            className="min-w-0 divide-y divide-neutral-200 dark:divide-neutral-800 [&_input]:h-9 [&_input]:rounded-none [&_input]:text-xs [&_textarea]:rounded-none [&_textarea]:text-xs [&_[role=combobox]]:h-9 [&_[role=combobox]]:rounded-none [&_[role=combobox]]:text-xs"
          >
            {/* Bagian 1: Informasi Dasar */}
            <section className="p-4 sm:p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="border-l-2 border-neutral-900 dark:border-neutral-100 pl-2.5 text-xs font-bold uppercase tracking-wider text-neutral-900 dark:text-neutral-100">
                  Informasi Dasar
                </div>
                <div className="h-8 border border-neutral-200 dark:border-neutral-800 px-3 flex items-center gap-2.5">
                  <Label htmlFor="package_active" className="text-[11px] font-medium cursor-pointer">
                    Status Aktif
                  </Label>
                  <Switch id="package_active" checked={isActive} onCheckedChange={setIsActive} />
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="space-y-1.5">
                  <Label htmlFor="code" className="text-[11px] font-medium text-muted-foreground">
                    Kode Paket Tindakan <span className="text-destructive">*</span>
                  </Label>
                  <div className="flex items-stretch">
                    <Input
                      id="code"
                      value={code}
                      onChange={(event) => setCode(event.target.value)}
                      placeholder="Contoh: PKT123456"
                      required
                      className="flex-1 font-mono"
                    />
                    <Button
                      type="button"
                      variant="outline"
                      size="icon"
                      onClick={() => setCode(generatePackageCode())}
                      title="Generate Kode Otomatis"
                      className="h-9 w-9 rounded-none border-l-0 shrink-0 shadow-none"
                    >
                      <RefreshCw className="h-3.5 w-3.5" />
                    </Button>
                  </div>
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="name" className="text-[11px] font-medium text-muted-foreground">
                    Nama Paket Tindakan <span className="text-destructive">*</span>
                  </Label>
                  <Input
                    id="name"
                    value={name}
                    onChange={(event) => setName(event.target.value)}
                    placeholder="Contoh: Paket UGD Trauma Ringan"
                    required
                  />
                </div>
                <div className="space-y-1.5 md:col-span-2">
                  <Label htmlFor="description" className="text-[11px] font-medium text-muted-foreground">
                    Deskripsi
                  </Label>
                  <Textarea
                    id="description"
                    value={description}
                    onChange={(event) => setDescription(event.target.value)}
                    rows={2}
                    placeholder="Jelaskan kondisi atau alur penggunaan paket tindakan ini..."
                  />
                </div>
              </div>
            </section>

            {/* Bagian 2: Daftar Tindakan */}
            <section className="p-4 sm:p-5 space-y-4 min-w-0">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="border-l-2 border-neutral-900 dark:border-neutral-100 pl-2.5">
                  <h3 className="text-xs font-bold uppercase tracking-wider text-neutral-900 dark:text-neutral-100">
                    Daftar Tindakan Medis
                  </h3>
                  <p className="text-[11px] text-muted-foreground mt-0.5">
                    Tindakan dari master yang otomatis ditambahkan ketika paket dipilih
                  </p>
                </div>
                <span className="border border-neutral-200 dark:border-neutral-800 bg-neutral-50 dark:bg-neutral-900 px-2.5 py-0.5 text-[11px] font-mono text-muted-foreground">
                  {procedureItems.length} tindakan
                </span>
              </div>

              <div className="space-y-1.5">
                <Label className="text-[11px] font-medium text-muted-foreground">Pilih &amp; Tambah Tindakan</Label>
                <Combobox
                  options={availableProcedures.map((procedure) => ({
                    value: String(procedure.id),
                    label: procedure.name,
                  }))}
                  value={selectedProcedureId}
                  onValueChange={(value) => {
                    setSelectedProcedureId(value);
                    if (value) addProcedure(value);
                  }}
                  placeholder={referenceLoading ? 'Memuat master tindakan...' : 'Ketik atau pilih tindakan medis...'}
                  searchPlaceholder="Ketik nama tindakan..."
                  emptyText="Tidak ada tindakan tersedia"
                  loading={referenceLoading}
                />
              </div>

              <div className="border border-neutral-200 dark:border-neutral-800 w-full max-w-full overflow-x-auto">
                <table className="w-full text-xs">
                  <thead>
                    <tr className="bg-neutral-50 dark:bg-neutral-900 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground border-b border-neutral-200 dark:border-neutral-800">
                      <th className="w-12 px-3 py-2 text-center">No</th>
                      <th className="px-3 py-2 text-left">Nama Tindakan</th>
                      <th className="w-28 px-3 py-2 text-left">Jenis</th>
                      <th className="px-3 py-2 text-left">Catatan Tindakan</th>
                      <th className="w-14 px-3 py-2 text-center">Aksi</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-neutral-200 dark:divide-neutral-800">
                    {procedureItems.length === 0 ? (
                      <tr>
                        <td colSpan={5} className="text-center py-8 text-xs text-muted-foreground">
                          Belum ada tindakan di paket ini. Pilih tindakan dari pencarian di atas.
                        </td>
                      </tr>
                    ) : (
                      procedureItems.map((item, index) => (
                        <tr key={`${item.procedure_id}-${index}`} className="hover:bg-neutral-50/40 dark:hover:bg-neutral-900/20">
                          <td className="px-3 py-2 text-center font-mono text-muted-foreground">{index + 1}</td>
                          <td className="px-3 py-2">
                            <p className="font-medium text-foreground">{item.procedure?.name || `Tindakan #${item.procedure_id}`}</p>
                            {item.procedure?.description && (
                              <p className="text-[11px] text-muted-foreground line-clamp-1 mt-0.5">{item.procedure.description}</p>
                            )}
                          </td>
                          <td className="px-3 py-2 whitespace-nowrap">
                            <Badge variant="outline" className="rounded-none text-[10px] h-5 px-1.5">
                              {PROCEDURE_TYPE_LABELS[item.procedure?.procedure_type || ''] || 'Tindakan'}
                            </Badge>
                          </td>
                          <td className="px-3 py-2">
                            <Input
                              value={item.notes}
                              onChange={(event) =>
                                setProcedureItems((prev) =>
                                  prev.map((currentItem, currentIndex) =>
                                    currentIndex === index ? { ...currentItem, notes: event.target.value } : currentItem
                                  )
                                )
                              }
                              placeholder="Catatan/instruksi khusus tindakan..."
                              className="!h-8 text-xs"
                            />
                          </td>
                          <td className="px-3 py-2 text-center">
                            <Button
                              type="button"
                              variant="ghost"
                              size="icon"
                              className="h-7 w-7 rounded-none text-destructive hover:text-destructive hover:bg-destructive/10"
                              onClick={() => setProcedureItems((prev) => prev.filter((_, currentIndex) => currentIndex !== index))}
                              title="Hapus tindakan"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </Button>
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </section>

            {/* Bagian 3: Daftar Obat & BHP */}
            <section className="p-4 sm:p-5 space-y-4 min-w-0">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="border-l-2 border-neutral-900 dark:border-neutral-100 pl-2.5">
                  <h3 className="text-xs font-bold uppercase tracking-wider text-neutral-900 dark:text-neutral-100">
                    Daftar Obat &amp; BHP
                  </h3>
                  <p className="text-[11px] text-muted-foreground mt-0.5">
                    Obat standar yang otomatis dibuatkan order resep ke farmasi saat paket dipilih
                  </p>
                </div>
                <span className="border border-neutral-200 dark:border-neutral-800 bg-neutral-50 dark:bg-neutral-900 px-2.5 py-0.5 text-[11px] font-mono text-muted-foreground">
                  {medicineItems.length} obat
                </span>
              </div>

              <div className="space-y-1.5">
                <Label className="text-[11px] font-medium text-muted-foreground">Pilih &amp; Tambah Obat / BHP</Label>
                <Combobox
                  options={availableMedicines.map((medicine) => ({
                    value: String(medicine.id),
                    label: medicine.name,
                  }))}
                  value={selectedMedicineId}
                  onValueChange={(value) => {
                    setSelectedMedicineId(value);
                    if (value) addMedicine(value);
                  }}
                  placeholder={referenceLoading ? 'Memuat master obat...' : 'Ketik atau pilih obat / BHP...'}
                  searchPlaceholder="Ketik nama obat..."
                  emptyText="Tidak ada obat tersedia"
                  loading={referenceLoading}
                />
              </div>

              <div className="border border-neutral-200 dark:border-neutral-800 w-full max-w-full overflow-x-auto">
                <table className="w-full text-xs">
                  <thead>
                    <tr className="bg-neutral-50 dark:bg-neutral-900 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground border-b border-neutral-200 dark:border-neutral-800">
                      <th className="w-10 px-2.5 py-2 text-center">No</th>
                      <th className="px-3 py-2 text-left">Nama Obat</th>
                      <th className="w-20 px-2 py-2 text-left">Jumlah</th>
                      <th className="w-24 px-2 py-2 text-left">Satuan</th>
                      <th className="w-56 px-2 py-2 text-left">Signa (Aturan Pakai)</th>
                      <th className="px-2 py-2 text-left">Catatan</th>
                      <th className="w-12 px-2 py-2 text-center">Aksi</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-neutral-200 dark:divide-neutral-800">
                    {medicineItems.length === 0 ? (
                      <tr>
                        <td colSpan={7} className="text-center py-8 text-xs text-muted-foreground">
                          Belum ada obat di paket ini. (Opsional) Pilih obat dari pencarian di atas jika paket menyertakan resep/obat.
                        </td>
                      </tr>
                    ) : (
                      medicineItems.map((item, index) => (
                        <tr key={`${item.medicine_id}-${index}`} className="hover:bg-neutral-50/40 dark:hover:bg-neutral-900/20">
                          <td className="px-2.5 py-2 text-center font-mono text-muted-foreground">{index + 1}</td>
                          <td className="px-3 py-2">
                            <p className="font-medium text-foreground">{item.medicine?.name || `Obat #${item.medicine_id}`}</p>
                            {item.medicine?.dosage && (
                              <p className="text-[11px] text-muted-foreground">{item.medicine.dosage}</p>
                            )}
                          </td>
                          <td className="px-2 py-2">
                            <Input
                              type="number"
                              min="1"
                              value={item.quantity}
                              onChange={(event) =>
                                updateMedicineItem(index, 'quantity', Math.max(Number(event.target.value) || 1, 1))
                              }
                              className="!h-8 text-xs font-mono"
                            />
                          </td>
                          <td className="px-2 py-2">
                            <Input
                              value={item.unit}
                              onChange={(event) => updateMedicineItem(index, 'unit', event.target.value)}
                              placeholder="tablet/vial"
                              className="!h-8 text-xs"
                            />
                          </td>
                          <td className="px-2 py-2">
                            <Combobox
                              allowCustomValue
                              options={SIGNA_OPTIONS}
                              value={item.signa}
                              onValueChange={(value) => updateMedicineItem(index, 'signa', value)}
                              placeholder="Pilih atau ketik signa"
                              searchPlaceholder="Cari atau ketik signa..."
                              emptyText="Tekan enter untuk menggunakan signa ini"
                              className="!h-8 text-xs w-full"
                            />
                          </td>
                          <td className="px-2 py-2">
                            <Input
                              value={item.notes}
                              onChange={(event) => updateMedicineItem(index, 'notes', event.target.value)}
                              placeholder="Catatan tambahan..."
                              className="!h-8 text-xs"
                            />
                          </td>
                          <td className="px-2 py-2 text-center">
                            <Button
                              type="button"
                              variant="ghost"
                              size="icon"
                              className="h-7 w-7 rounded-none text-destructive hover:text-destructive hover:bg-destructive/10"
                              onClick={() => setMedicineItems((prev) => prev.filter((_, currentIndex) => currentIndex !== index))}
                              title="Hapus obat"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </Button>
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </section>

            {/* Bagian 4: Catatan Tambahan */}
            <section className="p-4 sm:p-5 space-y-3">
              <div className="border-l-2 border-neutral-900 dark:border-neutral-100 pl-2.5 text-xs font-bold uppercase tracking-wider text-neutral-900 dark:text-neutral-100">
                Catatan Tambahan
              </div>
              <Textarea
                value={notes}
                onChange={(event) => setNotes(event.target.value)}
                rows={2}
                placeholder="Catatan atau petunjuk operasional paket tindakan ini..."
              />
            </section>
          </fieldset>

          {/* Action Footer */}
          <div className="px-4 sm:px-5 py-3 bg-neutral-50/60 dark:bg-neutral-900/40 border-t border-neutral-200 dark:border-neutral-800 flex items-center justify-end gap-2">
            <Button
              variant="outline"
              type="button"
              onClick={() => navigate('/clinical-packages')}
              className="rounded-none h-8 px-4 text-xs font-medium shadow-none"
            >
              Batal
            </Button>
            <Button
              type="submit"
              disabled={saving}
              className="bg-neutral-900 text-white dark:bg-white dark:text-neutral-900 hover:bg-neutral-800 dark:hover:bg-neutral-200 rounded-none h-8 px-4 text-xs font-semibold shadow-none gap-1.5"
            >
              {saving ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Save className="h-3.5 w-3.5" />}
              {submitLabel}
            </Button>
          </div>
        </form>
      </PageContent>
    </PageShell>
  );
}