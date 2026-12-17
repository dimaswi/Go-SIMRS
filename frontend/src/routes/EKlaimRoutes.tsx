import { Navigate, Route, Routes, useParams } from 'react-router-dom';
import { ProtectedRoute as PermissionGuard } from '@/components/protected-route';
import EKlaimDashboard from '@/pages/eklaim';
import ListSEP from '@/pages/eklaim-local/list-sep';
import SEPDetail from '@/pages/eklaim-local/sep-detail';
import EklaimList from '@/pages/eklaim-local/eklaim-list';
import EklaimDetail from '@/pages/eklaim-local/eklaim-detail';
import EklaimLogs from '@/pages/eklaim-local/logs';
import AllEklaimLogs from '@/pages/eklaim-local/all-logs';
import EklaimReport from '@/pages/eklaim-local/report';
import RMCasemixPage from '@/pages/eklaim-local/rm-casemix-page';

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
