import { useEffect, useRef, useCallback } from 'react';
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

interface WebSocketState {
  connected: boolean;
  reconnecting: boolean;
  retryCount: number;
  lastMessage: Date | null;
}

export function useWarehouseWebSocket(
  options?: Partial<ReconnectOptions>,
  onStateChange?: (state: WebSocketState) => void
) {
  const queryClient = useQueryClient();
  const optsRef = useRef<ReconnectOptions>({ ...DEFAULT_RECONNECT_OPTS, ...options });
  optsRef.current = { ...DEFAULT_RECONNECT_OPTS, ...options };

  const onStateChangeRef = useRef(onStateChange);
  onStateChangeRef.current = onStateChange;

  const wsRef = useRef<WebSocket | null>(null);
  const reconnectTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const retryCountRef = useRef(0);
  const isMountedRef = useRef(true);
  const stateRef = useRef<WebSocketState>({
    connected: false,
    reconnecting: false,
    retryCount: 0,
    lastMessage: null,
  });

  const updateState = useCallback((partial: Partial<WebSocketState>) => {
    stateRef.current = { ...stateRef.current, ...partial };
    onStateChangeRef.current?.(stateRef.current);
  }, []);

  const connect = useCallback(() => {
    if (!isMountedRef.current) return;
    if (isDemoActive()) {
      updateState({ connected: true, reconnecting: false, retryCount: 0 });
      return;
    }

    const proto = window.location.protocol === 'https:' ? 'wss' : 'ws';
    const wsBase = import.meta.env.VITE_WS_URL || `${proto}://${window.location.host}`;
    const wsUrl = `${wsBase}/ws/warehouse`;

    console.log(`📡 Connecting to Warehouse Real-time Event Channel: ${wsUrl} (attempt ${retryCountRef.current + 1})`);
    updateState({ reconnecting: retryCountRef.current > 0, retryCount: retryCountRef.current });

    const ws = new WebSocket(wsUrl);
    wsRef.current = ws;

    ws.onopen = () => {
      console.log('📡 Connected to Warehouse Real-time Event Channel successfully.');
      retryCountRef.current = 0;
      updateState({ connected: true, reconnecting: false, retryCount: 0 });
    };

    ws.onmessage = (event) => {
      try {
        const payload = JSON.parse(event.data);
        const eventType = payload.event_type || payload.metadata?.event_type;

        console.log('🔔 Received Real-time Domain Event:', eventType, payload);
        updateState({ lastMessage: new Date() });

        if (eventType && typeof eventType === 'string') {
          if (eventType.startsWith('inventory.')) {
            queryClient.invalidateQueries({ queryKey: ['inventory'] });
            queryClient.invalidateQueries({ queryKey: ['inventoryStats'] });
            queryClient.invalidateQueries({ queryKey: ['dashboard'] });
          } else if (eventType.startsWith('order.')) {
            queryClient.invalidateQueries({ queryKey: ['orders'] });
            queryClient.invalidateQueries({ queryKey: ['ordersStats'] });
            queryClient.invalidateQueries({ queryKey: ['dashboard'] });
          } else if (eventType.startsWith('robot.')) {
            queryClient.invalidateQueries({ queryKey: ['robots'] });
            queryClient.invalidateQueries({ queryKey: ['dashboard'] });
          } else if (eventType.startsWith('fault_alert.')) {
            queryClient.invalidateQueries({ queryKey: ['faultAlerts'] });
            queryClient.invalidateQueries({ queryKey: ['faultAlertStats'] });
            queryClient.invalidateQueries({ queryKey: ['dashboard'] });
          }
        }
      } catch (e) {
        console.warn('Failed to parse WebSocket message JSON:', e);
      }
    };

    ws.onclose = (e) => {
      if (!isMountedRef.current) return;

      console.log(`🔌 Disconnected from Warehouse Event Channel (code: ${e.code}). Reconnecting...`, e.reason);
      updateState({ connected: false });

      if (retryCountRef.current < optsRef.current.maxRetries) {
        const delay = Math.min(
          optsRef.current.initialDelay * Math.pow(optsRef.current.backoffMultiplier, retryCountRef.current),
          optsRef.current.maxDelay
        );
        retryCountRef.current++;

        console.log(`🔄 Reconnection attempt ${retryCountRef.current}/${optsRef.current.maxRetries} in ${delay}ms`);

        reconnectTimeoutRef.current = setTimeout(() => {
          connect();
        }, delay);
      } else {
        console.error('❌ Max WebSocket reconnection attempts reached. Please refresh the page.');
        updateState({ reconnecting: false });
      }
    };

    ws.onerror = (err) => {
      console.error('WebSocket Error:', err);
      // onclose will handle reconnection
    };
  }, [queryClient, updateState]);

  useEffect(() => {
    isMountedRef.current = true;
    retryCountRef.current = 0;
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
  }, [connect]);

  // Public API
  const sendMessage = useCallback((message: object) => {
    if (wsRef.current?.readyState === WebSocket.OPEN) {
      wsRef.current.send(JSON.stringify(message));
      return true;
    }
    return false;
  }, []);

  const getState = useCallback(() => stateRef.current, []);

  return {
    sendMessage,
    getState,
    // For backward compatibility
    isConnected: stateRef.current.connected,
  };
}

export default useWarehouseWebSocket;
