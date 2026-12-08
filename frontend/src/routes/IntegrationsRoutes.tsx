import { Route, Navigate } from 'react-router-dom';
import { lazy } from 'react';
import { ProtectedRoute as PermissionGuard } from '@/components/protected-route';

// Lazy load components
const IntegrationsConfig = lazy(() => import('@/pages/integrations/config'));
const SatuSehatSender = lazy(() => import('@/pages/integrations/satusehat-sender'));
const SatuSehatLogs = lazy(() => import('@/pages/integrations/satusehat-logs'));

// BPJS Pages
const BPJSLogs = lazy(() => import('@/pages/bpjs/logs'));
const BPJSAPITester = lazy(() => import('@/pages/bpjs/api-tester'));
const BPJSQueueMonitoring = lazy(() => import('@/pages/bpjs/queue-monitoring'));
const BPJSTools = lazy(() => import('@/pages/bpjs/tools'));
const BPJSAplicare = lazy(() => import('@/pages/bpjs/aplicare'));
const BPJSSEPMonitoring = lazy(() => import('@/pages/bpjs/sep-monitoring'));
const BPJSSPRIMonitoring = lazy(() => import('@/pages/bpjs/spri-monitoring'));
const BPJSSuratKontrolMonitoring = lazy(() => import('@/pages/bpjs/surat-kontrol-monitoring'));
const BPJSRujukanMonitoring = lazy(() => import('@/pages/bpjs/rujukan-monitoring'));

export function IntegrationsRoutes(ProtectedRoute: React.ComponentType<{ children: React.ReactNode }>) {
  return (
    <>
      <Route path="/integrations/config" element={
        <ProtectedRoute>
          <PermissionGuard permission="integrations.view">
            <IntegrationsConfig />
          </PermissionGuard>
        </ProtectedRoute>
      } />
      <Route path="/integrations/satusehat" element={
        <ProtectedRoute>
          <PermissionGuard permission="integrations.view">
            <SatuSehatSender />
          </PermissionGuard>
        </ProtectedRoute>
      } />
      <Route path="/integrations/satusehat/send" element={
        <Navigate to="/integrations/satusehat" replace />
      } />
      <Route path="/integrations/satusehat/logs" element={
        <ProtectedRoute>
          <PermissionGuard permission="integrations.view">
            <SatuSehatLogs />
          </PermissionGuard>
        </ProtectedRoute>
      } />

      {/* BPJS Routes */}
      <Route path="/bpjs/logs" element={
        <ProtectedRoute>
          <PermissionGuard permission="integrations.view">
            <BPJSLogs />
          </PermissionGuard>
        </ProtectedRoute>
      } />
      <Route path="/bpjs/api-tester" element={
        <ProtectedRoute>
          <PermissionGuard permission="integrations.view">
            <BPJSAPITester />
          </PermissionGuard>
        </ProtectedRoute>
      } />
      <Route path="/bpjs/queue-monitoring" element={
        <ProtectedRoute>
          <PermissionGuard permission="integrations.view">
            <BPJSQueueMonitoring />
          </PermissionGuard>
        </ProtectedRoute>
      } />
      <Route path="/bpjs/tools" element={
        <ProtectedRoute>
          <PermissionGuard permission="integrations.view">
            <BPJSTools />
          </PermissionGuard>
        </ProtectedRoute>
      } />
      <Route path="/bpjs/aplicare" element={
        <ProtectedRoute>
          <PermissionGuard permission="integrations.view">
            <BPJSAplicare />
          </PermissionGuard>
        </ProtectedRoute>
      } />
      <Route path="/bpjs/sep-monitoring" element={
        <ProtectedRoute>
          <PermissionGuard permission="integrations.view">
            <BPJSSEPMonitoring />
          </PermissionGuard>
        </ProtectedRoute>
      } />
      <Route path="/bpjs/spri-monitoring" element={
        <ProtectedRoute>
          <PermissionGuard permission="integrations.view">
            <BPJSSPRIMonitoring />
          </PermissionGuard>
        </ProtectedRoute>
      } />
      <Route path="/bpjs/surat-kontrol-monitoring" element={
        <ProtectedRoute>
          <PermissionGuard permission="integrations.view">
            <BPJSSuratKontrolMonitoring />
          </PermissionGuard>
        </ProtectedRoute>
      } />
      <Route path="/bpjs/rujukan-monitoring" element={
        <ProtectedRoute>
          <PermissionGuard permission="integrations.view">
            <BPJSRujukanMonitoring />
          </PermissionGuard>
        </ProtectedRoute>
      } />
    </>
  );
}
