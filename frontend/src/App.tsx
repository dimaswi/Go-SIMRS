import { lazy, Suspense, useEffect } from 'react';
import { BrowserRouter, Routes, Route, Navigate, useLocation } from 'react-router-dom';
import { useAuthStore } from './lib/store';
import { AppLayout } from './components/layout/AppLayout';
import { ProtectedRoute as PermissionGuard } from './components/protected-route';
import { Toaster } from '@/components/ui/toaster';
import { Toaster as SonnerToaster } from '@/components/ui/sonner';
import { NotificationProvider } from '@/contexts/notification-context';
import { TooltipProvider, NativeTitleTooltipBridge } from '@/components/ui/tooltip';
import { RouteSuspenseSkeleton } from './components/ui/page-skeleton';
import { EmployeeRoutes, RegionRoutes, MasterDataRoutes, RoomRoutes, ProcedureRoutes, PatientRoutes, InventoryRoutes, MedicineRoutes, StockRequestRoutes, DistributionRoutes, PurchaseRoutes, LogisticsRoutes, StockOpnameRoutes, SupplierRoutes, RoomStockRoutes, QueueRoutes, RegistrationRoutes, IntegrationsRoutes, NutritionRoutes, ClinicalPackageRoutes } from './routes';
import { KioskRoutes } from './routes/KioskRoutes';
import { QueueDisplayRoutes } from './routes/QueueDisplayRoutes';
import { CounterRoutes } from './routes/CounterRoutes';
import { RoomQueueRoutes } from './routes/RoomQueueRoutes';

// Route modules (each module already lazy-loads its own page components internally)
import VisitRoutes from './routes/VisitRoutes';
import BillingRoutes from './routes/BillingRoutes';
import { ICDRoutes } from './routes/ICDRoutes';
import EKlaimRoutes from './routes/EKlaimRoutes';
import ReportRoutes from './routes/ReportRoutes';

// Lazy load pages
const LoginPage = lazy(() => import('./pages/auth/login'));
const DashboardPage = lazy(() => import('./pages/dashboard/index'));
const AccountPage = lazy(() => import('./pages/account/index'));
const SettingsPage = lazy(() => import('./pages/settings/index'));
const SignaturePINSetupPage = lazy(() => import('./pages/account/signature-pin'));
const AuditLogPage = lazy(() => import('./pages/settings/audit-log'));
const DisplaySettingsPage = lazy(() => import('./pages/settings/display'));
const NotificationsPage = lazy(() => import('./pages/notifications/index'));

// Public Bed Monitoring
const PublicBedMonitoring = lazy(() => import('./pages/rooms/public-monitoring'));

// Public Signature Verification
const VerifySignaturePage = lazy(() => import('./pages/verify/index'));

// Patient Sign
const PatientSignPage = lazy(() => import('./pages/patient-sign/index'));

// Bed Monitoring (Protected)
const BedMonitoringIndex = lazy(() => import('./pages/bed-monitoring/index'));
const BedMonitoringShow = lazy(() => import('./pages/rooms/monitoring'));

// Floor Plan
const VisitePage = lazy(() => import('./pages/visite/index'));

// Buildings
const BuildingsPage = lazy(() => import('./pages/buildings/index'));
const PPKPage = lazy(() => import('./pages/ppk/index'));

// Users
const UsersIndex = lazy(() => import('./pages/users/index'));
const UsersCreate = lazy(() => import('./pages/users/create'));
const UsersEdit = lazy(() => import('./pages/users/edit'));
const UsersShow = lazy(() => import('./pages/users/show'));

// Roles
const RolesIndex = lazy(() => import('./pages/roles/index'));
const RolesCreate = lazy(() => import('./pages/roles/create'));
const RolesEdit = lazy(() => import('./pages/roles/edit'));
const RolesShow = lazy(() => import('./pages/roles/show'));

// Permissions
const PermissionsIndex = lazy(() => import('./pages/permissions/index'));
const PermissionsCreate = lazy(() => import('./pages/permissions/create'));
const PermissionsEdit = lazy(() => import('./pages/permissions/edit'));
const PermissionsShow = lazy(() => import('./pages/permissions/show'));

// Patient Search (from header)
const PatientSearchIndex = lazy(() => import('./pages/patient-search/index'));
const PatientSearchShow = lazy(() => import('./pages/patient-search/show'));

// Admission Requests
const AdmissionRequestsShow = lazy(() => import('./pages/admisi/show'));

