import { useEffect, useState, useCallback, useRef } from "react";
import { useNavigate } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { PageShell, PageHeader, PageContent } from '@/components/layout/page-shell';
import { DataTable } from "@/components/ui/data-table";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { createSupplierColumns } from "./columns";
import { suppliersApi, type Supplier } from "@/lib/api/suppliers";
import { usePermission } from "@/hooks/usePermission";
import { useToast } from "@/hooks/use-toast";
import { ConfirmDialog } from "@/components/confirm-dialog";
import { setPageTitle } from "@/lib/page-title";
import { Building2, Loader2, Plus, Search, X } from "lucide-react";

type SupplierStatusFilter = "active" | "inactive" | "all";

export default function SuppliersIndex() {
  const navigate = useNavigate();
  const { hasPermission } = usePermission();
  const { toast } = useToast();
  const [suppliers, setSuppliers] = useState<Supplier[]>([]);
  const [pageIndex, setPageIndex] = useState(0);
  const [pageSize, setPageSize] = useState(10);
  const [totalRows, setTotalRows] = useState(0);
  const [loading, setLoading] = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [statusFilter, setStatusFilter] = useState<SupplierStatusFilter>("active");
  const [searchQuery, setSearchQuery] = useState("");
  const [debouncedSearchQuery, setDebouncedSearchQuery] = useState("");
  const [deleteDialogOpen, setDeleteDialogOpen] = useState(false);
  const [supplierToDelete, setSupplierToDelete] = useState<number | null>(null);
  const hasLoadedRef = useRef(false);
  const requestSequenceRef = useRef(0);

  const loadData = useCallback(async () => {
    const requestId = ++requestSequenceRef.current;
    const isInitialLoad = !hasLoadedRef.current;

    if (isInitialLoad) {
      setLoading(true);
    } else {
      setIsRefreshing(true);
    }

    try {
      const response = await suppliersApi.getAll({
        page: pageIndex + 1,
        limit: pageSize,
        search: debouncedSearchQuery.trim() || undefined,
        status:
          statusFilter === "all"
            ? undefined
            : statusFilter === "active"
              ? "active"
              : "inactive",
      });
      if (requestId === requestSequenceRef.current) {
        const list = response.data.data || [];
        setSuppliers(list);
        setTotalRows(response.data.meta?.total ?? list.length);
      }
    } catch (error) {
      if (requestId === requestSequenceRef.current) {
        toast({
          variant: "destructive",
          title: "Error!",
          description: error instanceof Error ? error.message : "Gagal memuat data supplier.",
        });
      }
    } finally {
      if (requestId === requestSequenceRef.current) {
        if (isInitialLoad) {
          setLoading(false);
          hasLoadedRef.current = true;
        } else {
          setIsRefreshing(false);
        }
      }
    }
  }, [debouncedSearchQuery, pageIndex, pageSize, statusFilter, toast]);

  useEffect(() => {
    setPageIndex(0);
  }, [debouncedSearchQuery, statusFilter]);

  useEffect(() => {
    setPageTitle("Master Supplier");
  }, []);

  useEffect(() => {
    const timeoutId = window.setTimeout(() => {
      setDebouncedSearchQuery(searchQuery);
    }, 350);

    return () => window.clearTimeout(timeoutId);
  }, [searchQuery]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const confirmDelete = async () => {
    if (!supplierToDelete) return;

    try {
      await suppliersApi.delete(supplierToDelete);
      toast({
        variant: "success",
        title: "Berhasil!",
        description: "Supplier berhasil dihapus.",
      });
      loadData();
    } catch (error: any) {
      toast({
        variant: "destructive",
        title: "Error!",
        description: error.response?.data?.error || "Gagal menghapus supplier.",
      });
    } finally {
      setDeleteDialogOpen(false);
      setSupplierToDelete(null);
    }
  };

  const handleView = (id: number) => {
    navigate(`/suppliers/${id}`);
  };

  const handleEdit = (id: number) => {
    navigate(`/suppliers/${id}/edit`);
  };

  const handleDelete = (id: number) => {
    setSupplierToDelete(id);
    setDeleteDialogOpen(true);
  };

  const columns = createSupplierColumns({
    onView: handleView,
    onEdit: handleEdit,
    onDelete: handleDelete,
    hasViewPermission: hasPermission("suppliers.view"),
    hasEditPermission: hasPermission("suppliers.update"),
    hasDeletePermission: hasPermission("suppliers.delete"),
  });

  if (loading) {
    return (
      <div className="flex items-center justify-center h-full">
        <Loader2 className="h-8 w-8 animate-spin text-primary" />
      </div>
    );
  }

  return (
    <PageShell>
      <PageHeader
        icon={Building2}
        title="Master Supplier"
        description="Kelola data supplier untuk pembelian barang dan obat"
        count={totalRows}
        actions={
          hasPermission("suppliers.create") ? (
            <Button
              onClick={() => navigate("/suppliers/create")}
              size="sm"
              className="bg-neutral-900 text-white dark:bg-white dark:text-neutral-900 hover:bg-neutral-800 rounded-none h-8 px-3 text-xs font-semibold gap-1.5 shadow-none"
            >
              <Plus className="h-3.5 w-3.5" />
              Tambah Supplier
            </Button>
          ) : undefined
        }
      />
      <PageContent noPadding>
        <DataTable
          columns={columns}
          data={suppliers}
          showSearch={false}
          pageSize={pageSize}
          onPageSizeChange={setPageSize}
          pageIndex={pageIndex}
          onPageIndexChange={setPageIndex}
          manualPagination
          totalRows={totalRows}
          tableId="suppliers"
          searchSlot={
            <>
              <div className="relative w-full max-w-[280px] min-w-0">
                <Search className="pointer-events-none absolute left-2 top-1/2 h-3 w-3 -translate-y-1/2 text-muted-foreground" />
                <Input
                  placeholder="Cari supplier berdasarkan kode atau nama..."
                  value={searchQuery}
                  onChange={(event) => setSearchQuery(event.target.value)}
                  className="h-7 w-full bg-background pl-7 pr-12 text-xs rounded-none"
                />
                {searchQuery && (
                  <button
                    type="button"
                    onClick={() => setSearchQuery("")}
                    className="absolute right-1 top-1/2 flex h-5 w-5 -translate-y-1/2 items-center justify-center rounded-none text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
                    aria-label="Hapus pencarian"
                  >
                    <X className="h-3 w-3" />
                  </button>
                )}
                {isRefreshing && (
                  <Loader2 className="pointer-events-none absolute right-7 top-1/2 h-3 w-3 -translate-y-1/2 animate-spin text-muted-foreground" />
                )}
              </div>
              <Select value={statusFilter} onValueChange={(value) => setStatusFilter(value as SupplierStatusFilter)}>
                <SelectTrigger className="h-7 w-[150px] bg-background text-xs rounded-none">
                  <SelectValue placeholder="Status supplier" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="active">Hanya aktif</SelectItem>
                  <SelectItem value="all">Semua status</SelectItem>
                  <SelectItem value="inactive">Hanya nonaktif</SelectItem>
                </SelectContent>
              </Select>
            </>
          }
        />
      </PageContent>

      <ConfirmDialog
        open={deleteDialogOpen}
        onOpenChange={setDeleteDialogOpen}
        onConfirm={confirmDelete}
        title="Hapus Supplier"
        description="Apakah Anda yakin ingin menghapus supplier ini? Data terkait pembelian mungkin akan terpengaruh."
        confirmText="Hapus"
        cancelText="Batal"
        variant="destructive"
      />
    </PageShell>
  );
}
