import apiClient, { withDemoFallback } from './client';
import { DashboardData } from './types';
import { demoApi } from '@/data/demoStore';

export const dashboardApi = {
  getDashboardData: (): Promise<DashboardData> =>
    withDemoFallback(
      () => apiClient.get('/dashboard'),
      () => demoApi.dashboard.getDashboardData()
    ),
};