// Apotek Penjualan (Front Office)
const ApotekSalesIndex = lazy(() => import('./pages/apotek/index'));
const ApotekSaleCreate = lazy(() => import('./pages/apotek/create'));
const ApotekSaleEdit = lazy(() => import('./pages/apotek/edit'));
const ApotekSaleShow = lazy(() => import('./pages/apotek/show'));

// Check-in Scanner
const CheckInScannerPage = lazy(() => import('./pages/checkin/scanner'));

// Patient Portal (Public)
const PatientPortalLogin = lazy(() => import('./pages/patient-portal/login'));
const PatientPortalDashboard = lazy(() => import('./pages/patient-portal/dashboard'));

// Public Queue Booking
const AntreanOnlinePage = lazy(() => import('./pages/public/antrean-online'));

function LoadingFallback() {
  return <RouteSuspenseSkeleton />;
}

function ProtectedRoute({ children }: { children: React.ReactNode }) {
  const { isAuthenticated } = useAuthStore();

  if (!isAuthenticated) {
    return <Navigate to="/login" replace />;
  }

  return <AppLayout>{children}</AppLayout>;
}

function FullscreenProtectedRoute({ children }: { children: React.ReactNode }) {
  const { isAuthenticated } = useAuthStore();
  const location = useLocation();

  if (!isAuthenticated) {
    return <Navigate to="/login" replace />;
  }

  return (
    <div className="h-screen w-screen bg-background">
      <Suspense key={location.pathname} fallback={<LoadingFallback />}>
        {children}
      </Suspense>
    </div>
  );
}

