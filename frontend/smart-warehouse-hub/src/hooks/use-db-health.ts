import { useQuery, useQueryClient } from '@tanstack/react-query';
import { checkApiHealth, withRetry } from '@/api/client';
import { useEffect, useState, useCallback } from 'react';

interface DBHealthState {
  connected: boolean;
  latency: number;
  lastCheck: Date | null;
  error: string | null;
}

const HEALTH_CHECK_INTERVAL = 30000; // 30 seconds

export function useDatabaseHealth() {
  const queryClient = useQueryClient();
  const [health, setHealth] = useState<DBHealthState>({
    connected: true,
    latency: 0,
    lastCheck: null,
    error: null,
  });

  // Periodic health check
  const { data, isLoading, error, refetch } = useQuery({
    queryKey: ['dbHealth'],
    queryFn: async () => {
      const result = await withRetry(checkApiHealth, { retries: 2, baseDelay: 500 });
      return result;
    },
    refetchInterval: HEALTH_CHECK_INTERVAL,
    retry: 1,
    staleTime: 10000,
  });

  // Update local state from query
  useEffect(() => {
    if (data) {
      setHealth({
        connected: data.healthy,
        latency: data.latency,
        lastCheck: new Date(),
        error: data.healthy ? null : 'Database connection failed',
      });
    }
  }, [data]);

  // Handle query errors
  useEffect(() => {
    if (error) {
      setHealth(prev => ({
        ...prev,
        connected: false,
        error: error instanceof Error ? error.message : 'Health check failed',
        lastCheck: new Date(),
      }));
    }
  }, [error]);

  // Manual health check
  const checkNow = useCallback(async () => {
    const result = await refetch();
    return result.data;
  }, [refetch]);

  // Get connection quality indicator
  const getQuality = useCallback((): 'excellent' | 'good' | 'poor' | 'offline' => {
    if (!health.connected) return 'offline';
    if (health.latency < 100) return 'excellent';
    if (health.latency < 300) return 'good';
    return 'poor';
  }, [health.connected, health.latency]);

  return {
    ...health,
    isChecking: isLoading,
    quality: getQuality(),
    checkNow,
    refetch,
  };
}

// Hook for monitoring all API connections
export function useConnectionMonitor() {
  const dbHealth = useDatabaseHealth();
  const [wsConnected, setWsConnected] = useState(false);
  const [wsReconnecting, setWsReconnecting] = useState(false);

  // This would integrate with WebSocket connection state
  // For now, we expose the interface for future enhancement

  const overallHealth = dbHealth.connected && wsConnected ? 'healthy' :
                        dbHealth.connected || wsConnected ? 'degraded' : 'critical';

  return {
    database: dbHealth,
    websocket: {
      connected: wsConnected,
      reconnecting: wsReconnecting,
    },
    overall: overallHealth,
    // Actions
    setWebsocketStatus: (connected: boolean) => setWsConnected(connected),
    setWebsocketReconnecting: (reconnecting: boolean) => setWsReconnecting(reconnecting),
  };
}

export default useDatabaseHealth;