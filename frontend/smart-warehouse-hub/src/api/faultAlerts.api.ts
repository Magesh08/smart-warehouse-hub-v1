import apiClient, { withDemoFallback } from './client';
import {
  FaultAlert,
  FaultAlertCreate,
  FaultAlertStats,
  FaultAlertUpdate,
  FaultStatus,
} from './types';
import { demoApi } from '@/data/demoStore';

export const faultAlertsApi = {
  getAll: (params?: {
    search?: string;
    source_type?: string;
    severity?: string;
    status?: string;
  }): Promise<FaultAlert[]> =>
    withDemoFallback(
      () => apiClient.get('/fault-alerts', { params }),
      () => demoApi.faultAlerts.getAll(params)
    ),

  getStats: (): Promise<FaultAlertStats> =>
    withDemoFallback(
      () => apiClient.get('/fault-alerts/stats'),
      () => demoApi.faultAlerts.getStats()
    ),

  create: (data: FaultAlertCreate): Promise<FaultAlert> =>
    withDemoFallback(
      () => apiClient.post('/fault-alerts', data),
      () => demoApi.faultAlerts.create(data)
    ),

  update: (id: number, data: FaultAlertUpdate): Promise<FaultAlert> =>
    withDemoFallback(
      () => apiClient.patch(`/fault-alerts/${id}`, data),
      () => demoApi.faultAlerts.update(id, data)
    ),

  updateStatus: (id: number, status: FaultStatus, resolvedBy?: string): Promise<FaultAlert> =>
    withDemoFallback(
      () => apiClient.patch(`/fault-alerts/${id}/status`, { status, resolvedBy }),
      () => demoApi.faultAlerts.updateStatus(id, status, resolvedBy)
    ),

  delete: (id: number): Promise<any> =>
    withDemoFallback(
      () => apiClient.delete(`/fault-alerts/${id}`),
      () => demoApi.faultAlerts.delete(id)
    ),
};
