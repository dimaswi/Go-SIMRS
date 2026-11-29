import { useState, useEffect, useCallback } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Combobox, type ComboboxOption } from "@/components/ui/combobox";
import {
  inventoriesApi,
  type Inventory,
  type InventoryItem,
  type InventoryTransaction,
  type InventoryCategory,
  type InventoryCondition,
  type InventoryStatus,
  inventoryCategoryLabels,
  inventoryConditionLabels,
  inventoryStatusLabels,
  inventoryItemGroupLabels,
  inventoryItemScopeLabels,
} from "@/lib/api/inventories";
import { usePermission } from "@/hooks/usePermission";
import { useToast } from "@/hooks/use-toast";
import { ConfirmDialog } from "@/components/confirm-dialog";
import { setPageTitle } from "@/lib/page-title";
import { PageShell, PageHeader, PageContent } from "@/components/layout/page-shell";
import {
  Loader2,
  Pencil,
  Package,
  Plus,
  Trash2,
  ArrowUpCircle,
  ArrowDownCircle,
  RefreshCw,
  XCircle,
  Check,
  X,
  ShoppingCart,
  ClipboardList,
  Send,
  FileText,
} from "lucide-react";

const categoryColors: Record<InventoryCategory, string> = {
  medical: "bg-rose-50 text-rose-800 border-rose-200 dark:bg-rose-950/40 dark:text-rose-200 dark:border-rose-800",
  non_medical: "bg-blue-50 text-blue-800 border-blue-200 dark:bg-blue-950/40 dark:text-blue-200 dark:border-blue-800",
  consumable: "bg-amber-50 text-amber-800 border-amber-200 dark:bg-amber-950/40 dark:text-amber-200 dark:border-amber-800",
  equipment: "bg-emerald-50 text-emerald-800 border-emerald-200 dark:bg-emerald-950/40 dark:text-emerald-200 dark:border-emerald-800",
  furniture: "bg-purple-50 text-purple-800 border-purple-200 dark:bg-purple-950/40 dark:text-purple-200 dark:border-purple-800",
  electronic: "bg-cyan-50 text-cyan-800 border-cyan-200 dark:bg-cyan-950/40 dark:text-cyan-200 dark:border-cyan-800",
  infrastructure: "bg-neutral-100 text-neutral-800 border-neutral-300 dark:bg-neutral-800 dark:text-neutral-200 dark:border-neutral-700",
};

const conditionColors: Record<InventoryCondition, string> = {
  new: "bg-emerald-50 text-emerald-800 border-emerald-200 dark:bg-emerald-950/40 dark:text-emerald-200",
  good: "bg-blue-50 text-blue-800 border-blue-200 dark:bg-blue-950/40 dark:text-blue-200",
  fair: "bg-amber-50 text-amber-800 border-amber-200 dark:bg-amber-950/40 dark:text-amber-200",
  damaged: "bg-orange-50 text-orange-800 border-orange-200 dark:bg-orange-950/40 dark:text-orange-200",
  broken: "bg-rose-50 text-rose-800 border-rose-200 dark:bg-rose-950/40 dark:text-rose-200",
  disposed: "bg-neutral-100 text-neutral-800 border-neutral-300 dark:bg-neutral-800 dark:text-neutral-200",
};

const statusColors: Record<InventoryStatus, string> = {
  available: "bg-emerald-50 text-emerald-800 border-emerald-200 dark:bg-emerald-950/40 dark:text-emerald-200",
  in_use: "bg-blue-50 text-blue-800 border-blue-200 dark:bg-blue-950/40 dark:text-blue-200",
  maintenance: "bg-amber-50 text-amber-800 border-amber-200 dark:bg-amber-950/40 dark:text-amber-200",
  reserved: "bg-purple-50 text-purple-800 border-purple-200 dark:bg-purple-950/40 dark:text-purple-200",
  disposed: "bg-neutral-100 text-neutral-800 border-neutral-300 dark:bg-neutral-800 dark:text-neutral-200",
};

const conditionOptions: ComboboxOption[] = [
  { value: "new", label: "Baru" },
  { value: "good", label: "Baik" },
  { value: "fair", label: "Cukup" },
  { value: "damaged", label: "Rusak Ringan" },
  { value: "broken", label: "Rusak Berat" },
  { value: "disposed", label: "Dihapuskan" },
];

