import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { Bell, Check, X, ArrowRight, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { SimpleTooltip, Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import { useNotifications } from "@/contexts/notification-context";
import {
  getNotificationMeta,
  getNotificationTargetUrl,
  formatNotificationRelative,
} from "@/lib/notification-utils";
import { cn } from "@/lib/utils";

export function NotificationBell() {
  const navigate = useNavigate();
  const {
    notifications,
    unreadCount,
    loading,
    fetchNotifications,
    markAsRead,
    markAllAsRead,
    deleteNotification,
  } = useNotifications();
  const [open, setOpen] = useState(false);

  const handleNotificationClick = (notification: {
    id: number;
    type: string;
    is_read: boolean;
    data?: string;
  }) => {
    if (!notification.is_read) {
      markAsRead(notification.id);
    }

    const targetUrl = getNotificationTargetUrl(notification);
    if (targetUrl) {
      navigate(targetUrl);
      setOpen(false);
    }
  };

  const recentNotifications = notifications.slice(0, 12);

  return (
    <Popover
      open={open}
      onOpenChange={(nextOpen) => {
        setOpen(nextOpen);
        if (nextOpen) {
          void fetchNotifications();
        }
      }}
    >
      <Tooltip>
        <TooltipTrigger asChild>
          <PopoverTrigger asChild>
            <Button
              variant="outline"
              size="icon"
              className="relative h-8 w-8 rounded-[5px] border-[var(--line-strong)] bg-[var(--canvas)] text-[var(--ink-2)] hover:bg-[var(--subtle)] hover:text-[var(--ink)]"
            >
              <Bell className="h-3.5 w-3.5" />
              {unreadCount > 0 && (
                <span className="absolute -top-1 -right-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-[#B91C1C] px-1 font-mono text-[10px] font-semibold leading-none text-white">
                  {unreadCount > 99 ? "99+" : unreadCount}
                </span>
              )}
              <span className="sr-only">Notifikasi</span>
            </Button>
          </PopoverTrigger>
        </TooltipTrigger>
        <TooltipContent>Notifikasi</TooltipContent>
      </Tooltip>

      <PopoverContent
        align="end"
        sideOffset={6}
        className="w-[380px] overflow-hidden rounded-[6px] border border-[var(--line)] bg-[var(--canvas)] p-0 shadow-[0_12px_32px_rgba(24,23,21,0.12)]"
      >
        {/* Header */}
        <div className="flex items-center justify-between gap-2 border-b border-[var(--line)] bg-[var(--canvas)] px-3.5 py-2.5">
          <div className="flex items-center gap-2">
            <h4 className="text-xs font-bold uppercase tracking-wider text-[var(--ink)]">
              Notifikasi
            </h4>
            {unreadCount > 0 && (
              <span className="rounded-[4px] bg-[var(--wa-tint)] px-1.5 py-0.5 font-mono text-[10px] font-semibold text-[var(--wa)]">
                {unreadCount} baru
              </span>
            )}
          </div>
          {unreadCount > 0 && (
            <button
              type="button"
              onClick={() => void markAllAsRead()}
              className="inline-flex items-center gap-1 rounded-[4px] px-1.5 py-1 text-[11px] font-medium text-[var(--wa)] transition-colors hover:bg-[var(--wa-tint)]"
            >
              <Check className="h-3 w-3" />
              Tandai dibaca
            </button>
          )}
        </div>

        {/* List */}
        <div className="max-h-[360px] overflow-y-auto divide-y divide-[var(--line)]">
          {loading ? (
            <div className="flex items-center justify-center gap-2 py-10 text-xs text-[var(--ink-3)]">
              <Loader2 className="h-3.5 w-3.5 animate-spin text-[var(--wa)]" />
              Memuat notifikasi...
            </div>
          ) : recentNotifications.length === 0 ? (
            <div className="px-4 py-10 text-center">
              <p className="text-xs font-medium text-[var(--ink-2)]">Belum ada notifikasi</p>
              <p className="mt-0.5 text-[11px] text-[var(--ink-3)]">
                Pemberitahuan aktivitas layanan akan muncul di sini.
              </p>
            </div>
          ) : (
            recentNotifications.map((notification) => {
              const meta = getNotificationMeta(notification.type);
              const Icon = meta.icon;
              return (
                <div
                  key={notification.id}
                  onClick={() => handleNotificationClick(notification)}
                  className={cn(
                    "group relative flex items-start gap-2.5 px-3.5 py-2.5 transition-colors cursor-pointer",
                    !notification.is_read
                      ? "bg-[var(--wa-tint)]/30 hover:bg-[var(--wa-tint)]/50"
                      : "bg-[var(--canvas)] hover:bg-[var(--subtle)]"
                  )}
                >
                  <div
                    className={cn(
                      "mt-0.5 flex size-7 shrink-0 items-center justify-center rounded-[5px]",
                      meta.toneClass
                    )}
                  >
                    <Icon className="h-3.5 w-3.5" />
                  </div>

                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-2">
                      <p
                        className={cn(
                          "truncate text-xs leading-tight",
                          !notification.is_read
                            ? "font-semibold text-[var(--ink)]"
                            : "font-medium text-[var(--ink-2)]"
                        )}
                      >
                        {notification.title}
                      </p>
                      <div className="flex shrink-0 items-center gap-1.5">
                        <span className="font-mono text-[10px] text-[var(--ink-3)] group-hover:hidden">
                          {formatNotificationRelative(notification.created_at)}
                        </span>
                        {!notification.is_read && (
                          <span className="size-1.5 rounded-full bg-[var(--wa)] group-hover:hidden" />
                        )}
                        <SimpleTooltip content="Hapus notifikasi">
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              void deleteNotification(notification.id);
                            }}
                            className="hidden h-5 w-5 items-center justify-center rounded-[4px] text-[var(--ink-3)] transition-colors hover:bg-[var(--line)]/60 hover:text-[var(--ink)] group-hover:inline-flex"
                          >
                            <X className="h-3 w-3" />
                          </button>
                        </SimpleTooltip>
                      </div>
                    </div>
                    <p className="mt-0.5 line-clamp-2 text-[11px] leading-snug text-[var(--ink-2)]">
                      {notification.message}
                    </p>
                  </div>
                </div>
              );
            })
          )}
        </div>

        {/* Footer */}
        <div className="border-t border-[var(--line)] bg-[var(--subtle)] px-3 py-2">
          <button
            type="button"
            onClick={() => {
              setOpen(false);
              navigate("/notifications");
            }}
            className="flex w-full items-center justify-center gap-1.5 rounded-[5px] py-1 text-xs font-medium text-[var(--ink-2)] transition-colors hover:bg-[var(--canvas)] hover:text-[var(--ink)]"
          >
            Lihat semua notifikasi
            <ArrowRight className="h-3 w-3" />
          </button>
        </div>
      </PopoverContent>
    </Popover>
  );
}
