import { useEffect, useRef } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { isDemoActive, subscribeModeChange } from '@/data/demoStore';

interface ReconnectOptions {
  initialDelay: number;
  maxDelay: number;
  maxRetries: number;
  backoffMultiplier: number;
}

const DEFAULT_RECONNECT_OPTS: ReconnectOptions = {
  initialDelay: 1000,
  maxDelay: 30000,
  maxRetries: 10,
  backoffMultiplier: 2,
};

interface DashboardWSMessage {
  type: 'dashboard_update';
  timestamp: number;
  backend: {
    status: string;
    uptime_human: string;
    version: string;
    items_count: number | null;
  };
  networking: {
    nginx_ok: boolean;
    latency_ms: number;
    x_process_time: string;
    x_server: string;
  };
}

export function useDashboardWebSocket(options?: Partial<ReconnectOptions>) {
  const queryClient = useQueryClient();
  const opts = { ...DEFAULT_RECONNECT_OPTS, ...options };

  const wsRef = useRef<WebSocket | null>(null);
  const reconnectTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const retryCountRef = useRef(0);
  const isMountedRef = useRef(true);

  useEffect(() => {
    isMountedRef.current = true;
    retryCountRef.current = 0;

    const proto = window.location.protocol === 'https:' ? 'wss' : 'ws';
    const wsBase = import.meta.env.VITE_WS_URL || `${proto}://${window.location.host}`;
    const wsUrl = `${wsBase}/ws/dashboard`;

    const connect = () => {
      if (!isMountedRef.current || isDemoActive()) return;

      console.log(`📡 Connecting to Dashboard Real-time Channel: ${wsUrl} (attempt ${retryCountRef.current + 1})`);
      const ws = new WebSocket(wsUrl);
      wsRef.current = ws;

      ws.onopen = () => {
        console.log('📡 Connected to Dashboard Real-time Channel successfully.');
        retryCountRef.current = 0;
      };

      ws.onmessage = (event) => {
        try {
          const payload: DashboardWSMessage = JSON.parse(event.data);

          if (payload.type === 'dashboard_update') {
            // Update dashboard cache with real-time data
            queryClient.setQueryData(['dashboard'], (old: any) => {
              if (!old) return old;
              return {
                ...old,
                inventory: {
                  ...old.inventory,
                  totalSkus: payload.backend.items_count ?? old.inventory.totalSkus,
                },
                system: {
                  ...old.system,
                  uptimeHuman: payload.backend.uptime_human,
                  uptimeSeconds: Math.floor(payload.timestamp - (Date.now() / 1000 - old.system.uptimeSeconds)),
                  timestamp: payload.timestamp,
                },
              };
            });
          }
        } catch (e) {
          console.warn('Failed to parse Dashboard WebSocket message:', e);
        }
      };

      ws.onclose = (e) => {
        if (!isMountedRef.current) return;

        console.log(`🔌 Disconnected from Dashboard Channel (code: ${e.code}). Reconnecting...`, e.reason);

        if (retryCountRef.current < opts.maxRetries) {
          const delay = Math.min(
            opts.initialDelay * Math.pow(opts.backoffMultiplier, retryCountRef.current),
            opts.maxDelay
          );
          retryCountRef.current++;

          console.log(`🔄 Dashboard reconnection attempt ${retryCountRef.current}/${opts.maxRetries} in ${delay}ms`);

          reconnectTimeoutRef.current = setTimeout(() => {
            connect();
          }, delay);
        } else {
          console.error('❌ Max Dashboard WebSocket reconnection attempts reached.');
        }
      };

      ws.onerror = (err) => {
        console.error('Dashboard WebSocket Error:', err);
      };
    };

    connect();

    const unsub = subscribeModeChange(() => {
      if (reconnectTimeoutRef.current) clearTimeout(reconnectTimeoutRef.current);
      if (wsRef.current) {
        wsRef.current.close();
        wsRef.current = null;
      }
      retryCountRef.current = 0;
      connect();
    });

    return () => {
      unsub();
      isMountedRef.current = false;
      if (reconnectTimeoutRef.current) {
        clearTimeout(reconnectTimeoutRef.current);
      }
      if (wsRef.current) {
        wsRef.current.close();
      }
    };
  }, [queryClient, opts.initialDelay, opts.maxDelay, opts.maxRetries, opts.backoffMultiplier]);
}

export default useDashboardWebSocket;