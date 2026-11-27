import { useQuery } from '@tanstack/react-query';
import { dashboardApi } from '../api/dashboard.api';
import { useConnectionMonitor } from './use-db-health';

export function useDashboardData() {
  const { database } = useConnectionMonitor();

  return useQuery({
    queryKey: ['dashboard'],
    queryFn: () => dashboardApi.getDashboardData(),
    staleTime: 15000,
    enabled: database.connected,
    retry: (failureCount, error) => {
      if (!database.connected) return false;
      return failureCount < 2;
    },
  });
}
