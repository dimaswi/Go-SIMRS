import { PageShell, PageHeader, PageToolbar, FilterBar, FilterPill, PageContent } from '@/components/layout/page-shell';
import { useEffect, useState, useCallback, useMemo } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { DataTable } from '@/components/ui/data-table';
import { type ColumnDef } from '@/components/ui/data-table-utils';
import { billingApi } from '@/lib/api';
import { useToast } from '@/hooks/use-toast';
import { setPageTitle } from '@/lib/page-title';
import {
  Loader2,
  ArrowRight,
  Banknote,
  Shield,
  Heart,
  RefreshCw,
  Volume2,
  Monitor,
} from 'lucide-react';
import { queueSharedAnnouncement } from '@/lib/shared-queue-announcer';
import { spellQueueNumberForSpeech } from '@/components/queue-display/display-media-panel';
import { format, isToday, isYesterday } from 'date-fns';
import { id as localeId } from 'date-fns/locale';

interface BillableRegistration {
  id: number;
  ID?: number;
  registration_number: string;
  queue_number?: string;
  queue?: {
    id: number;
    queue_number: string;
  };
  cashier_called_at?: string;
  registration_type: string;
  status: string;
  payment_method: string;
  bpjs_number?: string;
  insurance_name?: string;
  created_at?: string;
  CreatedAt?: string;
  registration_date?: string;
  patient?: {
    id: number;
    no_rm: string;
    nama_lengkap: string;
  };
  visit_count: number;
  main_visit_id?: number;
  main_visit_type?: string;
  main_room_name?: string;
  has_billing?: boolean;
  billing_id?: number;
  billing_status?: string;
  billing_number?: string;
  total_amount?: number;
  remaining_amount?: number;
}

type TabFilter = 'all' | 'need_billing' | 'need_payment' | 'paid';

const BILLING_DEFAULT_TAB: TabFilter = 'all';

const normalizeBillingTab = (value: string | null | undefined): TabFilter => {
  switch (value) {
    case 'need_billing':
    case 'need_payment':
    case 'paid':
      return value;
    default:
      return BILLING_DEFAULT_TAB;
  }
};

const visitTypeLabels: Record<string, string> = {
  outpatient: 'Rawat Jalan',
  inpatient: 'Rawat Inap',
  emergency: 'UGD',
  surgery: 'Operasi',
  pharmacy_otc: 'Apotek (OTC)',
};

