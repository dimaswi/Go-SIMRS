import { useState, useEffect, useCallback, useMemo, Fragment } from 'react';
import { useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { PageShell, PageHeader, PageContent } from '@/components/layout/page-shell';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { useBreadcrumb } from '@/contexts/breadcrumb-context';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
} from '@/components/ui/sheet';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Separator } from '@/components/ui/separator';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { billingApi, visitsApi, printApi, type Billing, type BillingPayment, type CreatePaymentRequest } from '@/lib/api';
import { proceduresApi, type Procedure } from '@/lib/api/procedures';
import { Combobox } from '@/components/ui/combobox';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { usePermission } from '@/hooks/usePermission';
import { useToast } from '@/hooks/use-toast';
import { setPageTitle } from '@/lib/page-title';
import { DataTable } from '@/components/ui/data-table';
import type { ColumnDef } from '@tanstack/react-table';
import { cashierShiftApi } from '@/lib/api/cashier-shifts';
import { useAuthStore } from '@/lib/store';
import {
  Loader2,
  Receipt,
  CheckCircle,
  XCircle,
  RefreshCw,
  CreditCard,
  Printer,
  Percent,
  Plus,
  Shield,
  Heart,
  Banknote,
  User,
  MapPin,
  Stethoscope,
  Building2,
  Smartphone,
  Clock,
  AlertCircle,
  CircleDollarSign,
  BadgeCheck,
  FileText,
  Hash,
  Volume2,
  Trash2,
  Calendar,
} from 'lucide-react';
import { queueSharedAnnouncement } from '@/lib/shared-queue-announcer';
import { spellQueueNumberForSpeech } from '@/components/queue-display/display-media-panel';
import { format, parseISO } from 'date-fns';
import { id } from 'date-fns/locale';
import { formatPatientName } from '@/lib/print-utils';

interface VisitDetail {
  id: number;
  visit_number: string;
  registration_id: number;
  room_id: number;
  doctor_id?: number;
  visit_type: string;
  status: string;
  start_time?: string;
  end_time?: string;
  doctor?: {
    id: number;
    nama_lengkap: string;
    tipe_karyawan?: string;
    spesialisasi?: string;
  };
  registration?: {
    id: number;
    registration_number: string;
    registration_type: string;
    payment_method: string;
    patient_class?: string;
    bpjs_number?: string;
    insurance_name?: string;
    insurance_number?: string;
    queue?: {
      id: number;
      queue_number: string;
    };
    patient?: {
      id: number;
      no_rm: string;
      nama_lengkap: string;
      jenis_kelamin: string;
      tanggal_lahir?: string;
      alamat?: string;
      no_hp?: string;
      no_telepon?: string;
    };
  };
  room_queue?: {
    id: number;
    queue_number: string;
  };
  room?: {
    id: number;
    code: string;
    name: string;
  };
}

