import { useState, useEffect, useCallback, useMemo } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { suppliersApi, type Supplier } from "@/lib/api/suppliers";
import {
  purchasePaymentMethodLabels,
  purchasePaymentStatusLabels,
  purchasesApi,
  type Purchase,
} from "@/lib/api/stock-requests";
import { usePermission } from "@/hooks/usePermission";
import { useToast } from "@/hooks/use-toast";
import { setPageTitle } from "@/lib/page-title";
import { PageShell, PageHeader, PageContent } from "@/components/layout/page-shell";
import {
  Loader2,
  Pencil,
  Building2,
  AlertTriangle,
} from "lucide-react";

export default function SupplierShow() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { hasPermission } = usePermission();
  const { toast } = useToast();

  const [loading, setLoading] = useState(true);
  const [supplier, setSupplier] = useState<Supplier | null>(null);
  const [supplierPurchases, setSupplierPurchases] = useState<Purchase[]>([]);

  const loadData = useCallback(async () => {
    try {
      const [supplierResponse, purchasesResponse] = await Promise.all([
        suppliersApi.getById(Number(id)),
        purchasesApi.getAll({ limit: 500 }),
      ]);

      const supplierData = supplierResponse.data.data;
      setSupplier(supplierData);

      const allPurchases = purchasesResponse.data.data || [];
      const filteredPurchases = allPurchases.filter((purchase: Purchase) => {
        if (supplierData.id && purchase.supplier_id) {
          return purchase.supplier_id === supplierData.id;
        }

        return (purchase.supplier?.name || purchase.supplier_name || "").trim().toLowerCase() === supplierData.name.trim().toLowerCase();
      });

      setSupplierPurchases(filteredPurchases);
      setPageTitle(`Supplier - ${supplierData.name}`);
    } catch {
      toast({
        variant: "destructive",
        title: "Error!",
        description: "Gagal memuat data supplier.",
      });
      navigate("/suppliers");
    } finally {
      setLoading(false);
    }
  }, [id, toast, navigate]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const payablePurchases = useMemo(
    () => supplierPurchases.filter((purchase) => (purchase.remaining_amount || 0) > 0),
    [supplierPurchases]
  );

  const overduePurchases = useMemo(
    () => payablePurchases.filter((purchase) => purchase.payment_status === "overdue"),
    [payablePurchases]
  );

  const outstandingTotal = useMemo(
    () => payablePurchases.reduce((sum, purchase) => sum + (purchase.remaining_amount || 0), 0),
    [payablePurchases]
  );

  const paidTotal = useMemo(
    () => supplierPurchases.reduce((sum, purchase) => sum + (purchase.paid_amount || 0), 0),
    [supplierPurchases]
  );

  const totalPurchaseValue = useMemo(
    () => supplierPurchases.reduce((sum, purchase) => sum + (purchase.total_amount || 0), 0),
    [supplierPurchases]
  );

  const latestPurchases = useMemo(
    () =>
      [...supplierPurchases].sort((left, right) => {
        const leftDate = new Date(left.invoice_date || left.order_date || left.created_at).getTime();
        const rightDate = new Date(right.invoice_date || right.order_date || right.created_at).getTime();
        return rightDate - leftDate;
      }),
    [supplierPurchases]
  );

  const formatCurrency = (amount: number | undefined) => `Rp ${(amount || 0).toLocaleString("id-ID")}`;

  const formatDate = (date?: string) => {
    if (!date) return "-";
    return new Date(date).toLocaleDateString("id-ID", {
      day: "numeric",
      month: "short",
      year: "numeric",
    });
  };

  const paymentStatusColors: Record<string, string> = {
    unpaid: "bg-neutral-100 text-neutral-800 border-neutral-300 dark:bg-neutral-800 dark:text-neutral-200 dark:border-neutral-700",
    partial: "bg-amber-50 text-amber-800 border-amber-200 dark:bg-amber-950/40 dark:text-amber-200 dark:border-amber-800",
    paid: "bg-emerald-50 text-emerald-800 border-emerald-200 dark:bg-emerald-950/40 dark:text-emerald-200 dark:border-emerald-800",
    overdue: "bg-rose-50 text-rose-800 border-rose-200 dark:bg-rose-950/40 dark:text-rose-200 dark:border-rose-800",
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center h-full">
        <Loader2 className="h-8 w-8 animate-spin text-primary" />
      </div>
    );
  }

  if (!supplier) {
    return (
      <div className="flex flex-col items-center justify-center h-full gap-4">
        <AlertTriangle className="h-10 w-10 text-destructive" />
        <p className="text-sm text-muted-foreground">Data tidak ditemukan</p>
        <Button onClick={() => navigate("/suppliers")} className="rounded-none h-8 text-xs">
          Kembali ke Daftar
        </Button>
      </div>
    );
  }

  return (
    <PageShell>
      <PageHeader
        title={supplier.name}
        description={`Kode: ${supplier.code || "-"}`}
        icon={Building2}
        onBack={() => navigate("/suppliers")}
        badges={
          <Badge
            className={
              supplier.is_active
                ? "rounded-none bg-neutral-900 text-white dark:bg-white dark:text-neutral-900 border-0 text-[10px] font-bold uppercase tracking-wider px-2 py-0.5"
                : "rounded-none bg-neutral-200 text-neutral-600 dark:bg-neutral-800 dark:text-neutral-400 border-0 text-[10px] font-bold uppercase tracking-wider px-2 py-0.5"
            }
          >
            {supplier.is_active ? "Aktif" : "Non-Aktif"}
          </Badge>
        }
        actions={
          hasPermission("suppliers.update") ? (
            <Button
              variant="outline"
              size="sm"
              onClick={() => navigate(`/suppliers/${id}/edit`)}
              className="rounded-none h-8 px-3 text-xs font-medium gap-1.5"
            >
              <Pencil className="h-3.5 w-3.5" />
              Edit
            </Button>
          ) : undefined
        }
      />

      <PageContent noPadding className="flex-none min-w-0">
        <div className="divide-y divide-neutral-200 dark:divide-neutral-800">
          {/* Ringkasan */}
          <section className="p-4 sm:p-5 space-y-4">
            <div className="border-l-2 border-neutral-900 dark:border-neutral-100 pl-2.5 text-xs font-bold uppercase tracking-wider text-neutral-900 dark:text-neutral-100">
              Informasi Supplier & Kontak
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-px bg-neutral-200 dark:bg-neutral-800 border border-neutral-200 dark:border-neutral-800">
              <div className="bg-background px-3.5 py-2.5">
                <div className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">Nama Supplier</div>
                <div className="mt-1 text-xs font-semibold text-foreground">{supplier.name}</div>
                <div className="text-[11px] font-mono text-muted-foreground mt-0.5">{supplier.code}</div>
              </div>
              <div className="bg-background px-3.5 py-2.5">
                <div className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">Telepon</div>
                <div className="mt-1 text-xs font-mono text-foreground">{supplier.phone || "-"}</div>
              </div>
              <div className="bg-background px-3.5 py-2.5">
                <div className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">Email</div>
                <div className="mt-1 text-xs text-foreground break-all">{supplier.email || "-"}</div>
              </div>
              <div className="bg-background px-3.5 py-2.5">
                <div className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">NPWP</div>
                <div className="mt-1 text-xs font-mono text-foreground">{supplier.npwp || "-"}</div>
              </div>
              <div className="bg-background px-3.5 py-2.5 sm:col-span-2">
                <div className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">Alamat</div>
                <div className="mt-1 text-xs text-foreground">{supplier.address || "-"}</div>
              </div>
              <div className="bg-background px-3.5 py-2.5">
                <div className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">Nama PIC</div>
                <div className="mt-1 text-xs font-medium text-foreground">{supplier.contact_person || "-"}</div>
              </div>
              <div className="bg-background px-3.5 py-2.5">
                <div className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">No. HP PIC</div>
                <div className="mt-1 text-xs font-mono text-foreground">{supplier.contact_phone || "-"}</div>
              </div>
            </div>
          </section>

          {/* Informasi Bank & Catatan */}
          <section className="p-4 sm:p-5 space-y-4">
            <div className="border-l-2 border-neutral-900 dark:border-neutral-100 pl-2.5 text-xs font-bold uppercase tracking-wider text-neutral-900 dark:text-neutral-100">
              Informasi Bank{supplier.notes ? " & Catatan" : ""}
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-px bg-neutral-200 dark:bg-neutral-800 border border-neutral-200 dark:border-neutral-800">
              <div className="bg-background px-3.5 py-2.5">
                <div className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">Nama Bank</div>
                <div className="mt-1 text-xs font-medium text-foreground">{supplier.bank_name || "-"}</div>
              </div>
              <div className="bg-background px-3.5 py-2.5">
                <div className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">Nomor Rekening</div>
                <div className="mt-1 text-xs font-mono text-foreground">{supplier.bank_account || "-"}</div>
              </div>
              <div className="bg-background px-3.5 py-2.5">
                <div className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">Atas Nama</div>
                <div className="mt-1 text-xs font-medium text-foreground">{supplier.bank_account_name || "-"}</div>
              </div>
            </div>

            {supplier.notes && (
              <div className="border border-neutral-200 dark:border-neutral-800 bg-neutral-50/40 dark:bg-neutral-900/20 px-3.5 py-2.5">
                <div className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">Catatan</div>
                <p className="mt-1 text-xs text-foreground whitespace-pre-wrap">{supplier.notes}</p>
              </div>
            )}
          </section>

          {/* Ledger Hutang Supplier */}
          <section className="p-4 sm:p-5 space-y-4 min-w-0">
            <div className="flex items-center justify-between gap-2">
              <div className="border-l-2 border-neutral-900 dark:border-neutral-100 pl-2.5 text-xs font-bold uppercase tracking-wider text-neutral-900 dark:text-neutral-100">
                Ledger Hutang Supplier
              </div>
              <span className="text-[11px] font-mono text-muted-foreground">
                {supplierPurchases.length} dokumen pembelian
              </span>
            </div>

            <div className="grid grid-cols-2 lg:grid-cols-4 gap-px bg-neutral-200 dark:bg-neutral-800 border border-neutral-200 dark:border-neutral-800">
              <div className="bg-background px-3.5 py-2.5">
                <div className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">Total Pembelian</div>
                <div className="mt-1 text-sm font-bold font-mono text-foreground">{formatCurrency(totalPurchaseValue)}</div>
              </div>
              <div className="bg-background px-3.5 py-2.5">
                <div className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">Total Dibayar</div>
                <div className="mt-1 text-sm font-bold font-mono text-emerald-600">{formatCurrency(paidTotal)}</div>
              </div>
              <div className="bg-background px-3.5 py-2.5">
                <div className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">Outstanding ({payablePurchases.length})</div>
                <div className="mt-1 text-sm font-bold font-mono text-amber-600">{formatCurrency(outstandingTotal)}</div>
              </div>
              <div className="bg-background px-3.5 py-2.5">
                <div className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">Overdue ({overduePurchases.length} Dok)</div>
                <div className="mt-1 text-sm font-bold font-mono text-rose-600">
                  {formatCurrency(overduePurchases.reduce((sum, purchase) => sum + (purchase.remaining_amount || 0), 0))}
                </div>
              </div>
            </div>

            {latestPurchases.length === 0 ? (
              <div className="border border-dashed border-neutral-300 dark:border-neutral-700 px-4 py-8 text-center text-xs text-muted-foreground">
                Belum ada pembelian yang terhubung ke supplier ini.
              </div>
            ) : (
              <div className="border border-neutral-200 dark:border-neutral-800 overflow-x-auto">
                <table className="w-full border-collapse text-xs">
                  <thead>
                    <tr className="bg-neutral-50 dark:bg-neutral-900 border-b border-neutral-200 dark:border-neutral-800 text-[10px] font-semibold uppercase tracking-wider text-neutral-600 dark:text-neutral-400">
                      <th className="py-2 px-3 text-left">No. Pembelian</th>
                      <th className="py-2 px-3 text-left">Faktur</th>
                      <th className="py-2 px-3 text-left">Metode</th>
                      <th className="py-2 px-3 text-right">Total</th>
                      <th className="py-2 px-3 text-right">Dibayar</th>
                      <th className="py-2 px-3 text-right">Sisa</th>
                      <th className="py-2 px-3 text-left">Status</th>
                      <th className="py-2 px-3 text-right">Aksi</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-neutral-200 dark:divide-neutral-800">
                    {latestPurchases.map((purchase) => (
                      <tr key={purchase.id} className="hover:bg-neutral-50/70 dark:hover:bg-neutral-900/30">
                        <td className="py-2 px-3">
                          <div className="font-mono font-semibold text-foreground">{purchase.purchase_number}</div>
                          <div className="text-[11px] text-muted-foreground">{formatDate(purchase.order_date || purchase.created_at)}</div>
                        </td>
                        <td className="py-2 px-3">
                          <div>{purchase.invoice_number || "-"}</div>
                          <div className="text-[11px] text-muted-foreground">JT {formatDate(purchase.due_date)}</div>
                        </td>
                        <td className="py-2 px-3">
                          <div>{purchasePaymentMethodLabels[purchase.payment_method] || purchase.payment_method || "-"}</div>
                          <div className="text-[11px] text-muted-foreground">Termin {purchase.payment_term_days || 0} hari</div>
                        </td>
                        <td className="py-2 px-3 text-right font-mono font-medium">{formatCurrency(purchase.total_amount)}</td>
                        <td className="py-2 px-3 text-right font-mono text-emerald-600">{formatCurrency(purchase.paid_amount)}</td>
                        <td className="py-2 px-3 text-right font-mono text-amber-600">{formatCurrency(purchase.remaining_amount)}</td>
                        <td className="py-2 px-3">
                          <Badge
                            variant="outline"
                            className={`rounded-none text-[10px] font-semibold px-1.5 py-0.5 ${paymentStatusColors[purchase.payment_status] || paymentStatusColors.unpaid}`}
                          >
                            {purchasePaymentStatusLabels[purchase.payment_status] || purchase.payment_status}
                          </Badge>
                        </td>
                        <td className="py-2 px-3 text-right">
                          <Button
                            variant="outline"
                            size="sm"
                            onClick={() => navigate(`/purchases/${purchase.id}`)}
                            className="rounded-none h-7 px-2.5 text-[11px]"
                          >
                            Detail
                          </Button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        </div>
      </PageContent>
    </PageShell>
  );
}
