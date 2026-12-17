import { lazy } from 'react';
import { Navigate, Route, Routes, useParams } from 'react-router-dom';
import { ProtectedRoute as PermissionGuard } from '@/components/protected-route';

const EKlaimDashboard = lazy(() => import('@/pages/eklaim'));
const ListSEP = lazy(() => import('@/pages/eklaim-local/list-sep'));
const SEPDetail = lazy(() => import('@/pages/eklaim-local/sep-detail'));
const EklaimList = lazy(() => import('@/pages/eklaim-local/eklaim-list'));
const EklaimDetail = lazy(() => import('@/pages/eklaim-local/eklaim-detail'));
const EklaimLogs = lazy(() => import('@/pages/eklaim-local/logs'));
const AllEklaimLogs = lazy(() => import('@/pages/eklaim-local/all-logs'));
const EklaimReport = lazy(() => import('@/pages/eklaim-local/report'));
const RMCasemixPage = lazy(() => import('@/pages/eklaim-local/rm-casemix-page'));

function CetakanRedirect() {
  const { id } = useParams();
  return <Navigate to={`/eklaim/data-klaim/${id}/rekam-medis?cetakan=1`} replace />;
}

export default function EKlaimRoutes() {
  return (
    <Routes>
      {/* Dashboard */}
      <Route index element={<PermissionGuard permission="eklaim.dashboard.view"><EKlaimDashboard /></PermissionGuard>} />
      {/* E-Klaim Local Server */}
      <Route path="list-sep" element={<PermissionGuard permission="eklaim.sep.view"><ListSEP /></PermissionGuard>} />
      <Route path="list-sep/:sepId" element={<PermissionGuard permission="eklaim.sep.view"><SEPDetail /></PermissionGuard>} />
      <Route path="data-klaim" element={<PermissionGuard permission="eklaim.klaim.view"><EklaimList /></PermissionGuard>} />
      <Route path="data-klaim/:id" element={<PermissionGuard permission="eklaim.klaim.view"><EklaimDetail /></PermissionGuard>} />
      <Route path="data-klaim/:id/rekam-medis" element={<PermissionGuard permission="eklaim.klaim.view"><RMCasemixPage /></PermissionGuard>} />
      <Route path="data-klaim/:id/cetakan" element={<PermissionGuard permission="eklaim.klaim.view"><CetakanRedirect /></PermissionGuard>} />
      <Route path="data-klaim/:id/logs" element={<PermissionGuard permission="eklaim.klaim.view"><EklaimLogs /></PermissionGuard>} />
      <Route path="report" element={<PermissionGuard permission="eklaim.report.view"><EklaimReport /></PermissionGuard>} />
      <Route path="log" element={<PermissionGuard permission="eklaim.log.view"><AllEklaimLogs /></PermissionGuard>} />
    </Routes>
  );
}
