import { useEffect, useMemo, useState, useCallback } from "react";
import { useNavigate } from "react-router-dom";
import {
  Bell,
  Check,
  CheckCheck,
  Trash2,
  RefreshCw,
  Search,
  ArrowUpRight,
  Loader2,
} from "lucide-react";
import { PageShell, PageHeader, PageContent } from "@/components/layout/page-shell";
import { Button } from "@/components/ui/button";
import { SimpleTooltip } from "@/components/ui/tooltip";
import { Input } from "@/components/ui/input";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { useNotifications } from "@/contexts/notification-context";
import { notificationsApi, type Notification } from "@/lib/api/notifications";
import {
  getNotificationMeta,
  getNotificationTargetUrl,
  formatNotificationRelative,
  formatNotificationFull,
  NOTIFICATION_CATEGORY_LABELS,
  type NotificationCategory,
} from "@/lib/notification-utils";
import { setPageTitle } from "@/lib/page-title";
import { useToast } from "@/hooks/use-toast";
import { cn } from "@/lib/utils";

type ReadFilter = "all" | "unread" | "read";

export default function NotificationsPage() {
  const navigate = useNavigate();
  const { toast } = useToast();
  const {
    unreadCount,
    markAsRead,
    markAllAsRead,
    deleteNotification,
    clearAll,
    fetchNotifications,
  } = useNotifications();

  const [items, setItems] = useState<Notification[]>([]);
  const [loading, setLoading] = useState(true);
  const [readFilter, setReadFilter] = useState<ReadFilter>("all");
  const [categoryFilter, setCategoryFilter] = useState<"all" | NotificationCategory>("all");
  const [searchQuery, setSearchQuery] = useState("");
  const [clearDialogOpen, setClearDialogOpen] = useState(false);
  const [clearing, setClearing] = useState(false);

  const loadAll = useCallback(async () => {
    setLoading(true);
    try {
      const res = await notificationsApi.getAll({ limit: 200 });
      setItems(res.data?.data || []);
      void fetchNotifications();
    } catch {
      toast({
        variant: "destructive",
        title: "Gagal memuat notifikasi",
        description: "Tidak dapat mengambil daftar notifikasi dari server.",
      });
    } finally {
      setLoading(false);
    }
  }, [fetchNotifications, toast]);

  useEffect(() => {
    setPageTitle("Notifikasi");
    void loadAll();
  }, [loadAll]);

  const filteredItems = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return items.filter((item) => {
      if (readFilter === "unread" && item.is_read) return false;
      if (readFilter === "read" && !item.is_read) return false;

      if (categoryFilter !== "all") {
        const meta = getNotificationMeta(item.type);
        if (meta.category !== categoryFilter) return false;
      }

      if (q) {
        const matchTitle = item.title.toLowerCase().includes(q);
        const matchMsg = item.message.toLowerCase().includes(q);
        const matchRoom = item.room?.name?.toLowerCase().includes(q);
        if (!matchTitle && !matchMsg && !matchRoom) return false;
      }

      return true;
    });
  }, [items, readFilter, categoryFilter, searchQuery]);

  const handleOpenItem = async (item: Notification) => {
    if (!item.is_read) {
      await handleMarkSingleRead(item.id);
    }
    const targetUrl = getNotificationTargetUrl(item);
    if (targetUrl) {
      navigate(targetUrl);
    }
  };

  const handleMarkSingleRead = async (id: number) => {
    await markAsRead(id);
    setItems((prev) =>
      prev.map((n) =>
        n.id === id ? { ...n, is_read: true, read_at: new Date().toISOString() } : n
      )
    );
  };

  const handleMarkAllRead = async () => {
    await markAllAsRead();
    setItems((prev) =>
      prev.map((n) => ({ ...n, is_read: true, read_at: new Date().toISOString() }))
    );
  };

  const handleDeleteSingle = async (id: number) => {
    await deleteNotification(id);
    setItems((prev) => prev.filter((n) => n.id !== id));
  };

  const handleConfirmClearAll = async () => {
    setClearing(true);
    try {
      await clearAll();
      setItems([]);
      setClearDialogOpen(false);
    } finally {
      setClearing(false);
    }
  };

  const localUnreadCount = useMemo(
    () => items.filter((n) => !n.is_read).length,
    [items]
  );
  const displayUnread = Math.max(unreadCount, localUnreadCount);

  return (
    <PageShell>
      <PageHeader
        title="Notifikasi"
        description="Riwayat pemberitahuan sistem dan aktivitas layanan"
        count={filteredItems.length}
        icon={Bell}
        actions={
          <div className="flex items-center gap-2">
            {displayUnread > 0 && (
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => void handleMarkAllRead()}
                className="h-8 rounded-[5px] text-xs"
              >
                <CheckCheck className="mr-1.5 h-3.5 w-3.5 text-[var(--wa)]" />
                Tandai Semua Dibaca
              </Button>
            )}
            {items.length > 0 && (
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setClearDialogOpen(true)}
                className="h-8 rounded-[5px] text-xs text-red-700 hover:border-red-200 hover:bg-red-50 hover:text-red-800"
              >
                <Trash2 className="mr-1.5 h-3.5 w-3.5" />
                Hapus Semua
              </Button>
            )}
            <SimpleTooltip content="Muat Ulang Data">
              <Button
                type="button"
                variant="outline"
                size="icon"
                onClick={() => void loadAll()}
                disabled={loading}
                className="h-8 w-8 rounded-[5px]"
              >
                <RefreshCw className={cn("h-3.5 w-3.5", loading && "animate-spin")} />
              </Button>
            </SimpleTooltip>
          </div>
        }
      />

      <PageContent className="flex-none !p-0">
        {/* Toolbar Band */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--line)] bg-[var(--subtle)] px-5 py-3">
          <div className="flex flex-wrap items-center gap-2.5">
            {/* Segmented Read Filter */}
            <div className="inline-flex rounded-[6px] border border-[var(--line)] bg-[var(--rail)] p-0.5">
              {(
                [
                  { value: "all", label: "Semua" },
                  {
                    value: "unread",
                    label: displayUnread > 0 ? `Belum Dibaca (${displayUnread})` : "Belum Dibaca",
                  },
                  { value: "read", label: "Sudah Dibaca" },
                ] as const
              ).map((tab) => {
                const active = readFilter === tab.value;
                return (
                  <button
                    key={tab.value}
                    type="button"
                    onClick={() => setReadFilter(tab.value)}
                    className={cn(
                      "rounded-[5px] px-2.5 py-1 text-xs font-medium transition-colors",
                      active
                        ? "bg-[var(--canvas)] font-semibold text-[var(--ink)] shadow-[0_1px_2px_rgba(24,23,21,0.08)]"
                        : "text-[var(--ink-2)] hover:text-[var(--ink)]"
                    )}
                  >
                    {tab.label}
                  </button>
                );
              })}
            </div>

            {/* Category Filter */}
            <select
              value={categoryFilter}
              onChange={(e) =>
                setCategoryFilter(e.target.value as "all" | NotificationCategory)
              }
              className="h-8 rounded-[5px] border border-[var(--line)] bg-[var(--canvas)] px-2.5 text-xs text-[var(--ink)] focus:border-[var(--wa)] focus:outline-none"
            >
              <option value="all">Semua Kategori</option>
              {(Object.keys(NOTIFICATION_CATEGORY_LABELS) as NotificationCategory[]).map(
                (key) => (
                  <option key={key} value={key}>
                    {NOTIFICATION_CATEGORY_LABELS[key]}
                  </option>
                )
              )}
            </select>
          </div>

          {/* Search */}
          <div className="relative w-full sm:w-64">
            <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[var(--ink-3)]" />
            <Input
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Cari judul atau pesan..."
              className="h-8 rounded-[5px] bg-[var(--canvas)] pl-8 text-xs"
            />
          </div>
        </div>

        {/* Table Band */}
        <div className="bg-[var(--canvas)]">
          {loading ? (
            <div className="flex h-52 items-center justify-center gap-2 text-xs text-[var(--ink-3)]">
              <Loader2 className="h-4 w-4 animate-spin text-[var(--wa)]" />
              Memuat notifikasi...
            </div>
          ) : filteredItems.length === 0 ? (
            <div className="flex min-h-[240px] flex-col items-center justify-center gap-1 px-6 py-10 text-center">
              <p className="text-xs font-medium text-[var(--ink-2)]">
                Tidak ada notifikasi yang sesuai
              </p>
              <p className="text-[11px] text-[var(--ink-3)]">
                {items.length === 0
                  ? "Belum ada pemberitahuan aktivitas sistem saat ini."
                  : "Coba ubah filter status, kategori, atau kata kunci pencarian."}
              </p>
            </div>
          ) : (
            <Table containerClassName="border-none rounded-none shadow-none">
              <TableHeader>
                <TableRow className="hover:bg-transparent">
                  <TableHead className="w-[34px] text-center" />
                  <TableHead className="w-[120px] whitespace-nowrap">Kategori</TableHead>
                  <TableHead className="w-[220px] whitespace-nowrap">Judul</TableHead>
                  <TableHead className="whitespace-nowrap">Pesan</TableHead>
                  <TableHead className="w-[140px] whitespace-nowrap">Waktu</TableHead>
                  <TableHead className="w-[104px] text-right whitespace-nowrap">Aksi</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {filteredItems.map((item) => {
                  const meta = getNotificationMeta(item.type);
                  const Icon = meta.icon;
                  const targetUrl = getNotificationTargetUrl(item);

                  return (
                    <TableRow
                      key={item.id}
                      onClick={() => void handleOpenItem(item)}
                      className={cn(
                        "cursor-pointer transition-colors",
                        !item.is_read
                          ? "bg-[var(--wa-tint)]/30 hover:bg-[var(--wa-tint)]/50"
                          : "hover:bg-[var(--subtle)]"
                      )}
                    >
                      <TableCell className="text-center">
                        <span
                          className={cn(
                            "inline-block size-2 rounded-full",
                            !item.is_read
                              ? "bg-[var(--wa)]"
                              : "border border-[var(--line-strong)] bg-transparent"
                          )}
                          title={item.is_read ? "Sudah dibaca" : "Belum dibaca"}
                        />
                      </TableCell>
                      <TableCell className="whitespace-nowrap">
                        <span
                          className={cn(
                            "inline-flex items-center gap-1.5 rounded-[4px] px-2 py-0.5 text-[11px] font-medium",
                            meta.toneClass
                          )}
                        >
                          <Icon className="h-3 w-3 shrink-0" />
                          {meta.label}
                        </span>
                      </TableCell>
                      <TableCell className="max-w-[220px] truncate text-xs">
                        <span
                          className={cn(
                            !item.is_read
                              ? "font-semibold text-[var(--ink)]"
                              : "font-medium text-[var(--ink-2)]"
                          )}
                        >
                          {item.title}
                        </span>
                      </TableCell>
                      <TableCell className="max-w-[380px] truncate text-xs text-[var(--ink-2)]">
                        {item.message}
                      </TableCell>
                      <TableCell
                        className="whitespace-nowrap font-mono text-[11px] text-[var(--ink-3)]"
                        title={formatNotificationFull(item.created_at)}
                      >
                        {formatNotificationRelative(item.created_at)}
                      </TableCell>
                      <TableCell className="text-right whitespace-nowrap">
                        <div className="inline-flex items-center justify-end gap-1">
                          {targetUrl && (
                            <SimpleTooltip content="Buka halaman terkait">
                              <Button
                                type="button"
                                variant="outline"
                                size="icon"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  void handleOpenItem(item);
                                }}
                                className="h-7 w-7 rounded-[5px]"
                              >
                                <ArrowUpRight className="h-3.5 w-3.5" />
                              </Button>
                            </SimpleTooltip>
                          )}
                          {!item.is_read && (
                            <SimpleTooltip content="Tandai sudah dibaca">
                              <Button
                                type="button"
                                variant="outline"
                                size="icon"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  void handleMarkSingleRead(item.id);
                                }}
                                className="h-7 w-7 rounded-[5px] border-[var(--wa)]/35 text-[var(--wa)] hover:bg-[var(--wa-tint)] hover:text-[var(--wa)]"
                              >
                                <Check className="h-3.5 w-3.5" />
                              </Button>
                            </SimpleTooltip>
                          )}
                          <SimpleTooltip content="Hapus notifikasi">
                            <Button
                              type="button"
                              variant="outline"
                              size="icon"
                              onClick={(e) => {
                                e.stopPropagation();
                                void handleDeleteSingle(item.id);
                              }}
                              className="h-7 w-7 rounded-[5px] border-rose-200 text-rose-600 hover:bg-rose-50 hover:text-rose-700"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </Button>
                          </SimpleTooltip>
                        </div>
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          )}
        </div>
      </PageContent>

      <AlertDialog open={clearDialogOpen} onOpenChange={setClearDialogOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Hapus Semua Notifikasi?</AlertDialogTitle>
            <AlertDialogDescription>
              Seluruh riwayat notifikasi Anda akan dihapus permanen dan tidak dapat dikembalikan.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={clearing}>Batal</AlertDialogCancel>
            <AlertDialogAction
              disabled={clearing}
              onClick={(e) => {
                e.preventDefault();
                void handleConfirmClearAll();
              }}
              className="bg-[#B91C1C] text-white hover:bg-[#991B1B]"
            >
              {clearing && <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" />}
              Hapus Semua
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </PageShell>
  );
}