export default function BillingIndex() {
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const { toast } = useToast();
  const [registrations, setRegistrations] = useState<BillableRegistration[]>([]);
  const [loading, setLoading] = useState(true);
  const [callingRegId, setCallingRegId] = useState<number | null>(null);
  const [activeTab, setActiveTab] = useState<TabFilter>(() => normalizeBillingTab(searchParams.get('statusView')));

  useEffect(() => {
    const nextTab = normalizeBillingTab(searchParams.get('statusView'));
    setActiveTab((prev) => (prev === nextTab ? prev : nextTab));
  }, [searchParams]);

  useEffect(() => {
    const nextParams = new URLSearchParams(searchParams);

    if (activeTab !== BILLING_DEFAULT_TAB) nextParams.set('statusView', activeTab);
    else nextParams.delete('statusView');

    if (nextParams.toString() !== searchParams.toString()) {
      setSearchParams(nextParams, { replace: true });
    }
  }, [activeTab, searchParams, setSearchParams]);

  const loadData = useCallback(async () => {
    try {
      setLoading(true);
      const response = await billingApi.getBillableRegistrations({ limit: 50 });
      setRegistrations(response.data || []);
    } catch {
      toast({
        variant: 'destructive',
        title: 'Error',
        description: 'Gagal memuat data.',
      });
    } finally {
      setLoading(false);
    }
  }, [toast]);

  useEffect(() => {
    setPageTitle('Kasir');
    loadData();
  }, [loadData]);

  const handleCallCashier = useCallback(async (registration: BillableRegistration) => {
    const regId = registration.id || registration.ID;
    if (!regId) return;
    setCallingRegId(regId);
    try {
      const response = await billingApi.callCashier(regId);
      const queueNumber =
        response.data?.queue_number ||
        registration.queue_number ||
        registration.queue?.queue_number ||
        registration.registration_number;
      const calledAt = response.data?.called_at || new Date().toISOString();

      if (queueNumber) {
        queueSharedAnnouncement({
          id: `cashier-${regId}-${calledAt}`,
          kind: 'counter',
          speechText: `Nomor antrean ${spellQueueNumberForSpeech(queueNumber)}. Silakan menuju Kasir.`,
        });
      }

      toast({
        title: registration.cashier_called_at ? 'Antrian Kasir Dipanggil Ulang' : 'Antrian Kasir Dipanggil',
        description: `Nomor antrean ${queueNumber} - ${registration.patient?.nama_lengkap || '-'}`,
      });
      loadData();
    } catch (error: any) {
      toast({
        variant: 'destructive',
        title: 'Error',
        description: error?.response?.data?.error || 'Gagal memanggil antrean kasir',
      });
    } finally {
      setCallingRegId(null);
    }
  }, [loadData, toast]);

  const formatCurrency = (amount?: number) => {
    if (!amount && amount !== 0) return '-';
    return new Intl.NumberFormat('id-ID', {
      style: 'currency',
      currency: 'IDR',
      minimumFractionDigits: 0,
    }).format(amount);
  };

  const formatSmartDate = (dateString?: string) => {
    if (!dateString) return '-';
    const date = new Date(dateString);
    if (isToday(date)) return `Hari ini, ${format(date, 'HH:mm', { locale: localeId })}`;
    if (isYesterday(date)) return `Kemarin, ${format(date, 'HH:mm', { locale: localeId })}`;
    return format(date, 'dd MMM yyyy, HH:mm', { locale: localeId });
  };

  const filtered = useMemo(() => {
    let data = [...registrations];

    switch (activeTab) {
      case 'need_billing':
        data = data.filter((registration) => !registration.has_billing);
        break;
      case 'need_payment':
        data = data.filter((registration) => registration.has_billing && registration.billing_status !== 'paid' && registration.billing_status !== 'cancelled');
        break;
      case 'paid':
        data = data.filter((registration) => registration.has_billing && registration.billing_status === 'paid');
        break;
      default:
        break;
    }

    // Sort partially paid bills to the top
    data.sort((a, b) => {
      const aPartial = a.billing_status === 'partial' ? 1 : 0;
      const bPartial = b.billing_status === 'partial' ? 1 : 0;

      if (aPartial !== bPartial) {
        return bPartial - aPartial;
      }

      // Secondary sort: by creation time (newest first)
      const dateA = a.registration_date || a.created_at || a.CreatedAt;
      const dateB = b.registration_date || b.created_at || b.CreatedAt;
      const aTime = dateA ? new Date(dateA).getTime() : 0;
      const bTime = dateB ? new Date(dateB).getTime() : 0;

      return bTime - aTime;
    });

    return data;
  }, [activeTab, registrations]);

  const stats = useMemo(() => {
    const needBilling = registrations.filter((registration) => !registration.has_billing).length;
    const needPayment = registrations.filter((registration) => registration.has_billing && registration.billing_status !== 'paid' && registration.billing_status !== 'cancelled').length;
    const paid = registrations.filter((registration) => registration.has_billing && registration.billing_status === 'paid').length;

    return {
      all: registrations.length,
      needBilling,
      needPayment,
      paid,
    };
  }, [registrations]);

  const tabs: { key: TabFilter; label: string; count: number }[] = [
    { key: 'all', label: 'Semua', count: stats.all },
    { key: 'need_billing', label: 'Perlu Tagihan', count: stats.needBilling },
    { key: 'need_payment', label: 'Belum Bayar', count: stats.needPayment },
    { key: 'paid', label: 'Lunas', count: stats.paid },
  ];

  const PaymentMethodIcon = ({ method }: { method: string }) => {
    switch (method) {
      case 'bpjs':
        return <Shield className="h-3.5 w-3.5" />;
      case 'insurance':
        return <Heart className="h-3.5 w-3.5" />;
      default:
        return <Banknote className="h-3.5 w-3.5" />;
    }
  };

  const paymentMethodLabel = (method: string) => {
    switch (method) {
      case 'bpjs':
        return 'BPJS';
      case 'insurance':
        return 'Asuransi';
      default:
        return 'Tunai';
    }
  };

  const getBillingStatusStyle = (registration: BillableRegistration) => {
    if (!registration.has_billing) {
      if (registration.status === 'completed' || registration.status === 'discharged') {
        return { label: 'Perlu Tagihan', variant: 'warning' as const, className: '' };
      }

      return { label: 'Bisa Ditagih', variant: 'warning' as const, className: '' };
    }

    switch (registration.billing_status) {
      case 'draft':
        return { label: 'Draft', variant: 'secondary' as const, className: '' };
      case 'pending':
        return { label: 'Menunggu Bayar', variant: 'warning' as const, className: '' };
      case 'partial':
        return { label: 'Sebagian', variant: 'info' as const, className: '' };
      case 'paid':
        return { label: 'Lunas', variant: 'success' as const, className: '' };
      case 'cancelled':
        return { label: 'Batal', variant: 'destructive' as const, className: '' };
      default:
        return { label: registration.billing_status || '', variant: 'secondary' as const, className: '' };
    }
  };

  const billingColumns: ColumnDef<BillableRegistration>[] = [
    {
      id: 'queue_number',
      accessorFn: (registration) => registration.queue_number || registration.queue?.queue_number || '',
      header: 'Antrian',
      cell: ({ row }) => {
        const queueNum = row.original.queue_number || row.original.queue?.queue_number;
        if (!queueNum) {
          return <span className="text-xs font-mono text-[var(--ink-3)]">-</span>;
        }
        return (
          <Badge variant="outline" className="font-mono font-bold">
            {queueNum}
          </Badge>
        );
      },
    },
    {
      id: 'patient',
      accessorFn: (registration) => [
        registration.queue_number || registration.queue?.queue_number,
        registration.patient?.nama_lengkap,
        registration.patient?.no_rm,
        registration.registration_number,
        registration.billing_number,
      ].filter(Boolean).join(' '),
      header: 'Pasien',
      cell: ({ row }) => {
        const registration = row.original;
        const name = registration.patient?.nama_lengkap || 'Pasien tanpa nama';
        const rm = registration.patient?.no_rm || '-';
        const tooltip = [name, `RM ${rm}`, registration.registration_number, registration.billing_number].filter(Boolean).join(' · ');

        return (
          <div className="inline-flex items-center gap-1.5 max-w-[230px]" title={tooltip}>
            <span className="font-medium text-[var(--ink)] truncate">{name}</span>
            <span className="font-mono text-[11px] text-[var(--ink-3)] shrink-0">{rm}</span>
          </div>
        );
      },
    },
    {
      id: 'service',
      accessorFn: (registration) => [
        visitTypeLabels[registration.main_visit_type || registration.registration_type] || registration.main_visit_type || registration.registration_type,
        registration.main_room_name,
        registration.registration_date || registration.created_at || registration.CreatedAt,
      ].filter(Boolean).join(' '),
      header: 'Layanan',
      cell: ({ row }) => {
        const registration = row.original;
        const visitLabel = visitTypeLabels[registration.main_visit_type || registration.registration_type] || registration.main_visit_type || registration.registration_type || '-';
        const roomName = registration.main_room_name || visitLabel;
        const dateStr = formatSmartDate(registration.registration_date || registration.created_at || registration.CreatedAt);

        return (
          <div className="inline-flex items-center gap-1.5 max-w-[220px]" title={`${visitLabel} · ${roomName} · ${dateStr}`}>
            <span className="font-medium text-[var(--ink)] truncate">{roomName}</span>
            <span className="font-mono text-[11px] text-[var(--ink-3)] shrink-0">{dateStr}</span>
          </div>
        );
      },
    },
    {
      accessorKey: 'payment_method',
      header: 'Bayar',
      cell: ({ row }) => {
        const registration = row.original;

        return (
          <Badge variant="outline" className="inline-flex gap-1">
            <PaymentMethodIcon method={registration.payment_method} />
            {paymentMethodLabel(registration.payment_method)}
          </Badge>
        );
      },
    },
    {
      accessorKey: 'total_amount',
      header: 'Total',
      cell: ({ row }) => {
        const registration = row.original;
        const hasRemaining = Boolean(registration.has_billing && (registration.remaining_amount || 0) > 0);

        return (
          <div className="inline-flex items-center gap-1.5 font-mono tabular-nums" title={hasRemaining ? `Sisa ${formatCurrency(registration.remaining_amount)}` : undefined}>
            <span className="font-medium text-[var(--ink)]">{formatCurrency(registration.total_amount)}</span>
            {hasRemaining && (
              <span className="text-[11px] text-[var(--danger)]">
                (-{formatCurrency(registration.remaining_amount)})
              </span>
            )}
          </div>
        );
      },
    },
    {
      id: 'status',
      accessorFn: (registration) => getBillingStatusStyle(registration).label,
      header: 'Status',
      cell: ({ row }) => {
        const statusStyle = getBillingStatusStyle(row.original);

        return (
          <Badge variant={statusStyle.variant} className={statusStyle.className}>
            {statusStyle.label}
          </Badge>
        );
      },
    },
    {
      id: 'actions',
      header: 'Aksi',
      cell: ({ row }) => {
        const registration = row.original;
        const regId = registration.id || registration.ID;
        const detailPath = registration.main_visit_id
          ? `/billing/${registration.main_visit_id}`
          : registration.billing_id && registration.registration_type === 'pharmacy_otc'
            ? `/billing/${registration.billing_id}?type=otc`
            : null;
        const canCall = registration.billing_status !== 'paid' && registration.billing_status !== 'cancelled' && Boolean(regId);
        const isCalling = Boolean(regId && callingRegId === regId);

        return (
          <div className="inline-flex items-center gap-1">
            {canCall && (
              <Button
                variant={registration.cashier_called_at ? 'outline' : 'default'}
                size="xs"
                onClick={() => handleCallCashier(registration)}
                disabled={isCalling}
                title={registration.cashier_called_at ? 'Panggil ulang ke Kasir' : 'Panggil pasien ke Kasir'}
              >
                {isCalling ? (
                  <Loader2 className="size-3 animate-spin" />
                ) : (
                  <Volume2 className="size-3" />
                )}
                {registration.cashier_called_at ? 'Ulang' : 'Panggil'}
              </Button>
            )}
            {detailPath ? (
              <Button variant="outline" size="xs" onClick={() => navigate(detailPath)}>
                Buka
                <ArrowRight className="size-3" />
              </Button>
            ) : (
              <span className="text-xs text-[var(--ink-3)]">-</span>
            )}
          </div>
        );
      },
    },
  ];

  return (
    <PageShell>
      <PageHeader
        title="Kasir"
        description="Kelola tagihan, panggilan antrean, dan pembayaran pasien"
        count={filtered.length}
        actions={
          <div className="flex items-center gap-2">
            <Button
              variant="outline"
              size="sm"
              className="h-8 rounded-none text-xs"
              onClick={() => window.open('/queue-display/cashier', '_blank')}
            >
              <Monitor className="mr-1.5 h-3.5 w-3.5" />
              Display Kasir
            </Button>
            <Button variant="outline" size="icon" className="h-8 w-8 rounded-none" onClick={loadData}>
              <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
            </Button>
          </div>
        }
      />

      <PageToolbar>
        <FilterBar>
          {tabs.map((tab) => (
            <FilterPill
              key={tab.key}
              active={activeTab === tab.key}
              onClick={() => setActiveTab(tab.key)}
              count={tab.count}
            >
              {tab.label}
            </FilterPill>
          ))}
        </FilterBar>
      </PageToolbar>

      <PageContent noPadding>
        <DataTable
          columns={billingColumns}
          data={filtered}
          loading={loading}
          searchPlaceholder="Cari antrian, pasien, No. RM, no. registrasi, atau no. billing..."
          hideRowCount
        />
      </PageContent>
    </PageShell>
  );
}