export default function BillingShow() {
  const { id: visitId } = useParams<{ id: string }>();
  const [searchParams] = useSearchParams();
  const isOtcBilling = searchParams.get('type') === 'otc';
  const navigate = useNavigate();
  const { toast } = useToast();
  const { hasPermission } = usePermission();
  const { user } = useAuthStore();

  // Visit state
  const [visit, setVisit] = useState<VisitDetail | null>(null);
  const [loadingVisit, setLoadingVisit] = useState(true);

  // All visits for this registration (for billing detail)
  const [allVisits, setAllVisits] = useState<VisitDetail[]>([]);

  // Billing state
  const [billing, setBilling] = useState<Billing | null>(null);
  const [payments, setPayments] = useState<BillingPayment[]>([]);
  const [loadingBilling, setLoadingBilling] = useState(false);
  const [generating, setGenerating] = useState(false);
  const [regenerating, setRegenerating] = useState(false);
  const [finalizing, setFinalizing] = useState(false);
  const [cancelling, setCancelling] = useState(false);
  const [printing, setPrinting] = useState(false);
  const [callingCashier, setCallingCashier] = useState(false);

  // Dialogs
  const [discountDialogOpen, setDiscountDialogOpen] = useState(false);
  const [adjustDialogOpen, setAdjustDialogOpen] = useState(false);
  const [cancelDialogOpen, setCancelDialogOpen] = useState(false);
  const [cancelReason, setCancelReason] = useState('');
  const [voidPaymentDialogOpen, setVoidPaymentDialogOpen] = useState(false);
  const [selectedPaymentId, setSelectedPaymentId] = useState<number | null>(null);
  const [voidReason, setVoidReason] = useState('');
  const [voidingPayment, setVoidingPayment] = useState(false);
  const [visitsDialogOpen, setVisitsDialogOpen] = useState(false);
  const [paymentHistoryDialogOpen, setPaymentHistoryDialogOpen] = useState(false);

  // Payment modal state
  const [paymentDialogOpen, setPaymentDialogOpen] = useState(false);
  const [paymentMethod, setPaymentMethod] = useState('cash');
  const [paymentAmount, setPaymentAmount] = useState(0);
  const [receivedAmount, setReceivedAmount] = useState(0);
  const [paymentNotes, setPaymentNotes] = useState('');
  const [referenceNumber, setReferenceNumber] = useState('');
  const [bankName, setBankName] = useState('');
  const [_cardNumber, setCardNumber] = useState('');
  const [bpjsNumber, setBpjsNumber] = useState('');
  const [bpjsClaimCode, setBpjsClaimCode] = useState('');
  const [insuranceName, setInsuranceName] = useState('');
  const [insuranceNumber, setInsuranceNumber] = useState('');
  const [insuranceClaimCode, setInsuranceClaimCode] = useState('');
  const [submittingPayment, setSubmittingPayment] = useState(false);

  // Form values
  const [discountAmount, setDiscountAmount] = useState(0);
  const [discountReason, setDiscountReason] = useState('');
  const [adjustAmount, setAdjustAmount] = useState(0);
  const [adjustReason, setAdjustReason] = useState('');

  // Add item / cashier charge modal state
  const [addItemDialogOpen, setAddItemDialogOpen] = useState(false);
  const [addItemMode, setAddItemMode] = useState<'procedure' | 'manual'>('manual');
  const [proceduresList, setProceduresList] = useState<Procedure[]>([]);
  const [selectedProcedureId, setSelectedProcedureId] = useState<string>('');
  const [manualItemType, setManualItemType] = useState<'procedure' | 'other'>('other');
  const [manualDescription, setManualDescription] = useState('');
  const [manualQuantity, setManualQuantity] = useState(1);
  const [manualUnit, setManualUnit] = useState('kali');
  const [manualUnitPrice, setManualUnitPrice] = useState(0);
  const [itemPayerType, setItemPayerType] = useState<'inherit' | 'self_pay'>('inherit');
  const [savingItem, setSavingItem] = useState(false);
  const [deleteItemTarget, setDeleteItemTarget] = useState<any | null>(null);

  // Breadcrumb: show patient name
  const { setOverride } = useBreadcrumb();
  useEffect(() => {
    const name = visit?.registration?.patient?.nama_lengkap;
    if (name) {
      setOverride({ extraSegments: [{ label: name }] });
    }
    return () => setOverride(null);
  }, [visit, setOverride]);

  const loadVisit = useCallback(async () => {
    if (!visitId) return;
    if (isOtcBilling) {
      setVisit(null);
      setLoadingVisit(false);
      return;
    }
    try {
      const response = await visitsApi.getById(parseInt(visitId));
      setVisit(response.data);
    } catch {
      toast({
        variant: 'destructive',
        title: 'Error',
        description: 'Gagal memuat data kunjungan.',
      });
      navigate('/billing');
    } finally {
      setLoadingVisit(false);
    }
  }, [visitId, isOtcBilling, toast, navigate]);

  const loadBilling = useCallback(async () => {
    if (!visitId) return;
    setLoadingBilling(true);
    try {
      if (isOtcBilling) {
        const response = await billingApi.getById(parseInt(visitId));
        if (response.data) {
          const billingData = response.data;
          setBilling(billingData);
          setAllVisits([]);
          setDiscountAmount(billingData.discount_amount || 0);
          setDiscountReason(billingData.discount_reason || '');
          setAdjustAmount(billingData.adjust_amount || 0);
          setAdjustReason(billingData.adjust_reason || '');

          const paymentsResponse = await billingApi.getPayments(billingData.id);
          setPayments(paymentsResponse.data || []);
        }
      } else {
        const response = await billingApi.getByVisitId(parseInt(visitId));
        if (response.data) {
          const { billing: billingData, visits } = response.data;
          setBilling(billingData);
          setAllVisits(visits || []);
          setDiscountAmount(billingData.discount_amount || 0);
          setDiscountReason(billingData.discount_reason || '');
          setAdjustAmount(billingData.adjust_amount || 0);
          setAdjustReason(billingData.adjust_reason || '');

          const paymentsResponse = await billingApi.getPayments(billingData.id);
          setPayments(paymentsResponse.data || []);
        }
      }
    } catch {
      setBilling(null);
      setAllVisits([]);
    } finally {
      setLoadingBilling(false);
    }
  }, [visitId, isOtcBilling]);

  useEffect(() => {
    setPageTitle('Detail Tagihan');
    loadVisit();
    loadBilling();
  }, [loadVisit, loadBilling]);

  const formatCurrency = (value: number) => {
    return new Intl.NumberFormat('id-ID', {
      style: 'currency',
      currency: 'IDR',
      minimumFractionDigits: 0,
    }).format(value);
  };

  const formatDateTime = (dateString?: string) => {
    if (!dateString) return '-';
    try {
      return format(parseISO(dateString), 'dd MMM yyyy HH:mm', { locale: id });
    } catch {
      return '-';
    }
  };

  const calculateAge = (birthDate?: string) => {
    if (!birthDate) return '-';
    try {
      const birth = parseISO(birthDate);
      const today = new Date();
      let age = today.getFullYear() - birth.getFullYear();
      const monthDiff = today.getMonth() - birth.getMonth();
      if (monthDiff < 0 || (monthDiff === 0 && today.getDate() < birth.getDate())) age--;
      return `${age} thn`;
    } catch {
      return '-';
    }
  };

  // Billing items grouped by visit
  const billingItems = billing?.items || [];

  const isMainPayerBPJSOrInsurance = billing?.payment_method === 'bpjs' || billing?.payment_method === 'insurance';

  const isItemSelfPay = useCallback((item: any) => {
    if (item?.payer_type === 'self_pay') return true;
    if (item?.payer_type === 'bpjs' || item?.payer_type === 'insurance') return false;
    return !isMainPayerBPJSOrInsurance;
  }, [isMainPayerBPJSOrInsurance]);

  const { selfPayTotal, coveredTotal, selfPayRemaining } = useMemo(() => {
    let selfTotal = 0;
    let covTotal = 0;
    for (const item of billingItems) {
      if (isItemSelfPay(item)) {
        selfTotal += Number(item.subtotal || 0);
      } else {
        covTotal += Number(item.subtotal || 0);
      }
    }
    let paidNonInsurer = 0;
    for (const p of payments) {
      if (p.status === 'completed' && p.payment_method !== 'bpjs' && p.payment_method !== 'insurance') {
        paidNonInsurer += Number(p.amount || 0);
      }
    }
    const selfPaid = Math.min(selfTotal, paidNonInsurer);
    const selfRem = Math.max(0, selfTotal - selfPaid);
    return {
      selfPayTotal: selfTotal,
      coveredTotal: covTotal,
      selfPayPaid: selfPaid,
      selfPayRemaining: selfRem,
    };
  }, [billingItems, payments, isItemSelfPay]);

  const itemTypeLabel = (type: string) => {
    const labels: Record<string, string> = {
      registration: 'Pendaftaran', procedure: 'Tindakan', radiology: 'Radiologi',
      laboratory: 'Laboratorium', consultation: 'Konsultasi', medicine: 'Obat',
      room: 'Biaya Kamar', other: 'Lainnya',
    };
    return labels[type] || type;
  };

  const itemTypeOrder: Record<string, number> = {
    registration: 1,
    consultation: 2,
    laboratory: 3,
    radiology: 4,
    procedure: 5,
    medicine: 6,
    room_charge: 7,
    room: 7,
    other: 99,
  };

  // Group items by source_visit_id, with cashier_manual items always at the very bottom
  const itemsByVisit = useMemo(() => {
    const visitMap = new Map<number | string, { visit: any; items: any[]; total: number; isCashierManual?: boolean }>();
    const manualItems: any[] = [];
    let manualTotal = 0;

    for (const item of billingItems) {
      if (item.reference_type === 'cashier_manual') {
        manualItems.push(item);
        manualTotal += item.subtotal || 0;
        continue;
      }
      const vid = item.source_visit_id || 'unknown';
      if (!visitMap.has(vid)) {
        const matchedVisit = item.source_visit
          ? item.source_visit
          : allVisits.find((v: any) => v.id === vid);
        visitMap.set(vid, { visit: matchedVisit || null, items: [], total: 0 });
      }
      const group = visitMap.get(vid)!;
      group.items.push(item);
      group.total += item.subtotal || 0;
    }

    const result = Array.from(visitMap.values());
    if (manualItems.length > 0) {
      result.push({
        visit: null,
        items: manualItems,
        total: manualTotal,
        isCashierManual: true,
      });
    }
    return result;
  }, [billingItems, allVisits]);

  // === HANDLERS ===
  const handleGenerateBilling = async () => {
    if (!visitId) return;
    setGenerating(true);
    try {
      await billingApi.generate(parseInt(visitId));
      toast({ title: 'Berhasil', description: 'Tagihan berhasil dibuat.' });
      loadBilling();
    } catch (error: unknown) {
      const err = error as { response?: { data?: { error?: string } } };
      toast({ variant: 'destructive', title: 'Error', description: err.response?.data?.error || 'Gagal membuat tagihan.' });
    } finally {
      setGenerating(false);
    }
  };

  const handleRegenerateBilling = async () => {
    if (!visitId) return;
    setRegenerating(true);
    try {
      await billingApi.generate(parseInt(visitId));
      toast({ title: 'Berhasil', description: 'Tagihan berhasil di-regenerate.' });
      loadBilling();
    } catch (error: unknown) {
      const err = error as { response?: { data?: { error?: string } } };
      toast({ variant: 'destructive', title: 'Error', description: err.response?.data?.error || 'Gagal regenerate tagihan.' });
    } finally {
      setRegenerating(false);
    }
  };

  const handleFinalize = async () => {
    if (!billing) return;
    setFinalizing(true);
    try {
      await billingApi.finalize(billing.id);
      toast({ title: 'Berhasil', description: 'Tagihan difinalisasi. Silakan proses pembayaran.' });
      loadBilling();
    } catch (error: unknown) {
      const err = error as { response?: { data?: { error?: string } } };
      toast({ variant: 'destructive', title: 'Error', description: err.response?.data?.error || 'Gagal memfinalisasi.' });
    } finally {
      setFinalizing(false);
    }
  };

  const handleCancel = async () => {
    if (!billing || !cancelReason) return;
    setCancelling(true);
    try {
      await billingApi.cancel(billing.id, cancelReason);
      toast({ title: 'Berhasil', description: 'Tagihan dibatalkan.' });
      setCancelDialogOpen(false);
      loadBilling();
      loadVisit();
    } catch (error: unknown) {
      const err = error as { response?: { data?: { error?: string } } };
      toast({ variant: 'destructive', title: 'Error', description: err.response?.data?.error || 'Gagal membatalkan.' });
    } finally {
      setCancelling(false);
    }
  };

  const handleVoidPayment = async () => {
    if (!selectedPaymentId || !voidReason) return;
    setVoidingPayment(true);
    try {
      await billingApi.voidPayment(selectedPaymentId, voidReason);
      toast({ title: 'Berhasil', description: 'Pembayaran dibatalkan.' });
      setVoidPaymentDialogOpen(false);
      setSelectedPaymentId(null);
      setVoidReason('');
      loadBilling();
      loadVisit();
    } catch (error: unknown) {
      const err = error as { response?: { data?: { error?: string } } };
      toast({ variant: 'destructive', title: 'Error', description: err.response?.data?.error || 'Gagal membatalkan pembayaran.' });
    } finally {
      setVoidingPayment(false);
    }
  };

  const handlePrintBilling = async (
    mode?: 'per_visit' | 'per_date' | 'combined' | 'kwitansi' | 'thermal80',
    visitId?: number,
    payerFilter?: 'self_pay'
  ) => {
    if (!billing) return;
    setPrinting(true);
    try {
      const options: { mode?: string; visit_id?: number; payer_filter?: 'self_pay' } = {};
      if (mode === 'per_visit' || mode === 'per_date' || mode === 'kwitansi' || mode === 'thermal80') options.mode = mode;
      if (visitId) options.visit_id = visitId;
      if (payerFilter) options.payer_filter = payerFilter;
      await printApi.billing(billing.id, Object.keys(options).length > 0 ? options : undefined);
    } catch (error: unknown) {
      const err = error as { response?: { data?: { error?: string } } };
      toast({ variant: 'destructive', title: 'Error', description: err.response?.data?.error || 'Gagal mencetak.' });
    } finally {
      setPrinting(false);
    }
  };

  const handleOpenAddItem = async () => {
    setAddItemMode('manual');
    setSelectedProcedureId('');
    setManualItemType('other');
    setManualDescription('');
    setManualQuantity(1);
    setManualUnit('kali');
    setManualUnitPrice(0);
    setItemPayerType(isMainPayerBPJSOrInsurance ? 'self_pay' : 'inherit');
    setAddItemDialogOpen(true);

    if (proceduresList.length === 0) {
      try {
        const res = await proceduresApi.getAll({ is_active: true, limit: 300 });
        setProceduresList(Array.isArray(res.data?.data) ? res.data.data : []);
      } catch {
        // Ignore master fetch error; manual input still works
      }
    }
  };

  const handleSubmitAddItem = async () => {
    if (!billing) return;
    if (addItemMode === 'procedure' && !selectedProcedureId) {
      toast({ variant: 'destructive', title: 'Error', description: 'Pilih tindakan terlebih dahulu.' });
      return;
    }
    if (addItemMode === 'manual' && !manualDescription.trim()) {
      toast({ variant: 'destructive', title: 'Error', description: 'Deskripsi biaya/tindakan wajib diisi.' });
      return;
    }

    setSavingItem(true);
    try {
      const payload =
        addItemMode === 'procedure'
          ? {
              procedure_id: Number(selectedProcedureId),
              quantity: Math.max(1, Number(manualQuantity) || 1),
              payer_type: itemPayerType,
            }
          : {
              item_type: manualItemType,
              description: manualDescription.trim(),
              quantity: Math.max(1, Number(manualQuantity) || 1),
              unit: manualUnit.trim() || 'kali',
              unit_price: Math.max(0, Number(manualUnitPrice) || 0),
              payer_type: itemPayerType,
            };
      const res = await billingApi.addItem(billing.id, payload);
      setBilling(res.data);
      setAddItemDialogOpen(false);
      toast({ title: 'Berhasil', description: 'Item tagihan berhasil ditambahkan.' });
    } catch (error: unknown) {
      const err = error as { response?: { data?: { error?: string } } };
      toast({ variant: 'destructive', title: 'Error', description: err.response?.data?.error || 'Gagal menambahkan item.' });
    } finally {
      setSavingItem(false);
    }
  };

  const handleChangeItemPayer = async (item: any, targetPayer: 'inherit' | 'bpjs' | 'self_pay') => {
    if (!billing) return;
    try {
      const res = await billingApi.updateItemPayer(billing.id, item.id, targetPayer);
      setBilling(res.data);
      toast({
        title: 'Penjamin Diperbarui',
        description:
          targetPayer === 'self_pay'
            ? 'Item ditandai sebagai Bayar Mandiri.'
            : targetPayer === 'bpjs'
              ? 'Item ditandai sebagai Penjamin BPJS.'
              : 'Item dikembalikan ke penjamin utama.',
      });
    } catch (error: unknown) {
      const err = error as { response?: { data?: { error?: string } } };
      toast({ variant: 'destructive', title: 'Error', description: err.response?.data?.error || 'Gagal mengubah penjamin item.' });
    }
  };

  const handleConfirmDeleteItem = async () => {
    if (!billing || !deleteItemTarget) return;
    try {
      const res = await billingApi.deleteItem(billing.id, deleteItemTarget.id);
      setBilling(res.data);
      toast({ title: 'Berhasil', description: 'Item tambahan kasir berhasil dihapus.' });
    } catch (error: unknown) {
      const err = error as { response?: { data?: { error?: string } } };
      toast({ variant: 'destructive', title: 'Error', description: err.response?.data?.error || 'Gagal menghapus item.' });
    } finally {
      setDeleteItemTarget(null);
    }
  };

  const handleUpdateDiscount = async () => {
    if (!billing) return;
    try {
      await billingApi.updateDiscount(billing.id, {
        discount_amount: discountAmount,
        discount_reason: discountReason,
        adjust_amount: billing.adjust_amount || 0,
        adjust_reason: billing.adjust_reason || '',
      });
      toast({ title: 'Berhasil', description: 'Diskon diperbarui.' });
      setDiscountDialogOpen(false);
      loadBilling();
    } catch (error: unknown) {
      const err = error as { response?: { data?: { error?: string } } };
      toast({ variant: 'destructive', title: 'Error', description: err.response?.data?.error || 'Gagal memperbarui diskon.' });
    }
  };

  const handleUpdateAdjust = async () => {
    if (!billing) return;
    try {
      await billingApi.updateDiscount(billing.id, {
        discount_amount: billing.discount_amount || 0,
        discount_reason: billing.discount_reason || '',
        adjust_amount: adjustAmount,
        adjust_reason: adjustReason,
      });
      toast({ title: 'Berhasil', description: 'Penyesuaian diperbarui.' });
      setAdjustDialogOpen(false);
      loadBilling();
    } catch (error: unknown) {
      const err = error as { response?: { data?: { error?: string } } };
      toast({ variant: 'destructive', title: 'Error', description: err.response?.data?.error || 'Gagal memperbarui penyesuaian.' });
    }
  };

  // === PAYMENT MODAL HANDLERS ===
  const handleProcessPayment = async () => {
    try {
      const currentShift = await cashierShiftApi.getCurrent();
      if (!currentShift) {
        toast({ variant: 'destructive', title: 'Akses Ditolak', description: 'Anda belum membuka shift kasir. Harap buka shift di menu atas terlebih dahulu.' });
        return;
      }
      if (currentShift.cashier_id !== user?.id) {
        toast({ variant: 'destructive', title: 'Akses Ditolak', description: 'Masih ada shift aktif milik kasir lain. Harap minta kasir tersebut untuk menutup shiftnya terlebih dahulu.' });
        return;
      }
    } catch (e) {
      toast({ variant: 'destructive', title: 'Error', description: 'Gagal mengecek status shift kasir.' });
      return;
    }

    if (!billing) return;
    setPaymentAmount(billing.remaining_amount || 0);
    setReceivedAmount(billing.remaining_amount || 0);
    setPaymentNotes('');
    setReferenceNumber('');
    setBankName('');
    setCardNumber('');
    setBpjsClaimCode('');
    setInsuranceClaimCode('');
    // Default method from billing
    if (billing.payment_method === 'bpjs') {
      setPaymentMethod('bpjs');
      setBpjsNumber(billing.bpjs_number || '');
    } else if (billing.payment_method === 'insurance') {
      setPaymentMethod('insurance');
      setInsuranceName(billing.insurance_name || '');
      setInsuranceNumber(billing.insurance_no || '');
    } else {
      setPaymentMethod('cash');
    }
    setPaymentDialogOpen(true);
  };

  const handleSubmitPayment = async () => {
    if (!billing) return;

    if (paymentAmount <= 0) {
      toast({ variant: 'destructive', title: 'Error', description: 'Jumlah pembayaran harus lebih dari 0.' });
      return;
    }
    if (paymentMethod === 'cash' && receivedAmount < paymentAmount) {
      toast({ variant: 'destructive', title: 'Error', description: 'Jumlah diterima kurang dari jumlah pembayaran.' });
      return;
    }
    if (paymentMethod === 'bpjs' && !bpjsNumber) {
      toast({ variant: 'destructive', title: 'Error', description: 'Nomor BPJS wajib diisi.' });
      return;
    }
    if (paymentMethod === 'insurance' && !insuranceClaimCode) {
      toast({ variant: 'destructive', title: 'Error', description: 'Kode klaim asuransi wajib diisi.' });
      return;
    }

    setSubmittingPayment(true);
    try {
      const data: CreatePaymentRequest = {
        payment_method: paymentMethod,
        amount: paymentAmount,
        received_amount: paymentMethod === 'cash' ? receivedAmount : paymentAmount,
        notes: paymentNotes,
        reference_number: referenceNumber,
        bank_name: bankName,
        bpjs_number: bpjsNumber,
        bpjs_claim_code: bpjsClaimCode,
        insurance_name: insuranceName,
        insurance_number: insuranceNumber,
        insurance_claim_code: insuranceClaimCode,
      };
      await billingApi.createPayment(billing.id, data);
      toast({ title: 'Berhasil', description: 'Pembayaran berhasil dicatat.' });
      setPaymentDialogOpen(false);
      loadBilling();
      loadVisit();
    } catch (error: unknown) {
      const err = error as { response?: { data?: { error?: string } } };
      toast({ variant: 'destructive', title: 'Error', description: err.response?.data?.error || 'Gagal mencatat pembayaran.' });
    } finally {
      setSubmittingPayment(false);
    }
  };

  const changeAmount = paymentMethod === 'cash' ? Math.max(0, receivedAmount - paymentAmount) : 0;

  const handleCallCashier = async () => {
    if (!visit?.registration_id) return;
    setCallingCashier(true);
    try {
      const response = await billingApi.callCashier(visit.registration_id);
      const qNum =
        response.data?.queue_number ||
        unifiedQueueNumber ||
        visit.registration?.registration_number ||
        '';
      const calledAt = response.data?.called_at || new Date().toISOString();

      if (qNum) {
        queueSharedAnnouncement({
          id: `cashier-${visit.registration_id}-${calledAt}`,
          kind: 'counter',
          speechText: `Nomor antrean ${spellQueueNumberForSpeech(qNum)}. Silakan menuju Kasir.`,
        });
      }

      toast({
        title: 'Antrian Kasir Dipanggil',
        description: `Nomor antrean ${qNum || '-'} dipanggil ke Kasir.`,
      });
    } catch (error: any) {
      toast({
        variant: 'destructive',
        title: 'Error',
        description: error?.response?.data?.error || 'Gagal memanggil pasien ke Kasir.',
      });
    } finally {
      setCallingCashier(false);
    }
  };

  // === HELPERS ===
  const isOtcMode = isOtcBilling || (billing as any)?.billing_source === 'pharmacy_otc';
  const patient = isOtcMode
    ? ({
      nama_lengkap: (billing as any)?.customer_name || 'Pembeli Umum',
      no_rm: 'OTC',
    } as any)
    : visit?.registration?.patient;
  const reg = visit?.registration;
  const unifiedQueueNumber =
    visit?.room_queue?.queue_number ||
    billing?.visit?.room_queue?.queue_number ||
    reg?.queue?.queue_number ||
    billing?.registration?.queue?.queue_number ||
    '';

  const getPaymentLabel = (method?: string) => {
    switch (method) {
      case 'bpjs': return 'BPJS';
      case 'insurance': return 'Asuransi';
      default: return 'Tunai';
    }
  };

  const billingStatusBadge = (status?: string) => {
    switch (status) {
      case 'draft': return <Badge variant="secondary">Draft</Badge>;
      case 'pending': return <Badge variant="outline" className="border-yellow-500 text-yellow-600">Menunggu Bayar</Badge>;
      case 'partial': return <Badge variant="outline" className="border-blue-500 text-blue-600">Bayar Sebagian</Badge>;
      case 'paid': return <Badge className="bg-green-500">Lunas</Badge>;
      case 'cancelled': return <Badge variant="destructive">Dibatalkan</Badge>;
      default: return null;
    }
  };

  const visitTypeLabel = (type: string) => {
    const labels: Record<string, string> = {
      outpatient: 'Rawat Jalan', inpatient: 'Rawat Inap', emergency: 'UGD',
      lab: 'Lab', radiology: 'Radiologi', surgery: 'Operasi',
    };
    return labels[type] || type;
  };

  const visitTypeBadgeColor = (type: string) => {
    switch (type) {
      case 'emergency': return 'bg-red-100 text-red-700 border-red-200';
      case 'inpatient': return 'bg-blue-100 text-blue-700 border-blue-200';
      case 'outpatient': return 'bg-green-100 text-green-700 border-green-200';
      default: return 'bg-gray-100 text-gray-700 border-gray-200';
    }
  };

  const paymentMethodLabel = (method: string) => {
    const labels: Record<string, string> = {
      cash: 'Tunai', bpjs: 'BPJS', insurance: 'Asuransi',
      transfer: 'Transfer', debit: 'Debit', credit: 'Kredit', qris: 'QRIS',
    };
    return labels[method] || method;
  };

  // eslint-disable-next-line react-hooks/exhaustive-deps
  const visitsColumns: ColumnDef<any>[] = useMemo(() => [
    {
      accessorKey: 'start_time',
      header: 'TGL KUNJUNGAN',
      cell: ({ row }) => {
        const v = row.original;
        return v.start_time ? formatDateTime(v.start_time) : '-';
      }
    },
    {
      accessorKey: 'visit_number',
      header: 'NO. KUNJUNGAN',
      cell: ({ row }) => row.original.visit_number || '-'
    },
    {
      id: 'ruangan',
      header: 'POLI / RUANGAN',
      cell: ({ row }) => {
        const v = row.original;
        return (
          <div className="flex flex-col gap-1 items-start">
            <span className="font-semibold text-sm">{v.room?.name || '-'}</span>
            <Badge variant="secondary" className={`w-fit text-[10px] px-2 py-0 font-medium ${visitTypeBadgeColor(v.visit_type)}`}>
              {visitTypeLabel(v.visit_type)}
            </Badge>
          </div>
        );
      }
    },
    {
      id: 'dokter',
      header: 'DOKTER',
      cell: ({ row }) => row.original.doctor?.nama_lengkap || '-'
    }
  ], []);

  // eslint-disable-next-line react-hooks/exhaustive-deps
  const paymentColumns: ColumnDef<any>[] = useMemo(() => [
    {
      accessorKey: 'payment_date',
      header: 'WAKTU',
      cell: ({ row }) => formatDateTime(row.original.payment_date)
    },
    {
      accessorKey: 'payment_number',
      header: 'NO. TRANSAKSI',
      cell: ({ row }) => row.original.payment_number
    },
    {
      accessorKey: 'payment_method',
      header: 'METODE',
      cell: ({ row }) => (
        <Badge variant="outline" className="text-[10px] uppercase">
          {paymentMethodLabel(row.original.payment_method)}
        </Badge>
      )
    },
    {
      accessorKey: 'amount',
      header: 'NOMINAL',
      cell: ({ row }) => <span className="font-mono font-bold">{formatCurrency(row.original.amount)}</span>
    },
    {
      accessorKey: 'status',
      header: 'STATUS',
      cell: ({ row }) => {
        const p = row.original;
        return (
          <div className={`flex items-center gap-1.5 text-xs font-semibold ${p.status === 'completed' ? 'text-green-600' : 'text-red-600'}`}>
            {p.status === 'completed' ? <CheckCircle className="h-4 w-4" /> : <XCircle className="h-4 w-4" />}
            {p.status === 'completed' ? 'Berhasil' : 'Dibatalkan'}
          </div>
        );
      }
    },
    ...(hasPermission('billing.void_payment') ? [{
      id: 'aksi',
      header: 'AKSI',
      cell: ({ row }: { row: any }) => {
        const p = row.original;
        if (p.status !== 'completed') return null;
        return (
          <Button variant="ghost" size="sm" className="h-8 text-xs font-semibold px-3 text-destructive hover:text-destructive hover:bg-destructive/10"
            onClick={() => { setSelectedPaymentId(p.id); setVoidPaymentDialogOpen(true); }}>
            Void
          </Button>
        );
      }
    }] : [])
  ], [hasPermission, setSelectedPaymentId, setVoidPaymentDialogOpen]);

  // Can regenerate for all statuses except paid
  const canRegenerate = billing && billing.status !== 'paid' && hasPermission('billing.create');

  // RENDER: Loading
  if (loadingVisit || (isOtcBilling && loadingBilling)) {
    return (
      <div className="flex items-center justify-center h-full">
        <Loader2 className="h-8 w-8 animate-spin text-primary" />
      </div>
    );
  }

  if (!isOtcBilling && !visit) {
    return (
      <div className="flex items-center justify-center h-full">
        <div className="text-center">
          <p className="text-lg font-semibold">Kunjungan tidak ditemukan</p>
          <Button onClick={() => navigate('/billing')} className="mt-4">Kembali</Button>
        </div>
      </div>
    );
  }

  if (isOtcBilling && !billing) {
    return (
      <div className="flex items-center justify-center h-full">
        <div className="text-center">
          <p className="text-lg font-semibold">Tagihan Penjualan tidak ditemukan</p>
          <Button onClick={() => navigate('/billing')} className="mt-4">Kembali</Button>
        </div>
      </div>
    );
  }

  return (
    <PageShell>
      {/* ========== HEADER ========== */}
      <PageHeader
        icon={Receipt}
        title={isOtcMode ? (patient?.nama_lengkap || 'Pembeli Umum') : (formatPatientName(patient?.nama_lengkap, patient?.jenis_kelamin, undefined, patient?.tanggal_lahir) || '-')}
        description={
          isOtcMode
            ? `Penjualan Apotek • ${billing?.billing_number || '-'} • ${(billing as any)?.customer_phone || 'Tanpa No. HP'}`
            : `${patient?.no_rm || '-'} • ${patient?.jenis_kelamin === 'L' ? 'Laki-laki' : patient?.jenis_kelamin === 'P' ? 'Perempuan' : '-'}${patient?.tanggal_lahir ? ` • ${calculateAge(patient.tanggal_lahir)}` : ''} • ${getPaymentLabel(reg?.payment_method)} • ${visit?.room?.name || '-'}`
        }
        onBack={() => navigate('/billing')}
        badges={
          <div className="flex flex-wrap items-center gap-1.5">
            {unifiedQueueNumber && (
              <Badge variant="outline" className="rounded-none font-mono font-bold">
                Antrian {unifiedQueueNumber}
              </Badge>
            )}
            {billing ? billingStatusBadge(billing.status) : null}
          </div>
        }
        actions={
          <div className="flex items-center gap-1.5 flex-shrink-0">
            {billing?.status !== 'paid' && billing?.status !== 'cancelled' && (
              <Button
                variant="outline"
                size="sm"
                className="h-8 rounded-none text-xs"
                onClick={handleCallCashier}
                disabled={callingCashier}
              >
                {callingCashier ? (
                  <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Volume2 className="mr-1.5 h-3.5 w-3.5" />
                )}
                Panggil Kasir
              </Button>
            )}
            {billing && (
              <>
                <Button variant="outline" size="sm" className="h-8 text-xs" onClick={() => setVisitsDialogOpen(true)}>
                  <Stethoscope className="mr-1.5 h-3.5 w-3.5" />
                  Kunjungan
                </Button>
                <Button variant="outline" size="sm" className="h-8 text-xs" onClick={() => setPaymentHistoryDialogOpen(true)}>
                  <Clock className="mr-1.5 h-3.5 w-3.5" />
                  Riwayat
                </Button>
              </>
            )}
            {!billing && hasPermission('billing.create') && (
              <Button size="sm" className="h-8 text-xs" onClick={handleGenerateBilling} disabled={generating}>
                {generating ? <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" /> : <Receipt className="mr-1.5 h-3.5 w-3.5" />}
                Ambil Tagihan
              </Button>
            )}
            {billing && billing.status === 'draft' && hasPermission('billing.finalize') && (
              <Button size="sm" className="h-8 text-xs" onClick={handleFinalize} disabled={finalizing}>
                {finalizing ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <CheckCircle className="h-3.5 w-3.5" />}
                Finalisasi
              </Button>
            )}
            {billing && billing.status !== 'paid' && billing.status !== 'cancelled' && billing.status !== 'draft' && hasPermission('billing.payment') && (
              <Button size="sm" className="h-8 text-xs bg-green-600 hover:bg-green-700" onClick={handleProcessPayment}>
                <CreditCard className="h-3.5 w-3.5" />
                Bayar
              </Button>
            )}
            {billing && billing.status !== 'paid' && billing.status !== 'cancelled' && hasPermission('billing.delete') && (
              <Button variant="outline" size="sm" className="h-8 text-xs" onClick={() => setCancelDialogOpen(true)}>
                <XCircle className="h-3.5 w-3.5" />
              </Button>
            )}
            {billing && (
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <Button variant="outline" size="sm" className="h-8 rounded-none text-xs" disabled={printing}>
                    {printing ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Printer className="h-3.5 w-3.5" />}
                  </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end" className="w-60 rounded-none">
                  <DropdownMenuItem onClick={() => handlePrintBilling('kwitansi')} disabled={printing}>
                    <Receipt className="mr-2 h-4 w-4" />
                    <div>
                      <p className="text-sm font-medium">Cetak Kwitansi</p>
                      <p className="text-xs text-muted-foreground">Bukti pembayaran (tanpa rincian item)</p>
                    </div>
                  </DropdownMenuItem>
                  <DropdownMenuItem onClick={() => handlePrintBilling('thermal80')} disabled={printing}>
                    <Printer className="mr-2 h-4 w-4" />
                    <div>
                      <p className="text-sm font-medium">Cetak Struk Thermal 80mm</p>
                      <p className="text-xs text-muted-foreground">Struk kasir ukuran kertas 80mm</p>
                    </div>
                  </DropdownMenuItem>
                  {selfPayTotal > 0 && coveredTotal > 0 && (
                    <>
                      <DropdownMenuSeparator />
                      <DropdownMenuItem onClick={() => handlePrintBilling('combined', undefined, 'self_pay')} disabled={printing}>
                        <FileText className="mr-2 h-4 w-4 text-amber-600" />
                        <div>
                          <p className="text-sm font-medium text-amber-700">Cetak Tagihan Mandiri (A4)</p>
                          <p className="text-xs text-muted-foreground">Hanya item bayar mandiri pasien</p>
                        </div>
                      </DropdownMenuItem>
                      <DropdownMenuItem onClick={() => handlePrintBilling('thermal80', undefined, 'self_pay')} disabled={printing}>
                        <Printer className="mr-2 h-4 w-4 text-amber-600" />
                        <div>
                          <p className="text-sm font-medium text-amber-700">Cetak Struk Mandiri (80mm)</p>
                          <p className="text-xs text-muted-foreground">Struk khusus tagihan mandiri</p>
                        </div>
                      </DropdownMenuItem>
                      <DropdownMenuItem onClick={() => handlePrintBilling('kwitansi', undefined, 'self_pay')} disabled={printing}>
                        <Receipt className="mr-2 h-4 w-4 text-amber-600" />
                        <div>
                          <p className="text-sm font-medium text-amber-700">Cetak Kwitansi Mandiri</p>
                          <p className="text-xs text-muted-foreground">Kwitansi pembayaran mandiri</p>
                        </div>
                      </DropdownMenuItem>
                    </>
                  )}
                  <DropdownMenuSeparator />
                  <DropdownMenuItem onClick={() => handlePrintBilling('combined')} disabled={printing}>
                    <FileText className="mr-2 h-4 w-4" />
                    <div>
                      <p className="text-sm font-medium">Cetak Rincian Gabungan</p>
                      <p className="text-xs text-muted-foreground">Semua item per kategori</p>
                    </div>
                  </DropdownMenuItem>
                  <DropdownMenuItem onClick={() => handlePrintBilling('per_visit')} disabled={printing}>
                    <Stethoscope className="mr-2 h-4 w-4" />
                    <div>
                      <p className="text-sm font-medium">Cetak Rincian Per Kunjungan</p>
                      <p className="text-xs text-muted-foreground">Item dikelompokkan per visit</p>
                    </div>
                  </DropdownMenuItem>
                  <DropdownMenuItem onClick={() => handlePrintBilling('per_date')} disabled={printing}>
                    <Calendar className="mr-2 h-4 w-4" />
                    <div>
                      <p className="text-sm font-medium">Cetak Rincian Per Tanggal</p>
                      <p className="text-xs text-muted-foreground">Item dikelompokkan per tanggal</p>
                    </div>
                  </DropdownMenuItem>
                  {allVisits.length > 1 && (
                    <>
                      <DropdownMenuSeparator />
                      {allVisits.map((v: any) => (
                        <DropdownMenuItem key={v.id} onClick={() => handlePrintBilling(undefined, v.id)} disabled={printing}>
                          <Receipt className="mr-2 h-4 w-4" />
                          <div>
                            <p className="text-sm font-medium">Cetak {visitTypeLabel(v.visit_type)} - {v.room?.name || 'Visit'}</p>
                            <p className="text-xs text-muted-foreground">Hanya item kunjungan ini</p>
                          </div>
                        </DropdownMenuItem>
                      ))}
                    </>
                  )}
                </DropdownMenuContent>
              </DropdownMenu>
            )}
          </div>
        }
      />

      {/* ========== MAIN CONTENT ========== */}
      <PageContent noPadding>
        <div>

          {/* Loading billing state */}
          {loadingBilling && (
            <div className="py-12 flex items-center justify-center">
              <Loader2 className="h-6 w-6 animate-spin text-muted-foreground mr-2" />
              <span className="text-muted-foreground">Memuat data...</span>
            </div>
          )}

          {/* No billing yet */}
          {!loadingBilling && !billing && (
            <div className="rounded-none border border-dashed border-neutral-300 dark:border-neutral-800 p-8 text-center">
              <div className="h-12 w-12 rounded-none bg-muted flex items-center justify-center mx-auto mb-3">
                <Receipt className="h-5 w-5 text-muted-foreground" />
              </div>
              <p className="text-sm font-medium mb-1">Tagihan belum dibuat</p>
              <p className="text-xs text-muted-foreground mb-4">
                Klik "Ambil Tagihan" untuk membuat tagihan otomatis (meskipun pasien belum final).
              </p>
            </div>
          )}

          {/* ===== BILLING EXISTS ===== */}
          {!loadingBilling && billing && (
            <div className="flex flex-col xl:flex-row items-stretch">

              {/* RIGHT COLUMN: SUMMARY & PAYMENT HISTORY */}
              <div className="w-full xl:w-[320px] 2xl:w-[380px] flex-shrink-0 flex flex-col gap-5 order-1 xl:order-2 xl:sticky xl:top-0 border-b xl:border-b-0 xl:border-l border-neutral-200 dark:border-neutral-800 p-4">

                {/* Patient Info */}
                <div className="space-y-3 border-b border-neutral-200 dark:border-neutral-800 pb-4">
                  <div className="flex items-center gap-2 text-xs font-semibold text-muted-foreground uppercase tracking-wider">
                    <User className="h-3.5 w-3.5" /> Informasi Pasien
                  </div>
                  <div className="space-y-2">
                    {unifiedQueueNumber && (
                      <div className="flex items-center justify-between">
                        <span className="text-xs text-muted-foreground">No. Antrian</span>
                        <Badge variant="outline" className="rounded-none font-mono font-bold text-xs">
                          {unifiedQueueNumber}
                        </Badge>
                      </div>
                    )}
                    <div className="flex items-center justify-between">
                      <span className="text-xs text-muted-foreground">No. RM</span>
                      <span className="text-sm font-mono font-semibold">{patient?.no_rm || '-'}</span>
                    </div>
                    <div className="flex items-center justify-between">
                      <span className="text-xs text-muted-foreground">Jenis Kelamin</span>
                      <span className="text-sm">{patient?.jenis_kelamin === 'L' ? 'Laki-laki' : patient?.jenis_kelamin === 'P' ? 'Perempuan' : '-'}</span>
                    </div>
                    {patient?.tanggal_lahir && (
                      <div className="flex items-center justify-between">
                        <span className="text-xs text-muted-foreground">Usia</span>
                        <span className="text-sm">{calculateAge(patient.tanggal_lahir)}</span>
                      </div>
                    )}
                    {(patient?.no_hp || patient?.no_telepon) && (
                      <div className="flex items-center justify-between">
                        <span className="text-xs text-muted-foreground">Telepon</span>
                        <span className="text-sm">{patient?.no_hp || patient?.no_telepon}</span>
                      </div>
                    )}
                    {patient?.alamat && (
                      <div className="flex items-start gap-2 pt-1 border-t">
                        <MapPin className="h-3 w-3 text-muted-foreground mt-0.5 flex-shrink-0" />
                        <span className="text-xs text-muted-foreground line-clamp-2">{patient.alamat}</span>
                      </div>
                    )}
                    <div className="pt-2 border-t space-y-1.5">
                      <div className="flex items-center justify-between">
                        <span className="text-xs text-muted-foreground">Dibuat</span>
                        <span className="text-sm">{formatDateTime(billing.generated_at || billing.created_at)}</span>
                      </div>
                      {billing.finalized_at && (
                        <div className="flex items-center justify-between">
                          <span className="text-xs text-muted-foreground">Difinalisasi</span>
                          <span className="text-sm">{formatDateTime(billing.finalized_at)}</span>
                        </div>
                      )}
                      {billing.paid_at && (
                        <div className="flex items-center justify-between">
                          <span className="text-xs text-muted-foreground">Lunas</span>
                          <span className="text-sm text-emerald-600">{formatDateTime(billing.paid_at)}</span>
                        </div>
                      )}
                    </div>
                  </div>
                </div>

                {/* Payment Summary */}
                <div className="space-y-3 border-b border-neutral-200 dark:border-neutral-800 pb-4">
                  <div className="flex items-center gap-2 text-xs font-semibold text-muted-foreground uppercase tracking-wider">
                    <CircleDollarSign className="h-3.5 w-3.5" /> Ringkasan Pembayaran
                  </div>
                  <div className="space-y-2">
                    <div className="flex items-center justify-between text-sm">
                      <span className="text-muted-foreground">Subtotal</span>
                      <span className="font-mono">{formatCurrency(billing.total_amount)}</span>
                    </div>
                    {billing.discount_amount > 0 && (
                      <div className="flex items-center justify-between text-sm">
                        <span className="text-muted-foreground">Diskon</span>
                        <span className="font-mono text-orange-600">- {formatCurrency(billing.discount_amount)}</span>
                      </div>
                    )}
                    {billing.adjust_amount !== 0 && (
                      <div className="flex items-center justify-between text-sm">
                        <span className="text-muted-foreground">Penyesuaian</span>
                        <span className="font-mono">{billing.adjust_amount > 0 ? '+' : ''}{formatCurrency(billing.adjust_amount)}</span>
                      </div>
                    )}
                    <Separator />
                    <div className="flex items-center justify-between">
                      <span className="text-sm font-semibold">Total</span>
                      <span className="text-base font-mono font-bold">{formatCurrency(billing.final_amount)}</span>
                    </div>
                    <div className="flex items-center justify-between text-sm">
                      <span className="text-green-600 flex items-center gap-1"><BadgeCheck className="h-3 w-3" /> Terbayar</span>
                      <span className="font-mono text-green-600">{formatCurrency(billing.paid_amount)}</span>
                    </div>
                    <Separator />
                    <div className="flex items-center justify-between">
                      <span className="font-semibold">Sisa</span>
                      <span className={`text-lg font-mono font-bold ${billing.remaining_amount > 0 ? 'text-red-600' : 'text-green-600'}`}>
                        {formatCurrency(billing.remaining_amount)}
                      </span>
                    </div>
                    {selfPayTotal > 0 && (coveredTotal > 0 || selfPayRemaining <= 0) && (
                      <div className="rounded border border-amber-200 bg-amber-50/70 dark:border-amber-900 dark:bg-amber-950/30 p-2.5 space-y-1.5 text-xs">
                        {coveredTotal > 0 && (
                          <div className="flex items-center justify-between">
                            <span className="text-muted-foreground">Ditanggung {billing.payment_method === 'insurance' ? 'Asuransi' : 'BPJS'}</span>
                            <span className="font-mono font-medium">{formatCurrency(coveredTotal)}</span>
                          </div>
                        )}
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-medium text-amber-800 dark:text-amber-300 flex items-center gap-1.5">
                            Tagihan Umum / Mandiri
                            {selfPayRemaining <= 0 && (
                              <Badge className="rounded-none bg-emerald-600 hover:bg-emerald-600 text-white text-[10px] h-4 px-1.5">
                                Terbayar
                              </Badge>
                            )}
                          </span>
                          <span className="font-mono font-semibold text-amber-800 dark:text-amber-300">{formatCurrency(selfPayTotal)}</span>
                        </div>
                        <div className="flex items-center justify-between border-t border-amber-200/70 pt-1">
                          <span className="text-muted-foreground">Sisa Mandiri</span>
                          <span className={`font-mono font-bold ${selfPayRemaining > 0 ? 'text-red-600' : 'text-green-600'}`}>
                            {selfPayRemaining > 0 ? formatCurrency(selfPayRemaining) : 'Rp 0 (Terbayar)'}
                          </span>
                        </div>
                      </div>
                    )}
                    {/* Quick pay button inside card */}
                    {billing.status !== 'paid' && billing.status !== 'cancelled' && billing.status !== 'draft' && hasPermission('billing.payment') && (
                      <Button className="w-full mt-2 rounded-none bg-green-600 hover:bg-green-700" size="sm" onClick={handleProcessPayment}>
                        <CreditCard className="mr-2 h-4 w-4" />
                        Proses Pembayaran
                      </Button>
                    )}
                  </div>
                </div>
              </div>


              {/* LEFT COLUMN: DETAIL TAGIHAN */}
              <div className="w-full flex-1 order-2 xl:order-1 min-w-0">
                {/* ===== BILLING ITEMS GROUPED BY VISIT ===== */}
                <div className="overflow-hidden">
                  <div className="border-b border-neutral-200 dark:border-neutral-800 px-4 py-2.5 flex items-center justify-between">
                    <h2 className="text-sm font-semibold flex items-center gap-2">
                      <FileText className="h-4 w-4" />
                      Detail Tagihan
                      <span className="font-mono text-muted-foreground font-normal text-xs">#{billing.billing_number}</span>
                    </h2>
                    <div className="flex gap-1.5">
                      {billing.status !== 'paid' && billing.status !== 'cancelled' && hasPermission('billing.update') && (
                        <>
                          <Button variant="outline" size="sm" className="h-7 text-xs rounded-none" onClick={handleOpenAddItem}>
                            <Plus className="mr-1 h-3 w-3" /> Tambah Tindakan
                          </Button>
                          <Button variant="ghost" size="sm" className="h-7 text-xs" onClick={() => setDiscountDialogOpen(true)}>
                            <Percent className="mr-1 h-3 w-3" /> Diskon
                          </Button>
                          <Button variant="ghost" size="sm" className="h-7 text-xs" onClick={() => setAdjustDialogOpen(true)}>
                            <Plus className="mr-1 h-3 w-3" /> Penyesuaian
                          </Button>
                        </>
                      )}
                      {canRegenerate && (
                        <Button variant="ghost" size="sm" className="h-7 text-xs" onClick={handleRegenerateBilling} disabled={regenerating}>
                          <RefreshCw className={`mr-1 h-3 w-3 ${regenerating ? 'animate-spin' : ''}`} /> Tarik Ulang
                        </Button>
                      )}
                    </div>
                  </div>

                  {billingItems.length === 0 && (
                    <div className="px-4 py-8 text-center text-sm text-muted-foreground">
                      <AlertCircle className="h-5 w-5 mx-auto mb-2 text-muted-foreground/60" />
                      Belum ada item tagihan. Klik <strong>Regenerate</strong> untuk mengambil data dari kunjungan.
                    </div>
                  )}

                  {billingItems.length > 0 && (
                    <Table className="table-fixed w-full border-collapse" containerClassName="border-0">
                      <TableHeader className="bg-muted/30">
                        <TableRow className="text-xs hover:bg-transparent border-b">
                          <TableHead className="text-xs font-semibold h-9 w-[27%]">Deskripsi</TableHead>
                          <TableHead className="text-xs font-semibold h-9 w-[13%]">Penjamin</TableHead>
                          <TableHead className="text-xs font-semibold h-9 w-[17%]">Oleh</TableHead>
                          <TableHead className="text-xs font-semibold h-9 w-[15%]">Waktu</TableHead>
                          <TableHead className="text-xs font-semibold h-9 text-center w-12">Qty</TableHead>
                          <TableHead className="text-xs font-semibold h-9 text-right w-24">Harga</TableHead>
                          <TableHead className="text-xs font-semibold h-9 text-right w-24">Subtotal</TableHead>
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {itemsByVisit.map((visitGroup, vIdx) => {
                          const v = visitGroup.visit;
                          // Group items by type within this visit
                          const typeGroups = new Map<string, any[]>();
                          for (const item of visitGroup.items) {
                            const type = item.item_type || 'other';
                            if (!typeGroups.has(type)) typeGroups.set(type, []);
                            typeGroups.get(type)!.push(item);
                          }

                          return (
                            <Fragment key={vIdx}>
                              {/* Visit header - show if multiple visits or cashier manual section */}
                              {(itemsByVisit.length > 1 || visitGroup.isCashierManual) && (
                                <TableRow className="bg-primary/5 hover:bg-primary/5 border-t">
                                  <TableCell colSpan={7} className="py-2.5 px-4">
                                    <div className="flex items-center justify-between">
                                      <div className="flex items-center gap-2">
                                        {visitGroup.isCashierManual ? (
                                          <Receipt className="h-3.5 w-3.5 text-amber-600" />
                                        ) : (
                                          <Stethoscope className="h-3.5 w-3.5 text-primary" />
                                        )}
                                        <span className="text-xs font-semibold flex items-center gap-1.5">
                                          {visitGroup.isCashierManual ? (
                                            <span>Tambahan Kasir</span>
                                          ) : v ? (
                                            <>
                                              <Badge variant="outline" className={`text-[10px] px-1.5 py-0 ${visitTypeBadgeColor(v.visit_type)}`}>
                                                {visitTypeLabel(v.visit_type)}
                                              </Badge>
                                              <span>{v.room?.name || 'Kunjungan'}</span>
                                              {v.doctor?.nama_lengkap && <span className="text-muted-foreground font-normal">- {v.doctor.nama_lengkap}</span>}
                                            </>
                                          ) : 'Kunjungan'}
                                        </span>
                                      </div>
                                      <span className="text-xs font-mono font-bold">{formatCurrency(visitGroup.total)}</span>
                                    </div>
                                  </TableCell>
                                </TableRow>
                              )}

                              {/* Items by type within this visit */}
                              {Array.from(typeGroups.entries())
                                .sort(([typeA], [typeB]) => (itemTypeOrder[typeA] ?? 99) - (itemTypeOrder[typeB] ?? 99))
                                .map(([type, items]) => (
                                  <Fragment key={`${vIdx}-${type}`}>
                                    <TableRow className="bg-muted/10 hover:bg-muted/10">
                                      <TableCell colSpan={7} className="py-1.5 px-4 font-semibold text-muted-foreground uppercase tracking-wider text-[10px]">
                                        {itemTypeLabel(type)}
                                      </TableCell>
                                    </TableRow>
                                    {items
                                      .slice()
                                      .sort((a: any, b: any) => {
                                        const aTime = a?.created_at ? new Date(a.created_at).getTime() : 0;
                                        const bTime = b?.created_at ? new Date(b.created_at).getTime() : 0;
                                        if (aTime !== bTime) return aTime - bTime;
                                        return (a?.id ?? 0) - (b?.id ?? 0);
                                      })
                                      .map((item: any) => (
                                        <TableRow key={item.id} className="text-xs">
                                          <TableCell className="py-2.5 px-4 align-top w-[33%]">
                                            <div className="flex flex-wrap items-center gap-1.5">
                                              <span className="font-medium">{item.description}</span>
                                              {item.reference_type === 'cashier_manual' && billing.status !== 'paid' && billing.status !== 'cancelled' && hasPermission('billing.update') && (
                                                <button
                                                  type="button"
                                                  onClick={() => setDeleteItemTarget(item)}
                                                  title="Hapus item tambahan kasir"
                                                  className="inline-flex items-center text-destructive hover:text-destructive/80 p-0.5"
                                                >
                                                  <Trash2 className="h-3 w-3" />
                                                </button>
                                              )}
                                            </div>
                                            {item.discount_amount > 0 && (
                                              <div className="text-[10px] text-orange-600 mt-1 flex items-center gap-1">
                                                <Percent className="h-3 w-3" />
                                                Diskon: {formatCurrency(item.discount_amount)}
                                                {item.discount_note && ` (${item.discount_note})`}
                                              </div>
                                            )}
                                          </TableCell>
                                          <TableCell className="py-2 align-top w-[13%]">
                                            {billing.status !== 'paid' && billing.status !== 'cancelled' && hasPermission('billing.update') ? (
                                              <Select
                                                value={
                                                  isMainPayerBPJSOrInsurance
                                                    ? (isItemSelfPay(item) ? 'self_pay' : 'inherit')
                                                    : (item?.payer_type === 'bpjs' ? 'bpjs' : 'inherit')
                                                }
                                                onValueChange={(val) => {
                                                  const target = val as 'inherit' | 'bpjs' | 'self_pay';
                                                  const current = isMainPayerBPJSOrInsurance
                                                    ? (isItemSelfPay(item) ? 'self_pay' : 'inherit')
                                                    : (item?.payer_type === 'bpjs' ? 'bpjs' : 'inherit');
                                                  if (target !== current) {
                                                    handleChangeItemPayer(item, target);
                                                  }
                                                }}
                                              >
                                                <SelectTrigger
                                                  className={`h-7 text-[11px] rounded-none px-2 ${
                                                    isItemSelfPay(item)
                                                      ? 'bg-amber-50 text-amber-800 border-amber-300'
                                                      : 'bg-blue-50 text-blue-700 border-blue-200'
                                                  }`}
                                                >
                                                  <SelectValue />
                                                </SelectTrigger>
                                                <SelectContent>
                                                  {isMainPayerBPJSOrInsurance ? (
                                                    <>
                                                      <SelectItem value="inherit">
                                                        {billing.payment_method === 'bpjs' ? 'BPJS' : 'Asuransi'}
                                                      </SelectItem>
                                                      <SelectItem value="self_pay">Mandiri</SelectItem>
                                                    </>
                                                  ) : (
                                                    <>
                                                      <SelectItem value="inherit">Tunai / Mandiri</SelectItem>
                                                      <SelectItem value="bpjs">BPJS</SelectItem>
                                                    </>
                                                  )}
                                                </SelectContent>
                                              </Select>
                                            ) : (
                                              <Badge
                                                variant="outline"
                                                className={`rounded-none text-[10px] font-medium ${
                                                  isItemSelfPay(item)
                                                    ? 'bg-amber-50 text-amber-800 border-amber-300'
                                                    : 'bg-blue-50 text-blue-700 border-blue-200'
                                                }`}
                                              >
                                                {isItemSelfPay(item)
                                                  ? (isMainPayerBPJSOrInsurance ? 'Mandiri' : 'Tunai / Mandiri')
                                                  : (item?.payer_type === 'bpjs' || billing.payment_method === 'bpjs' ? 'BPJS' : 'Asuransi')}
                                              </Badge>
                                            )}
                                          </TableCell>
                                          <TableCell className="py-2.5 align-top w-[17%]">
                                            {item.performed_by_name ? (
                                              <span className="text-xs">{item.performed_by_name}</span>
                                            ) : (
                                              <span className="text-muted-foreground">-</span>
                                            )}
                                          </TableCell>
                                          <TableCell className="py-2.5 align-top w-[15%] text-xs text-muted-foreground whitespace-nowrap">
                                            {formatDateTime(item.item_time || item.created_at)}
                                          </TableCell>
                                          <TableCell className="py-2.5 text-center align-top">{item.quantity}</TableCell>
                                          <TableCell className="py-2.5 text-right font-mono align-top">{formatCurrency(item.unit_price)}</TableCell>
                                          <TableCell className="py-2.5 text-right font-mono font-medium align-top">{formatCurrency(item.subtotal)}</TableCell>
                                        </TableRow>
                                      ))}
                                  </Fragment>
                                ))}
                            </Fragment>
                          );
                        })}
                      </TableBody>
                    </Table>
                  )}

                  {/* Totals Summary */}
                  {billingItems.length > 0 && (
                    <div className="border-t px-4 py-3 space-y-1.5 bg-muted/10">
                      <div className="flex justify-between text-sm">
                        <span className="text-muted-foreground">Subtotal</span>
                        <span className="font-mono">{formatCurrency(billing.total_amount)}</span>
                      </div>
                      {billing.discount_amount > 0 && (
                        <div className="flex justify-between text-sm">
                          <span className="text-muted-foreground">Diskon {billing.discount_reason && `(${billing.discount_reason})`}</span>
                          <span className="font-mono text-orange-600">- {formatCurrency(billing.discount_amount)}</span>
                        </div>
                      )}
                      {billing.adjust_amount !== 0 && (
                        <div className="flex justify-between text-sm">
                          <span className="text-muted-foreground">Penyesuaian {billing.adjust_reason && `(${billing.adjust_reason})`}</span>
                          <span className="font-mono">{billing.adjust_amount > 0 ? '+' : ''} {formatCurrency(billing.adjust_amount)}</span>
                        </div>
                      )}
                      <Separator />
                      <div className="flex justify-between text-base font-bold pt-1">
                        <span>Total Tagihan</span>
                        <span className="font-mono text-lg">{formatCurrency(billing.final_amount)}</span>
                      </div>
                      <div className="flex justify-between text-sm">
                        <span className="text-muted-foreground">Terbayar</span>
                        <span className="font-mono text-green-600">{formatCurrency(billing.paid_amount)}</span>
                      </div>
                      <div className="flex justify-between text-base font-bold">
                        <span>Sisa Tagihan</span>
                        <span className={`font-mono text-lg ${billing.remaining_amount > 0 ? 'text-red-600' : 'text-green-600'}`}>
                          {formatCurrency(billing.remaining_amount)}
                        </span>
                      </div>
                    </div>
                  )}
                </div>
              </div>
            </div>
          )}
        </div>
      </PageContent>

      {/* ========== PAYMENT MODAL ========== */}
      <Dialog open={paymentDialogOpen} onOpenChange={setPaymentDialogOpen}>
        <DialogContent className="sm:max-w-[560px]">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <CreditCard className="h-5 w-5" />
              Pembayaran
            </DialogTitle>
            <DialogDescription>
              {billing?.billing_number} &mdash; {patient?.nama_lengkap}
            </DialogDescription>
          </DialogHeader>

          {/* Amount summary bar */}
          <div className="rounded-lg border bg-muted/30 p-3 grid grid-cols-3 gap-2 text-center">
            <div>
              <p className="text-[10px] text-muted-foreground uppercase tracking-wider">Total</p>
              <p className="text-sm font-mono font-bold">{formatCurrency(billing?.final_amount || 0)}</p>
            </div>
            <div>
              <p className="text-[10px] text-muted-foreground uppercase tracking-wider">Terbayar</p>
              <p className="text-sm font-mono font-bold text-green-600">{formatCurrency(billing?.paid_amount || 0)}</p>
            </div>
            <div>
              <p className="text-[10px] text-muted-foreground uppercase tracking-wider">Sisa</p>
              <p className="text-sm font-mono font-bold text-red-600">{formatCurrency(billing?.remaining_amount || 0)}</p>
            </div>
          </div>

          <div className="space-y-4">
            {selfPayTotal > 0 && coveredTotal > 0 && (
              <div className="flex items-center justify-between rounded border border-amber-200 bg-amber-50/70 px-3 py-2 text-xs">
                <div>
                  <p className="font-semibold text-amber-900">
                    {selfPayRemaining > 0
                      ? `Tagihan Mandiri Tersisa: ${formatCurrency(selfPayRemaining)}`
                      : `Tagihan Mandiri (${formatCurrency(selfPayTotal)}) — Terbayar`}
                  </p>
                  <p className="text-[11px] text-amber-700">
                    {selfPayRemaining > 0
                      ? 'Klik tombol di kanan untuk membayar porsi mandiri secara tunai.'
                      : 'Porsi tagihan umum/mandiri sudah lunas.'}
                  </p>
                </div>
                {selfPayRemaining > 0 ? (
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    className="h-7 rounded-none text-xs border-amber-400"
                    onClick={() => {
                      setPaymentMethod('cash');
                      setPaymentAmount(selfPayRemaining);
                      setReceivedAmount(selfPayRemaining);
                    }}
                  >
                    Isi Tagihan Mandiri
                  </Button>
                ) : (
                  <Badge className="rounded-none bg-emerald-600 text-white text-[10px]">Terbayar</Badge>
                )}
              </div>
            )}
            {/* Payment Method */}
            <div className="space-y-2">
              <Label className="text-xs font-semibold">Metode Pembayaran</Label>
              <Select value={paymentMethod} onValueChange={(v) => setPaymentMethod(v)}>
                <SelectTrigger>
                  <SelectValue placeholder="Pilih metode" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="cash">
                    <span className="flex items-center gap-2"><Banknote className="h-4 w-4" /> Tunai</span>
                  </SelectItem>
                  {(billing?.payment_method === 'bpjs' || billingItems.some((i: any) => i.payer_type === 'bpjs')) && (
                    <SelectItem value="bpjs">
                      <span className="flex items-center gap-2"><Shield className="h-4 w-4" /> BPJS Kesehatan</span>
                    </SelectItem>
                  )}
                  {billing?.payment_method === 'insurance' && (
                    <SelectItem value="insurance">
                      <span className="flex items-center gap-2"><Heart className="h-4 w-4" /> Asuransi</span>
                    </SelectItem>
                  )}
                  <SelectItem value="transfer">
                    <span className="flex items-center gap-2"><Building2 className="h-4 w-4" /> Transfer Bank</span>
                  </SelectItem>
                  <SelectItem value="debit">
                    <span className="flex items-center gap-2"><CreditCard className="h-4 w-4" /> Kartu Debit</span>
                  </SelectItem>
                  <SelectItem value="credit">
                    <span className="flex items-center gap-2"><CreditCard className="h-4 w-4" /> Kartu Kredit</span>
                  </SelectItem>
                  <SelectItem value="qris">
                    <span className="flex items-center gap-2"><Smartphone className="h-4 w-4" /> QRIS</span>
                  </SelectItem>
                </SelectContent>
              </Select>
            </div>

            {/* BPJS notice */}
            {paymentMethod === 'bpjs' && (
              <div className="p-3 bg-green-50 rounded-lg border border-green-200 text-sm text-green-800">
                <strong>Pembayaran BPJS</strong> &mdash; Tagihan ditanggung sepenuhnya oleh BPJS Kesehatan.
              </div>
            )}

            {/* Amount & Received */}
            <div className="grid grid-cols-2 gap-3">
              {paymentMethod === 'cash' ? (
                <div className="space-y-1.5">
                  <Label className="text-xs font-bold text-green-700">Uang Diterima (Dari Pasien)</Label>
                  <Input
                    type="number"
                    className="border-green-300 bg-green-50 text-lg font-bold"
                    value={receivedAmount || ''}
                    onChange={(e) => {
                      const val = parseFloat(e.target.value) || 0;
                      setReceivedAmount(val);
                      // Auto-adjust payment amount to max out at remaining_amount
                      const rem = billing?.remaining_amount || 0;
                      if (val >= rem) {
                        setPaymentAmount(rem);
                      } else {
                        setPaymentAmount(val);
                      }
                    }}
                  />
                </div>
              ) : (
                <div />
              )}
              <div className="space-y-1.5">
                <Label className="text-xs">Masuk ke Tagihan (Potong Saldo)</Label>
                <Input
                  type="number"
                  value={paymentAmount || ''}
                  onChange={(e) => setPaymentAmount(parseFloat(e.target.value) || 0)}
                />
                <p className="text-[10px] text-muted-foreground">Maks: {formatCurrency(billing?.remaining_amount || 0)}</p>
              </div>
            </div>

            {/* Kembalian for cash */}
            {paymentMethod === 'cash' && changeAmount > 0 && (
              <div className="rounded-lg bg-green-50 border border-green-200 p-3 flex items-center justify-between">
                <span className="text-sm text-green-800 font-medium">Kembalian</span>
                <span className="text-lg font-mono font-bold text-green-700">{formatCurrency(changeAmount)}</span>
              </div>
            )}

            {/* BPJS fields */}
            {paymentMethod === 'bpjs' && (
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <Label className="text-xs">No. BPJS</Label>
                  <Input value={bpjsNumber} disabled className="bg-muted" />
                </div>
                <div className="space-y-1.5">
                  <Label className="text-xs">Kode Klaim (Opsional)</Label>
                  <Input value={bpjsClaimCode} onChange={(e) => setBpjsClaimCode(e.target.value)} placeholder="Kode klaim" />
                </div>
              </div>
            )}

            {/* Insurance fields */}
            {paymentMethod === 'insurance' && (
              <div className="space-y-3">
                <div className="grid grid-cols-2 gap-3">
                  <div className="space-y-1.5">
                    <Label className="text-xs">Nama Asuransi</Label>
                    <Input value={insuranceName} disabled className="bg-muted" />
                  </div>
                  <div className="space-y-1.5">
                    <Label className="text-xs">No. Polis</Label>
                    <Input value={insuranceNumber} disabled className="bg-muted" />
                  </div>
                </div>
                <div className="space-y-1.5">
                  <Label className="text-xs">Kode Klaim <span className="text-red-500">*</span></Label>
                  <Input value={insuranceClaimCode} onChange={(e) => setInsuranceClaimCode(e.target.value)} placeholder="Masukkan kode klaim" />
                </div>
              </div>
            )}

            {/* Bank / Reference fields for transfer/debit/credit/qris */}
            {(paymentMethod === 'transfer' || paymentMethod === 'debit' || paymentMethod === 'credit' || paymentMethod === 'qris') && (
              <div className="grid grid-cols-2 gap-3">
                {paymentMethod !== 'qris' && (
                  <div className="space-y-1.5">
                    <Label className="text-xs">Nama Bank</Label>
                    <Input value={bankName} onChange={(e) => setBankName(e.target.value)} placeholder="BCA, Mandiri, BNI..." />
                  </div>
                )}
                <div className="space-y-1.5">
                  <Label className="text-xs flex items-center gap-1"><Hash className="h-3 w-3" /> No. Referensi</Label>
                  <Input value={referenceNumber} onChange={(e) => setReferenceNumber(e.target.value)} placeholder="No. transaksi" />
                </div>
              </div>
            )}

            {/* Notes */}
            <div className="space-y-1.5">
              <Label className="text-xs">Catatan (Opsional)</Label>
              <Textarea value={paymentNotes} onChange={(e) => setPaymentNotes(e.target.value)} placeholder="Catatan tambahan..." rows={2} />
            </div>
          </div>

          <DialogFooter className="gap-2 sm:gap-0">
            <Button variant="outline" onClick={() => setPaymentDialogOpen(false)}>Batal</Button>
            <Button className="bg-green-600 hover:bg-green-700" onClick={handleSubmitPayment} disabled={submittingPayment}>
              {submittingPayment ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <CreditCard className="mr-2 h-4 w-4" />}
              Proses Pembayaran
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* ========== OTHER DIALOGS ========== */}
      <Dialog open={discountDialogOpen} onOpenChange={setDiscountDialogOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Tambah Diskon</DialogTitle>
            <DialogDescription>Masukkan jumlah diskon dan alasannya</DialogDescription>
          </DialogHeader>
          <div className="space-y-4">
            <div className="space-y-2">
              <Label>Jumlah Diskon</Label>
              <Input type="number" value={discountAmount} onChange={(e) => setDiscountAmount(parseFloat(e.target.value) || 0)} />
            </div>
            <div className="space-y-2">
              <Label>Alasan</Label>
              <Textarea value={discountReason} onChange={(e) => setDiscountReason(e.target.value)} placeholder="Alasan diskon..." />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setDiscountDialogOpen(false)}>Batal</Button>
            <Button onClick={handleUpdateDiscount}>Simpan</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={adjustDialogOpen} onOpenChange={setAdjustDialogOpen}>
        <DialogContent className="sm:max-w-[480px]">
          <DialogHeader>
            <DialogTitle>Penyesuaian</DialogTitle>
            <DialogDescription>Positif untuk tambahan, negatif untuk pengurangan, atau pilih pembulatan otomatis</DialogDescription>
          </DialogHeader>
          {(() => {
            const baseBeforeAdjust = Math.round((billing?.final_amount || 0) - (billing?.adjust_amount || 0));
            const previewFinal = baseBeforeAdjust + (adjustAmount || 0);
            const roundingPresets = [
              { label: 'Puluhan terdekat', step: 10 },
              { label: 'Ratusan terdekat', step: 100 },
              { label: 'Lima ratusan terdekat', step: 500 },
              { label: 'Ribuan terdekat', step: 1000 },
            ];

            return (
              <div className="space-y-4">
                <div className="grid grid-cols-2 divide-x border bg-muted/30 text-xs">
                  <div className="px-3 py-2">
                    <div className="text-[10px] uppercase tracking-wider text-muted-foreground">Sebelum Penyesuaian</div>
                    <div className="font-mono font-semibold mt-0.5">{formatCurrency(baseBeforeAdjust)}</div>
                  </div>
                  <div className="px-3 py-2">
                    <div className="text-[10px] uppercase tracking-wider text-muted-foreground">Setelah Penyesuaian</div>
                    <div className="font-mono font-bold text-foreground mt-0.5">{formatCurrency(previewFinal)}</div>
                  </div>
                </div>

                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <Label className="text-xs">Pembulatan Otomatis</Label>
                    {adjustAmount !== 0 && (
                      <button
                        type="button"
                        onClick={() => {
                          setAdjustAmount(0);
                          setAdjustReason('');
                        }}
                        className="text-[11px] text-muted-foreground hover:text-foreground underline"
                      >
                        Reset ke 0
                      </button>
                    )}
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    {roundingPresets.map((preset) => {
                      const target = Math.ceil(baseBeforeAdjust / preset.step) * preset.step;
                      const diff = target - baseBeforeAdjust;
                      const isActive = adjustAmount === diff && diff !== 0;
                      const diffLabel =
                        diff === 0
                          ? 'Sudah bulat'
                          : `+${formatCurrency(diff)}`;

                      return (
                        <Button
                          key={preset.step}
                          type="button"
                          variant={isActive ? 'default' : 'outline'}
                          size="sm"
                          onClick={() => {
                            setAdjustAmount(diff);
                            setAdjustReason(`Pembulatan ${preset.label.toLowerCase()}`);
                          }}
                          className="h-auto py-2 px-2.5 flex flex-col items-start gap-0.5 text-left"
                        >
                          <span className="text-xs font-medium leading-tight">{preset.label}</span>
                          <span className={`text-[11px] font-mono ${isActive ? 'opacity-90' : 'text-muted-foreground'}`}>
                            {formatCurrency(target)} ({diffLabel})
                          </span>
                        </Button>
                      );
                    })}
                  </div>
                </div>

                <div className="space-y-2">
                  <Label>Jumlah Penyesuaian</Label>
                  <Input
                    type="number"
                    value={adjustAmount}
                    onChange={(e) => setAdjustAmount(parseFloat(e.target.value) || 0)}
                  />
                </div>
                <div className="space-y-2">
                  <Label>Alasan</Label>
                  <Textarea
                    value={adjustReason}
                    onChange={(e) => setAdjustReason(e.target.value)}
                    placeholder="Alasan penyesuaian..."
                  />
                </div>
              </div>
            );
          })()}
          <DialogFooter>
            <Button variant="outline" onClick={() => setAdjustDialogOpen(false)}>Batal</Button>
            <Button onClick={handleUpdateAdjust}>Simpan</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={cancelDialogOpen} onOpenChange={setCancelDialogOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Batalkan Tagihan</DialogTitle>
            <DialogDescription>Apakah Anda yakin?</DialogDescription>
          </DialogHeader>
          <div className="space-y-2">
            <Label>Alasan Pembatalan</Label>
            <Textarea value={cancelReason} onChange={(e) => setCancelReason(e.target.value)} placeholder="Alasan..." />
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setCancelDialogOpen(false)}>Kembali</Button>
            <Button variant="destructive" onClick={handleCancel} disabled={cancelling || !cancelReason}>
              {cancelling ? 'Membatalkan...' : 'Batalkan'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={voidPaymentDialogOpen} onOpenChange={setVoidPaymentDialogOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Batalkan Pembayaran</DialogTitle>
            <DialogDescription>Apakah Anda yakin ingin membatalkan pembayaran ini?</DialogDescription>
          </DialogHeader>
          <div className="space-y-2">
            <Label>Alasan Pembatalan</Label>
            <Textarea value={voidReason} onChange={(e) => setVoidReason(e.target.value)} placeholder="Alasan..." />
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => { setVoidPaymentDialogOpen(false); setSelectedPaymentId(null); setVoidReason(''); }}>
              Kembali
            </Button>
            <Button variant="destructive" onClick={handleVoidPayment} disabled={voidingPayment || !voidReason}>
              {voidingPayment ? 'Membatalkan...' : 'Batalkan Pembayaran'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* ===== KUNJUNGAN DRAWER ===== */}
      <Sheet open={visitsDialogOpen} onOpenChange={setVisitsDialogOpen}>
        <SheetContent className="flex h-full w-full flex-col gap-0 p-0 sm:max-w-3xl">
          <div className="flex flex-col border-b border-[var(--line)] bg-[var(--canvas)] px-5 py-3.5">
            <SheetHeader className="flex flex-row items-center gap-3 pr-8 space-y-0">
              <div className="size-8 rounded-[6px] bg-[var(--wa-tint)] text-[var(--wa)] border border-[var(--wa)]/15 flex items-center justify-center shrink-0">
                <Stethoscope className="size-4" />
              </div>
              <div className="min-w-0 space-y-0.5 text-left">
                <div className="flex items-center gap-2">
                  <SheetTitle>Riwayat Kunjungan</SheetTitle>
                  <Badge variant="secondary">
                    {(allVisits.length === 0 && visit ? 1 : allVisits.length)} Kunjungan
                  </Badge>
                </div>
                <p className="text-[11px] font-mono text-[var(--ink-3)] truncate">
                  {patient?.nama_lengkap || '-'} • {patient?.no_rm || '-'}
                  {billing?.billing_number ? ` • ${billing.billing_number}` : ''}
                </p>
              </div>
            </SheetHeader>
          </div>

          <div className="flex-1 overflow-y-auto p-5 bg-[var(--subtle)]">
            <DataTable
              columns={visitsColumns}
              data={allVisits.length <= 1 ? (allVisits.length === 0 && visit ? [visit] : allVisits) : allVisits}
              showSearch={true}
              showPagination={allVisits.length > 10}
              hideRowCount
            />
          </div>

          <div className="px-5 py-3 border-t border-[var(--line)] bg-[var(--canvas)] flex items-center justify-end">
            <Button type="button" variant="outline" size="sm" onClick={() => setVisitsDialogOpen(false)}>
              Tutup
            </Button>
          </div>
        </SheetContent>
      </Sheet>

      {/* ===== RIWAYAT PEMBAYARAN DRAWER ===== */}
      <Sheet open={paymentHistoryDialogOpen} onOpenChange={setPaymentHistoryDialogOpen}>
        <SheetContent className="flex h-full w-full flex-col gap-0 p-0 sm:max-w-3xl">
          <div className="flex flex-col border-b border-[var(--line)] bg-[var(--canvas)] px-5 py-3.5">
            <SheetHeader className="flex flex-row items-center gap-3 pr-8 space-y-0">
              <div className="size-8 rounded-[6px] bg-[var(--wa-tint)] text-[var(--wa)] border border-[var(--wa)]/15 flex items-center justify-center shrink-0">
                <Clock className="size-4" />
              </div>
              <div className="min-w-0 space-y-0.5 text-left">
                <div className="flex items-center gap-2">
                  <SheetTitle>Riwayat Pembayaran</SheetTitle>
                  <Badge variant="secondary">
                    {payments.length} Transaksi
                  </Badge>
                </div>
                <p className="text-[11px] font-mono text-[var(--ink-3)] truncate">
                  {patient?.nama_lengkap || '-'} • {patient?.no_rm || '-'}
                  {billing?.billing_number ? ` • ${billing.billing_number}` : ''}
                </p>
              </div>
            </SheetHeader>
          </div>

          <div className="flex-1 overflow-y-auto p-5 bg-[var(--subtle)]">
            {payments.length === 0 ? (
              <div className="rounded-[6px] border border-[var(--line)] bg-[var(--canvas)] flex flex-col items-center justify-center py-12 text-center">
                <Banknote className="h-8 w-8 text-[var(--ink-3)]/50 mb-2" />
                <p className="text-xs font-semibold text-[var(--ink)]">Belum ada transaksi</p>
                <p className="text-[11.5px] text-[var(--ink-3)] mt-0.5">
                  Tagihan ini belum memiliki riwayat pembayaran.
                </p>
              </div>
            ) : (
              <DataTable
                columns={paymentColumns}
                data={payments}
                showSearch={true}
                showPagination={payments.length > 10}
                hideRowCount
              />
            )}
          </div>

          <div className="px-5 py-3 border-t border-[var(--line)] bg-[var(--canvas)] flex items-center justify-end">
            <Button type="button" variant="outline" size="sm" onClick={() => setPaymentHistoryDialogOpen(false)}>
              Tutup
            </Button>
          </div>
        </SheetContent>
      </Sheet>

      {/* ========== ADD CASHIER ITEM MODAL ========== */}
      <Dialog open={addItemDialogOpen} onOpenChange={setAddItemDialogOpen}>
        <DialogContent className="sm:max-w-[500px]">
          <DialogHeader>
            <DialogTitle>Tambah Tindakan / Biaya Kasir</DialogTitle>
            <DialogDescription>
              Tambahkan tindakan medis atau biaya tambahan (mis. ambulan/transportasi) ke tagihan ini.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4">
            <div className="grid grid-cols-2 gap-2">
              <Button
                type="button"
                variant={addItemMode === 'manual' ? 'default' : 'outline'}
                size="sm"
                className="rounded-none text-xs"
                onClick={() => setAddItemMode('manual')}
              >
                Input Biaya Manual
              </Button>
              <Button
                type="button"
                variant={addItemMode === 'procedure' ? 'default' : 'outline'}
                size="sm"
                className="rounded-none text-xs"
                onClick={() => setAddItemMode('procedure')}
              >
                Dari Master Tindakan
              </Button>
            </div>

            {addItemMode === 'procedure' ? (
              <div className="space-y-1.5">
                <Label className="text-xs">Pilih Tindakan</Label>
                <Combobox
                  options={proceduresList.map((p) => ({
                    value: String(p.id),
                    label: `${p.code} - ${p.name}`,
                  }))}
                  value={selectedProcedureId}
                  onValueChange={setSelectedProcedureId}
                  placeholder="Pilih tindakan medis..."
                  searchPlaceholder="Ketik nama atau kode tindakan..."
                  emptyText="Tindakan tidak ditemukan."
                />
              </div>
            ) : (
              <div className="space-y-3">
                <div className="grid grid-cols-2 gap-3">
                  <div className="space-y-1.5">
                    <Label className="text-xs">Kategori</Label>
                    <Select value={manualItemType} onValueChange={(v) => setManualItemType(v as 'procedure' | 'other')}>
                      <SelectTrigger className="h-8 text-xs">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="other">Biaya Lainnya (Ambulan/dll)</SelectItem>
                        <SelectItem value="procedure">Tindakan</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="space-y-1.5">
                    <Label className="text-xs">Satuan</Label>
                    <Input
                      value={manualUnit}
                      onChange={(e) => setManualUnit(e.target.value)}
                      placeholder="kali / km / tindakan"
                      className="h-8 text-xs"
                    />
                  </div>
                </div>
                <div className="space-y-1.5">
                  <Label className="text-xs">Deskripsi Tindakan / Biaya</Label>
                  <Input
                    value={manualDescription}
                    onChange={(e) => setManualDescription(e.target.value)}
                    placeholder="Contoh: Transportasi Ambulan Jenazah"
                    className="h-8 text-xs"
                  />
                </div>
                <div className="space-y-1.5">
                  <Label className="text-xs">Harga Satuan (Rp)</Label>
                  <Input
                    type="number"
                    min={0}
                    value={manualUnitPrice}
                    onChange={(e) => setManualUnitPrice(Number(e.target.value) || 0)}
                    className="h-8 text-xs"
                  />
                </div>
              </div>
            )}

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label className="text-xs">Jumlah (Qty)</Label>
                <Input
                  type="number"
                  min={1}
                  value={manualQuantity}
                  onChange={(e) => setManualQuantity(Math.max(1, Number(e.target.value) || 1))}
                  className="h-8 text-xs"
                />
              </div>
              <div className="space-y-1.5">
                <Label className="text-xs">Penjamin Item</Label>
                <Select value={itemPayerType} onValueChange={(v) => setItemPayerType(v as 'inherit' | 'self_pay')}>
                  <SelectTrigger className="h-8 text-xs">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="self_pay">Bayar Mandiri (Pasien)</SelectItem>
                    <SelectItem value="inherit">
                      Ikut Penjamin Utama ({billing?.payment_method === 'bpjs' ? 'BPJS' : billing?.payment_method === 'insurance' ? 'Asuransi' : 'Tunai'})
                    </SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>
          </div>
          <DialogFooter>
            <Button type="button" variant="outline" size="sm" onClick={() => setAddItemDialogOpen(false)}>
              Batal
            </Button>
            <Button type="button" size="sm" onClick={handleSubmitAddItem} disabled={savingItem}>
              {savingItem && <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" />}
              Tambahkan
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <AlertDialog
        open={!!deleteItemTarget}
        onOpenChange={(open) => {
          if (!open) setDeleteItemTarget(null);
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Hapus Item Tagihan?</AlertDialogTitle>
            <AlertDialogDescription>
              Item <strong>{deleteItemTarget?.description}</strong> akan dihapus dari tagihan ini.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Batal</AlertDialogCancel>
            <AlertDialogAction
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
              onClick={handleConfirmDeleteItem}
            >
              Hapus
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </PageShell>
  );
}