function App() {
  // Load theme on app start
  useEffect(() => {
    const savedTheme = localStorage.getItem('theme');
    if (savedTheme === 'dark') {
      document.documentElement.classList.add('dark');
    } else {
      document.documentElement.classList.remove('dark');
    }
  }, []);

  return (
    <TooltipProvider delayDuration={150} skipDelayDuration={100}>
      <NotificationProvider>
        <BrowserRouter>
        <Suspense fallback={<LoadingFallback />}>
          <Routes>
            {/* Public Kiosk Route */}
            <Route path="/kiosk" element={<KioskRoutes />} />
            <Route path="/kiosk/:counterId" element={<KioskRoutes />} />

            {/* Public Queue Display */}
            <Route path="/queue-display/*" element={<QueueDisplayRoutes />} />

            {/* Public Bed Monitoring Display (for TV/public display) */}
            <Route path="/display/bed-monitoring" element={<PublicBedMonitoring />} />
            <Route path="/display/bed-monitoring/:id" element={<PublicBedMonitoring />} />

            {/* Public Signature Verification */}
            <Route path="/verify/:hash" element={<VerifySignaturePage />} />

            {/* Public Patient Signature */}
            <Route path="/patient-sign" element={<PatientSignPage />} />

            {/* Patient Portal (Public with patient authentication) */}
            <Route path="/portal" element={<PatientPortalLogin />} />
            <Route path="/portal/dashboard" element={<PatientPortalDashboard />} />

            {/* Public Queue Booking */}
            <Route path="/antrean-online" element={<AntreanOnlinePage />} />

            <Route path="/login" element={<LoginPage />} />
            <Route path="/dashboard" element={
              <ProtectedRoute>
                <PermissionGuard permission="dashboard.view">
                  <DashboardPage />
                </PermissionGuard>
              </ProtectedRoute>
            } />
            <Route path="/account" element={<ProtectedRoute><AccountPage /></ProtectedRoute>} />
            <Route path="/account/signature-pin" element={<ProtectedRoute><SignaturePINSetupPage /></ProtectedRoute>} />
            <Route path="/notifications" element={<ProtectedRoute><NotificationsPage /></ProtectedRoute>} />
            <Route path="/settings" element={
              <ProtectedRoute>
                <PermissionGuard permission="settings.view">
                  <SettingsPage />
                </PermissionGuard>
              </ProtectedRoute>
            } />
            <Route path="/settings/audit-log" element={
              <ProtectedRoute>
                <PermissionGuard permission="settings.view">
                  <AuditLogPage />
                </PermissionGuard>
              </ProtectedRoute>
            } />
            <Route path="/settings/display" element={
              <ProtectedRoute>
                <PermissionGuard permission="settings.view">
                  <DisplaySettingsPage />
                </PermissionGuard>
              </ProtectedRoute>
            } />

            {/* Bed Monitoring (Protected) */}
            <Route path="/bed-monitoring" element={
              <ProtectedRoute>
                <PermissionGuard permission="bed_monitoring.view">
                  <BedMonitoringIndex />
                </PermissionGuard>
              </ProtectedRoute>
            } />
            <Route path="/bed-monitoring/:id" element={
              <ProtectedRoute>
                <PermissionGuard permission="bed_monitoring.view">
                  <BedMonitoringShow />
                </PermissionGuard>
              </ProtectedRoute>
            } />

            {/* Visite IRNA (Fullscreen map-based ward rounds — no sidebar/header) */}
            <Route path="/visite" element={
              <FullscreenProtectedRoute>
                <PermissionGuard permission="visits.view">
                  <VisitePage />
                </PermissionGuard>
              </FullscreenProtectedRoute>
            } />

            {/* Legacy Floor Plan route redirects to Visite */}
            <Route path="/floor-plan" element={<Navigate to="/visite" replace />} />

            {/* Buildings */}
            <Route path="/buildings" element={
              <ProtectedRoute>
                <PermissionGuard permission="buildings.view">
                  <BuildingsPage />
                </PermissionGuard>
              </ProtectedRoute>
            } />

            {/* Master PPK */}
            <Route path="/ppk" element={
              <ProtectedRoute>
                <PermissionGuard permission="ppk.view">
                  <PPKPage />
                </PermissionGuard>
              </ProtectedRoute>
            } />

            {/* Check-in Scanner */}
            <Route path="/checkin" element={<FullscreenProtectedRoute><CheckInScannerPage /></FullscreenProtectedRoute>} />

            {/* Users */}
            <Route path="/users" element={
              <ProtectedRoute>
                <PermissionGuard permission="users.view">
                  <UsersIndex />
                </PermissionGuard>
              </ProtectedRoute>
            } />
            <Route path="/users/create" element={
              <ProtectedRoute>
                <PermissionGuard permission="users.create">
                  <UsersCreate />
                </PermissionGuard>
              </ProtectedRoute>
            } />
            <Route path="/users/:id" element={
              <ProtectedRoute>
                <PermissionGuard permission="users.view">
                  <UsersShow />
                </PermissionGuard>
              </ProtectedRoute>
            } />
            <Route path="/users/:id/edit" element={
              <ProtectedRoute>
                <PermissionGuard permission="users.update">
                  <UsersEdit />
                </PermissionGuard>
              </ProtectedRoute>
            } />

            {/* Roles */}
            <Route path="/roles" element={
              <ProtectedRoute>
                <PermissionGuard permission="roles.view">
                  <RolesIndex />
                </PermissionGuard>
              </ProtectedRoute>
            } />
            <Route path="/roles/create" element={
              <ProtectedRoute>
                <PermissionGuard permission="roles.create">
                  <RolesCreate />
                </PermissionGuard>
              </ProtectedRoute>
            } />
            <Route path="/roles/:id" element={
              <ProtectedRoute>
                <PermissionGuard permission="roles.view">
                  <RolesShow />
                </PermissionGuard>
              </ProtectedRoute>
            } />
            <Route path="/roles/:id/edit" element={
              <ProtectedRoute>
                <PermissionGuard permission="roles.update">
                  <RolesEdit />
                </PermissionGuard>
              </ProtectedRoute>
            } />

            {/* Permissions */}
            <Route path="/permissions" element={
              <ProtectedRoute>
                <PermissionGuard permission="permissions.view">
                  <PermissionsIndex />
                </PermissionGuard>
              </ProtectedRoute>
            } />
            <Route path="/permissions/create" element={
              <ProtectedRoute>
                <PermissionGuard permission="permissions.create">
                  <PermissionsCreate />
                </PermissionGuard>
              </ProtectedRoute>
            } />
            <Route path="/permissions/:id" element={
              <ProtectedRoute>
                <PermissionGuard permission="permissions.view">
                  <PermissionsShow />
                </PermissionGuard>
              </ProtectedRoute>
            } />
            <Route path="/permissions/:id/edit" element={
              <ProtectedRoute>
                <PermissionGuard permission="permissions.update">
                  <PermissionsEdit />
                </PermissionGuard>
              </ProtectedRoute>
            } />

            {/* Patient Search (from header) */}
            <Route path="/patient-search" element={
              <ProtectedRoute>
                <PermissionGuard permission="patients.view">
                  <PatientSearchIndex />
                </PermissionGuard>
              </ProtectedRoute>
            } />
            <Route path="/patient-search/:id" element={
              <ProtectedRoute>
                <PermissionGuard permission="patients.view">
                  <PatientSearchShow />
                </PermissionGuard>
              </ProtectedRoute>
            } />

            {/* Admission Requests */}
            <Route path="/admisi" element={
              <ProtectedRoute>
                <PermissionGuard permission="registrations.view">
                  <Navigate to="/registrations?tab=admission_requests" replace />
                </PermissionGuard>
              </ProtectedRoute>
            } />
            <Route path="/admisi/:id" element={
              <ProtectedRoute>
                <PermissionGuard permission="registrations.view">
                  <AdmissionRequestsShow />
                </PermissionGuard>
              </ProtectedRoute>
            } />

            {/* Employees */}
            {EmployeeRoutes(ProtectedRoute)}

            {/* Regions */}
            {RegionRoutes(ProtectedRoute)}

            {/* Master Data */}
            {MasterDataRoutes(ProtectedRoute)}

            {/* Counters */}
            <Route path="/counters/*" element={<ProtectedRoute><CounterRoutes /></ProtectedRoute>} />

            {/* Rooms */}
            {RoomRoutes(ProtectedRoute)}

            {/* Procedures */}
            {ProcedureRoutes(ProtectedRoute)}

            {/* Patients */}
            {PatientRoutes(ProtectedRoute)}

            {/* Inventories */}
            {InventoryRoutes(ProtectedRoute)}

            {/* Medicines */}
            {MedicineRoutes(ProtectedRoute)}

            {/* Logistics Dashboard */}
            {LogisticsRoutes(ProtectedRoute)}

            {/* Stock Requests */}
            {StockRequestRoutes(ProtectedRoute)}

            {/* Distributions */}
            {DistributionRoutes(ProtectedRoute)}

            {/* Purchases */}
            {PurchaseRoutes(ProtectedRoute)}

            {/* Stock Opname */}
            {StockOpnameRoutes(ProtectedRoute)}

            {/* Suppliers */}
            <Route path="/suppliers/*" element={<ProtectedRoute><SupplierRoutes /></ProtectedRoute>} />

            {/* Queues */}
            {QueueRoutes(ProtectedRoute)}

            {/* Registrations */}
            {RegistrationRoutes(ProtectedRoute)}

            {/* Room Queues */}
            {RoomQueueRoutes(ProtectedRoute)}

            {/* Visits */}
            <Route path="/visits/*" element={<ProtectedRoute><VisitRoutes /></ProtectedRoute>} />

            {/* Billing & Kasir */}
            <Route path="/billing/*" element={<ProtectedRoute><BillingRoutes /></ProtectedRoute>} />

            {/* Apotek Penjualan (Front Office) */}
            <Route path="/apotek" element={<ProtectedRoute><PermissionGuard permission="pharmacy_otc.view"><ApotekSalesIndex /></PermissionGuard></ProtectedRoute>} />
            <Route path="/apotek/create" element={<ProtectedRoute><PermissionGuard permission="pharmacy_otc.create"><ApotekSaleCreate /></PermissionGuard></ProtectedRoute>} />
            <Route path="/apotek/:id" element={<ProtectedRoute><PermissionGuard permission="pharmacy_otc.view"><ApotekSaleShow /></PermissionGuard></ProtectedRoute>} />
            <Route path="/apotek/:id/edit" element={<ProtectedRoute><PermissionGuard permission="pharmacy_otc.update"><ApotekSaleEdit /></PermissionGuard></ProtectedRoute>} />

            {/* E-Klaim */}
            <Route path="/eklaim/*" element={<ProtectedRoute><EKlaimRoutes /></ProtectedRoute>} />

            {/* Room Stock */}
            {RoomStockRoutes(ProtectedRoute)}

            {/* ICD Codes */}
            <Route path="/icd/*" element={<ProtectedRoute><ICDRoutes /></ProtectedRoute>} />

            {/* BPJS */}
            {IntegrationsRoutes(ProtectedRoute)}

            {/* Nutrition / Gizi */}
            {NutritionRoutes(ProtectedRoute)}

            {/* Clinical Packages */}
            {ClinicalPackageRoutes(ProtectedRoute)}

            {/* Reports / Laporan */}
            <Route path="/reports/*" element={
              <ProtectedRoute>
                <PermissionGuard permission="reports.view">
                  <ReportRoutes />
                </PermissionGuard>
              </ProtectedRoute>
            } />

            <Route path="/" element={<Navigate to="/dashboard" replace />} />
          </Routes>
        </Suspense>
        <Toaster />
        <SonnerToaster position="top-right" richColors visibleToasts={1} />
        <NativeTitleTooltipBridge />
      </BrowserRouter>
    </NotificationProvider>
    </TooltipProvider>
  );
}

export default App;