const statusOptions: ComboboxOption[] = [
  { value: "available", label: "Tersedia" },
  { value: "in_use", label: "Sedang Digunakan" },
  { value: "maintenance", label: "Dalam Perawatan" },
  { value: "reserved", label: "Direservasi" },
  { value: "disposed", label: "Dihapuskan" },
];

export default function InventoryShow() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { hasPermission } = usePermission();
  const { toast } = useToast();

  const [loading, setLoading] = useState(true);
  const [inventory, setInventory] = useState<Inventory | null>(null);
  const [items, setItems] = useState<InventoryItem[]>([]);
  const [transactions, setTransactions] = useState<InventoryTransaction[]>([]);

  const [itemDialogOpen, setItemDialogOpen] = useState(false);
  const [itemLoading, setItemLoading] = useState(false);
  const [itemForm, setItemForm] = useState({
    serial_number: "",
    asset_number: "",
    barcode: "",
    condition: "new" as InventoryCondition,
    status: "available" as InventoryStatus,
    purchase_price: 0,
    supplier: "",
    notes: "",
  });

  const [deleteDialogOpen, setDeleteDialogOpen] = useState(false);
  const [itemToDelete, setItemToDelete] = useState<number | null>(null);

  const loadData = useCallback(async () => {
    try {
      const [inventoryRes, itemsRes, transactionsRes] = await Promise.all([
        inventoriesApi.getById(Number(id)),
        inventoriesApi.getItems(Number(id)),
        inventoriesApi.getTransactions(Number(id)),
      ]);

      setInventory(inventoryRes.data.data);
      setItems(itemsRes.data.data || []);
      setTransactions(transactionsRes.data.data || []);
    } catch {
      toast({
        variant: "destructive",
        title: "Error!",
        description: "Gagal memuat data inventaris.",
      });
      navigate("/inventories");
    } finally {
      setLoading(false);
    }
  }, [id, toast, navigate]);

  useEffect(() => {
    setPageTitle("Detail Inventaris");
    loadData();
  }, [loadData]);

  const handleCreateItem = async () => {
    setItemLoading(true);
    try {
      await inventoriesApi.createItem(Number(id), itemForm);
      toast({
        variant: "success",
        title: "Berhasil!",
        description: "Item inventaris berhasil ditambahkan.",
      });
      setItemDialogOpen(false);
      setItemForm({
        serial_number: "",
        asset_number: "",
        barcode: "",
        condition: "new",
        status: "available",
        purchase_price: 0,
        supplier: "",
        notes: "",
      });
      loadData();
    } catch (error: any) {
      toast({
        variant: "destructive",
        title: "Error!",
        description: error.response?.data?.error || "Gagal menambahkan item.",
      });
    } finally {
      setItemLoading(false);
    }
  };

  const handleDeleteItem = async () => {
    if (!itemToDelete) return;

    try {
      await inventoriesApi.deleteItem(Number(id), itemToDelete);
      toast({
        variant: "success",
        title: "Berhasil!",
        description: "Item berhasil dihapus.",
      });
      loadData();
    } catch (error: any) {
      toast({
        variant: "destructive",
        title: "Error!",
        description: error.response?.data?.error || "Gagal menghapus item.",
      });
    } finally {
      setDeleteDialogOpen(false);
      setItemToDelete(null);
    }
  };

  const formatCurrency = (value: number) => {
    return new Intl.NumberFormat("id-ID", {
      style: "currency",
      currency: "IDR",
      minimumFractionDigits: 0,
    }).format(value);
  };

  const formatDate = (dateString: string) => {
    return new Date(dateString).toLocaleDateString("id-ID", {
      day: "2-digit",
      month: "short",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    });
  };

  const getTransactionIcon = (type: string) => {
    switch (type) {
      case "in":
        return <ArrowDownCircle className="h-3.5 w-3.5 text-emerald-600" />;
      case "out":
        return <ArrowUpCircle className="h-3.5 w-3.5 text-rose-600" />;
      case "purchase":
        return <ShoppingCart className="h-3.5 w-3.5 text-blue-600" />;
      case "opname":
        return <ClipboardList className="h-3.5 w-3.5 text-purple-600" />;
      case "distribution":
        return <Send className="h-3.5 w-3.5 text-cyan-600" />;
      case "request":
        return <FileText className="h-3.5 w-3.5 text-orange-600" />;
      case "adjustment":
        return <RefreshCw className="h-3.5 w-3.5 text-blue-600" />;
      case "disposal":
        return <XCircle className="h-3.5 w-3.5 text-neutral-500" />;
      default:
        return null;
    }
  };

  const getTransactionLabel = (type: string) => {
    switch (type) {
      case "in":
        return "Barang Masuk";
      case "out":
        return "Barang Keluar";
      case "purchase":
        return "Pembelian";
      case "opname":
        return "Stok Opname";
      case "distribution":
        return "Distribusi";
      case "request":
        return "Permintaan";
      case "adjustment":
        return "Penyesuaian";
      case "disposal":
        return "Penghapusan";
      default:
        return type;
    }
  };

  if (loading || !inventory) {
    return (
      <div className="flex items-center justify-center h-full">
        <Loader2 className="h-8 w-8 animate-spin text-primary" />
      </div>
    );
  }

  return (
    <PageShell>
      <PageHeader
        title={inventory.name}
        description={`Kode: ${inventory.code}`}
        icon={Package}
        onBack={() => navigate("/inventories")}
        badges={
          <div className="flex flex-wrap items-center gap-1.5">
            <Badge
              className={
                inventory.is_active
                  ? "rounded-none bg-neutral-900 text-white dark:bg-white dark:text-neutral-900 border-0 text-[10px] font-bold uppercase tracking-wider px-2 py-0.5"
                  : "rounded-none bg-neutral-200 text-neutral-600 dark:bg-neutral-800 dark:text-neutral-400 border-0 text-[10px] font-bold uppercase tracking-wider px-2 py-0.5"
              }
            >
              {inventory.is_active ? "Aktif" : "Nonaktif"}
            </Badge>
            <Badge variant="outline" className={`rounded-none text-[10px] font-semibold px-2 py-0.5 ${categoryColors[inventory.category]}`}>
              {inventoryCategoryLabels[inventory.category]}
            </Badge>
          </div>
        }
        actions={
          hasPermission("inventories.update") ? (
            <Button
              variant="outline"
              size="sm"
              onClick={() => navigate(`/inventories/${id}/edit`)}
              className="rounded-none h-8 px-3 text-xs font-medium gap-1.5"
            >
              <Pencil className="h-3.5 w-3.5" />
              Edit
            </Button>
          ) : undefined
        }
      />

      <PageContent noPadding className="flex-none min-w-0">
        <Tabs defaultValue="detail" className="w-full">
          <div className="border-b border-neutral-200 dark:border-neutral-800 px-4 sm:px-5 bg-neutral-50/40 dark:bg-neutral-900/20">
            <TabsList className="h-10 bg-transparent p-0 gap-4">
              <TabsTrigger
                value="detail"
                className="rounded-none border-b-2 border-transparent data-[state=active]:border-neutral-900 dark:data-[state=active]:border-neutral-100 data-[state=active]:bg-transparent data-[state=active]:shadow-none px-1 h-10 text-xs font-semibold"
              >
                Detail
              </TabsTrigger>
              <TabsTrigger
                value="items"
                className="rounded-none border-b-2 border-transparent data-[state=active]:border-neutral-900 dark:data-[state=active]:border-neutral-100 data-[state=active]:bg-transparent data-[state=active]:shadow-none px-1 h-10 text-xs font-semibold"
              >
                Item Fisik ({items.length})
              </TabsTrigger>
              <TabsTrigger
                value="transactions"
                className="rounded-none border-b-2 border-transparent data-[state=active]:border-neutral-900 dark:data-[state=active]:border-neutral-100 data-[state=active]:bg-transparent data-[state=active]:shadow-none px-1 h-10 text-xs font-semibold"
              >
                Riwayat Transaksi ({transactions.length})
              </TabsTrigger>
            </TabsList>
          </div>

          <TabsContent value="detail" className="m-0 divide-y divide-neutral-200 dark:divide-neutral-800">
            {/* Informasi Umum */}
            <section className="p-4 sm:p-5 space-y-4">
              <div className="border-l-2 border-neutral-900 dark:border-neutral-100 pl-2.5 text-xs font-bold uppercase tracking-wider text-neutral-900 dark:text-neutral-100">
                Informasi Umum & Klasifikasi
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-px bg-neutral-200 dark:bg-neutral-800 border border-neutral-200 dark:border-neutral-800">
                <div className="bg-background px-3.5 py-2.5 sm:col-span-2">
                  <div className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">Nama Inventaris</div>
                  <div className="mt-1 text-xs font-semibold text-foreground">{inventory.name}</div>
                </div>
                <div className="bg-background px-3.5 py-2.5">
                  <div className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">Kode</div>
                  <div className="mt-1 text-xs font-mono font-medium text-foreground">{inventory.code}</div>
                </div>
                <div className="bg-background px-3.5 py-2.5">
                  <div className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">Kelompok & Pengelola</div>
                  <div className="mt-1 text-xs text-foreground">
                    {inventoryItemGroupLabels[inventory.item_group] || inventory.item_group} · {inventoryItemScopeLabels[inventory.item_scope] || inventory.item_scope}
                  </div>
                </div>
                <div className="bg-background px-3.5 py-2.5">
                  <div className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">Merek</div>
                  <div className="mt-1 text-xs text-foreground">{inventory.brand || "-"}</div>
                </div>
                <div className="bg-background px-3.5 py-2.5">
                  <div className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">Model</div>
                  <div className="mt-1 text-xs text-foreground">{inventory.model || "-"}</div>
                </div>
                <div className="bg-background px-3.5 py-2.5">
                  <div className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">Satuan</div>
                  <div className="mt-1 text-xs text-foreground">{inventory.unit}</div>
                </div>
                <div className="bg-background px-3.5 py-2.5">
                  <div className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">Harga Satuan</div>
                  <div className="mt-1 text-xs font-mono font-semibold text-foreground">{formatCurrency(inventory.price)}</div>
                </div>
              </div>
            </section>

            {/* Informasi Stok & Properti */}
            <section className="p-4 sm:p-5 space-y-4">
              <div className="border-l-2 border-neutral-900 dark:border-neutral-100 pl-2.5 text-xs font-bold uppercase tracking-wider text-neutral-900 dark:text-neutral-100">
                Stok & Properti Operasional
              </div>

              <div className="grid grid-cols-2 lg:grid-cols-4 gap-px bg-neutral-200 dark:bg-neutral-800 border border-neutral-200 dark:border-neutral-800">
                <div className="bg-background px-3.5 py-2.5">
                  <div className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">Stok Saat Ini</div>
                  <div className={`mt-1 text-sm font-bold font-mono ${inventory.current_stock <= inventory.min_stock ? "text-rose-600" : "text-emerald-600"}`}>
                    {inventory.current_stock} {inventory.unit}
                  </div>
                </div>
                <div className="bg-background px-3.5 py-2.5">
                  <div className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">Stok Minimum</div>
                  <div className="mt-1 text-sm font-mono font-medium text-foreground">{inventory.min_stock}</div>
                </div>
                <div className="bg-background px-3.5 py-2.5">
                  <div className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">Stok Maksimum</div>
                  <div className="mt-1 text-sm font-mono font-medium text-foreground">{inventory.max_stock}</div>
                </div>
                <div className="bg-background px-3.5 py-2.5">
                  <div className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">Total Nilai</div>
                  <div className="mt-1 text-sm font-bold font-mono text-foreground">{formatCurrency(inventory.total_value)}</div>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-px bg-neutral-200 dark:bg-neutral-800 border border-neutral-200 dark:border-neutral-800">
                <div className="bg-background px-3.5 py-2.5 flex items-center justify-between text-xs">
                  <span className="text-muted-foreground">Habis Pakai</span>
                  <span className="inline-flex items-center gap-1 font-medium">
                    {inventory.is_consumable ? <Check className="h-3.5 w-3.5 text-emerald-600" /> : <X className="h-3.5 w-3.5 text-neutral-400" />}
                    {inventory.is_consumable ? "Ya" : "Tidak"}
                  </span>
                </div>
                <div className="bg-background px-3.5 py-2.5 flex items-center justify-between text-xs">
                  <span className="text-muted-foreground">Dapat Dipakai Ulang</span>
                  <span className="inline-flex items-center gap-1 font-medium">
                    {inventory.is_reusable ? <Check className="h-3.5 w-3.5 text-emerald-600" /> : <X className="h-3.5 w-3.5 text-neutral-400" />}
                    {inventory.is_reusable ? "Ya" : "Tidak"}
                  </span>
                </div>
                <div className="bg-background px-3.5 py-2.5 flex items-center justify-between text-xs">
                  <span className="text-muted-foreground">Wajib Serial Number</span>
                  <span className="inline-flex items-center gap-1 font-medium">
                    {inventory.require_serial ? <Check className="h-3.5 w-3.5 text-emerald-600" /> : <X className="h-3.5 w-3.5 text-neutral-400" />}
                    {inventory.require_serial ? "Ya" : "Tidak"}
                  </span>
                </div>
              </div>
            </section>

            {/* Deskripsi & Spesifikasi */}
            {(inventory.description || inventory.specifications || inventory.notes) && (
              <section className="p-4 sm:p-5 space-y-4">
                <div className="border-l-2 border-neutral-900 dark:border-neutral-100 pl-2.5 text-xs font-bold uppercase tracking-wider text-neutral-900 dark:text-neutral-100">
                  Deskripsi, Spesifikasi & Catatan
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-px bg-neutral-200 dark:bg-neutral-800 border border-neutral-200 dark:border-neutral-800">
                  {inventory.description && (
                    <div className="bg-background px-3.5 py-2.5">
                      <div className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">Deskripsi</div>
                      <p className="mt-1 text-xs text-foreground">{inventory.description}</p>
                    </div>
                  )}
                  {inventory.specifications && (
                    <div className="bg-background px-3.5 py-2.5">
                      <div className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">Spesifikasi</div>
                      <p className="mt-1 text-xs text-foreground whitespace-pre-wrap">{inventory.specifications}</p>
                    </div>
                  )}
                  {inventory.notes && (
                    <div className="bg-background px-3.5 py-2.5 md:col-span-2">
                      <div className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">Catatan</div>
                      <p className="mt-1 text-xs text-foreground whitespace-pre-wrap">{inventory.notes}</p>
                    </div>
                  )}
                </div>
              </section>
            )}
          </TabsContent>

          <TabsContent value="items" className="m-0 p-4 sm:p-5 space-y-4">
            <div className="flex items-center justify-between gap-2">
              <div className="border-l-2 border-neutral-900 dark:border-neutral-100 pl-2.5 text-xs font-bold uppercase tracking-wider text-neutral-900 dark:text-neutral-100">
                Daftar Item Fisik ({items.length})
              </div>
              {hasPermission("inventories.create") && (
                <Button
                  size="sm"
                  onClick={() => setItemDialogOpen(true)}
                  className="rounded-none h-8 px-3 text-xs font-semibold gap-1.5 bg-neutral-900 text-white dark:bg-white dark:text-neutral-900 hover:bg-neutral-800 dark:hover:bg-neutral-200"
                >
                  <Plus className="h-3.5 w-3.5" />
                  Tambah Item
                </Button>
              )}
            </div>

            {items.length === 0 ? (
              <div className="border border-dashed border-neutral-300 dark:border-neutral-700 px-4 py-8 text-center text-xs text-muted-foreground">
                Belum ada item terdaftar untuk inventaris ini.
              </div>
            ) : (
              <div className="border border-neutral-200 dark:border-neutral-800 overflow-x-auto">
                <table className="w-full border-collapse text-xs">
                  <thead>
                    <tr className="bg-neutral-50 dark:bg-neutral-900 border-b border-neutral-200 dark:border-neutral-800 text-[10px] font-semibold uppercase tracking-wider text-neutral-600 dark:text-neutral-400">
                      <th className="py-2 px-3 text-left">Serial Number</th>
                      <th className="py-2 px-3 text-left">Asset Number</th>
                      <th className="py-2 px-3 text-left">Kondisi</th>
                      <th className="py-2 px-3 text-left">Status</th>
                      <th className="py-2 px-3 text-right">Aksi</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-neutral-200 dark:divide-neutral-800">
                    {items.map((item) => (
                      <tr key={item.id} className="hover:bg-neutral-50/70 dark:hover:bg-neutral-900/30">
                        <td className="py-2 px-3 font-mono">{item.serial_number || "-"}</td>
                        <td className="py-2 px-3 font-mono">{item.asset_number || "-"}</td>
                        <td className="py-2 px-3">
                          <Badge variant="outline" className={`rounded-none text-[10px] font-semibold px-1.5 py-0.5 ${conditionColors[item.condition]}`}>
                            {inventoryConditionLabels[item.condition]}
                          </Badge>
                        </td>
                        <td className="py-2 px-3">
                          <Badge variant="outline" className={`rounded-none text-[10px] font-semibold px-1.5 py-0.5 ${statusColors[item.status]}`}>
                            {inventoryStatusLabels[item.status]}
                          </Badge>
                        </td>
                        <td className="py-2 px-3 text-right">
                          {hasPermission("inventories.delete") && (
                            <Button
                              variant="outline"
                              size="sm"
                              onClick={() => {
                                setItemToDelete(item.id);
                                setDeleteDialogOpen(true);
                              }}
                              className="rounded-none h-7 w-7 p-0"
                            >
                              <Trash2 className="h-3.5 w-3.5 text-destructive" />
                            </Button>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </TabsContent>

          <TabsContent value="transactions" className="m-0 p-4 sm:p-5 space-y-4">
            <div className="border-l-2 border-neutral-900 dark:border-neutral-100 pl-2.5 text-xs font-bold uppercase tracking-wider text-neutral-900 dark:text-neutral-100">
              Riwayat Transaksi ({transactions.length})
            </div>

            {transactions.length === 0 ? (
              <div className="border border-dashed border-neutral-300 dark:border-neutral-700 px-4 py-8 text-center text-xs text-muted-foreground">
                Belum ada riwayat transaksi.
              </div>
            ) : (
              <div className="border border-neutral-200 dark:border-neutral-800 overflow-x-auto">
                <table className="w-full border-collapse text-xs">
                  <thead>
                    <tr className="bg-neutral-50 dark:bg-neutral-900 border-b border-neutral-200 dark:border-neutral-800 text-[10px] font-semibold uppercase tracking-wider text-neutral-600 dark:text-neutral-400">
                      <th className="py-2 px-3 text-left">Tanggal</th>
                      <th className="py-2 px-3 text-left">Tipe</th>
                      <th className="py-2 px-3 text-right">Qty</th>
                      <th className="py-2 px-3 text-right">Stok Sebelum</th>
                      <th className="py-2 px-3 text-right">Stok Setelah</th>
                      <th className="py-2 px-3 text-left">Referensi</th>
                      <th className="py-2 px-3 text-left">Alasan</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-neutral-200 dark:divide-neutral-800">
                    {transactions.map((tx) => (
                      <tr key={tx.id} className="hover:bg-neutral-50/70 dark:hover:bg-neutral-900/30">
                        <td className="py-2 px-3 font-mono text-[11px]">{formatDate(tx.transaction_date)}</td>
                        <td className="py-2 px-3">
                          <div className="flex items-center gap-1.5">
                            {getTransactionIcon(tx.transaction_type)}
                            <span>{getTransactionLabel(tx.transaction_type)}</span>
                          </div>
                        </td>
                        <td
                          className={`py-2 px-3 text-right font-mono font-semibold ${
                            ["in", "purchase"].includes(tx.transaction_type)
                              ? "text-emerald-600"
                              : ["out", "distribution", "disposal"].includes(tx.transaction_type)
                              ? "text-rose-600"
                              : ""
                          }`}
                        >
                          {["in", "purchase"].includes(tx.transaction_type)
                            ? "+"
                            : ["out", "distribution", "disposal"].includes(tx.transaction_type)
                            ? "-"
                            : ""}
                          {tx.quantity}
                        </td>
                        <td className="py-2 px-3 text-right font-mono">{tx.previous_stock}</td>
                        <td className="py-2 px-3 text-right font-mono font-semibold">{tx.current_stock}</td>
                        <td className="py-2 px-3 font-mono">{tx.reference_number || "-"}</td>
                        <td className="py-2 px-3">{tx.reason || "-"}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </TabsContent>
        </Tabs>

        <Dialog open={itemDialogOpen} onOpenChange={setItemDialogOpen}>
          <DialogContent className="max-w-md rounded-none">
            <DialogHeader>
              <DialogTitle className="text-sm font-bold uppercase tracking-wider">Tambah Item Fisik</DialogTitle>
              <DialogDescription className="text-xs">
                Tambahkan item fisik baru untuk inventaris ini
              </DialogDescription>
            </DialogHeader>
            <div className="space-y-3">
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <Label htmlFor="serial_number" className="text-xs font-medium">Serial Number</Label>
                  <Input
                    id="serial_number"
                    placeholder="SN-XXX"
                    value={itemForm.serial_number}
                    onChange={(e) => setItemForm({ ...itemForm, serial_number: e.target.value })}
                    className="h-9 rounded-none text-xs font-mono"
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="asset_number" className="text-xs font-medium">Asset Number</Label>
                  <Input
                    id="asset_number"
                    placeholder="AST-XXX"
                    value={itemForm.asset_number}
                    onChange={(e) => setItemForm({ ...itemForm, asset_number: e.target.value })}
                    className="h-9 rounded-none text-xs font-mono"
                  />
                </div>
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="barcode" className="text-xs font-medium">Barcode</Label>
                <Input
                  id="barcode"
                  placeholder="Barcode"
                  value={itemForm.barcode}
                  onChange={(e) => setItemForm({ ...itemForm, barcode: e.target.value })}
                  className="h-9 rounded-none text-xs font-mono"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <Label className="text-xs font-medium">Kondisi</Label>
                  <Combobox
                    options={conditionOptions}
                    value={itemForm.condition}
                    onValueChange={(value) => setItemForm({ ...itemForm, condition: value as InventoryCondition })}
                    placeholder="Pilih kondisi"
                    className="h-9 rounded-none text-xs"
                  />
                </div>
                <div className="space-y-1.5">
                  <Label className="text-xs font-medium">Status</Label>
                  <Combobox
                    options={statusOptions}
                    value={itemForm.status}
                    onValueChange={(value) => setItemForm({ ...itemForm, status: value as InventoryStatus })}
                    placeholder="Pilih status"
                    className="h-9 rounded-none text-xs"
                  />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <Label htmlFor="purchase_price" className="text-xs font-medium">Harga Beli</Label>
                  <Input
                    id="purchase_price"
                    type="number"
                    placeholder="0"
                    value={itemForm.purchase_price || ""}
                    onChange={(e) => setItemForm({ ...itemForm, purchase_price: parseInt(e.target.value) || 0 })}
                    className="h-9 rounded-none text-xs font-mono"
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="supplier" className="text-xs font-medium">Supplier</Label>
                  <Input
                    id="supplier"
                    placeholder="Nama supplier"
                    value={itemForm.supplier}
                    onChange={(e) => setItemForm({ ...itemForm, supplier: e.target.value })}
                    className="h-9 rounded-none text-xs"
                  />
                </div>
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="item_notes" className="text-xs font-medium">Catatan</Label>
                <Textarea
                  id="item_notes"
                  placeholder="Catatan tambahan..."
                  value={itemForm.notes}
                  onChange={(e) => setItemForm({ ...itemForm, notes: e.target.value })}
                  className="rounded-none text-xs min-h-[60px] resize-none"
                />
              </div>
            </div>
            <DialogFooter>
              <Button variant="outline" onClick={() => setItemDialogOpen(false)} className="rounded-none h-8 px-4 text-xs">
                Batal
              </Button>
              <Button
                onClick={handleCreateItem}
                disabled={itemLoading}
                className="bg-neutral-900 text-white dark:bg-white dark:text-neutral-900 rounded-none h-8 px-4 text-xs font-semibold"
              >
                {itemLoading && <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" />}
                Simpan
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>

        <ConfirmDialog
          open={deleteDialogOpen}
          onOpenChange={setDeleteDialogOpen}
          onConfirm={handleDeleteItem}
          title="Hapus Item"
          description="Apakah Anda yakin ingin menghapus item ini?"
          confirmText="Hapus"
          cancelText="Batal"
          variant="destructive"
        />
      </PageContent>
    </PageShell>
  );
}
