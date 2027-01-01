import { SidebarProvider, SidebarInset } from "@/components/ui/sidebar";
import { AppSidebar } from "@/components/app-sidebar";
import { AppHeader } from "@/components/app-header";
import { BreadcrumbProvider } from "@/contexts/breadcrumb-context";
import { RouteContentSkeleton } from "@/components/ui/page-skeleton";
import { Suspense, useState, useEffect } from "react";
import { useLocation } from "react-router-dom";
import { useAuthStore } from "@/lib/store";

export function AppLayout({ children }: { children: React.ReactNode }) {
  const location = useLocation();
  // Key Suspense by pathname so React 19 + React Router v7 transitions immediately commit
  // and render the target page skeleton instead of staying stuck on the previous index page.
  const suspenseKey = location.pathname.startsWith('/reports') ? '/reports' : location.pathname;

  // Default sidebar to collapsed (hover-to-expand); user can pin open via toggle
  const getInitialState = () => {
    const savedState = localStorage.getItem('sidebar_pinned');
    return savedState === 'true';
  };

  const [open, setOpen] = useState(getInitialState);

  // Automatically refresh profile on mount to ensure we have the latest data (e.g. employee object)
  const { setUser } = useAuthStore();
  useEffect(() => {
    import("@/lib/api").then(({ authApi }) => {
      authApi.getProfile().then(res => {
        if (res.data) setUser(res.data);
      }).catch(console.error);
    });
  }, [setUser]);

  const handleOpenChange = (newOpen: boolean) => {
    setOpen(newOpen);
    localStorage.setItem('sidebar_pinned', String(newOpen));
  };

  return (
    <BreadcrumbProvider>
      <SidebarProvider open={open} onOpenChange={handleOpenChange}>
        <AppSidebar />
        <SidebarInset className="flex flex-col h-svh overflow-hidden bg-[var(--subtle)] min-w-0">
          <AppHeader />
          <div id="app-main-scroll-container" className="flex flex-col flex-1 min-h-0 overflow-y-auto bg-[var(--subtle)] min-w-0">
            <Suspense key={suspenseKey} fallback={<RouteContentSkeleton pathname={location.pathname} />}>
              {children}
            </Suspense>
          </div>
        </SidebarInset>
      </SidebarProvider>
    </BreadcrumbProvider>
  );
}
