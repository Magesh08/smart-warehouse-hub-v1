import React from 'react';
import { useConnectionMonitor } from '@/hooks/use-db-health';
import { motion } from 'framer-motion';
import { Database, Wifi, AlertTriangle, CheckCircle2, WifiOff, Server } from 'lucide-react';

const qualityStyles = {
  excellent: { dot: 'bg-[hsl(var(--success))]', label: 'Excellent' },
  good: { dot: 'bg-[hsl(var(--success))]', label: 'Good' },
  poor: { dot: 'bg-[hsl(var(--warning))]', label: 'Poor' },
  offline: { dot: 'bg-[hsl(var(--danger))]', label: 'Offline' },
};

const wsStyles = {
  connected: { dot: 'bg-[hsl(var(--success))]', label: 'Connected' },
  reconnecting: { dot: 'bg-[hsl(var(--warning))] animate-pulse', label: 'Reconnecting...' },
  disconnected: { dot: 'bg-[hsl(var(--danger))]', label: 'Disconnected' },
};

export function ConnectionStatus() {
  const { database, websocket, overall } = useConnectionMonitor();

  // Only show if there's an issue or on hover
  const [showDetails, setShowDetails] = React.useState(false);

  if (overall === 'healthy' && !showDetails) return null;

  const wsKey = websocket.connected ? 'connected' : websocket.reconnecting ? 'reconnecting' : 'disconnected';

  return (
    <motion.div
      initial={{ opacity: 0, y: -10 }}
      animate={{ opacity: 1, y: 0 }}
      className="fixed bottom-4 right-4 z-50"
      onMouseEnter={() => setShowDetails(true)}
      onMouseLeave={() => setShowDetails(false)}
    >
      <motion.div
        initial={{ opacity: 0, scale: 0.9 }}
        animate={{ opacity: 1, scale: 1 }}
        className={`glass-strong rounded-xl shadow-xl border ${
          overall === 'critical' ? 'border-destructive/30' :
          overall === 'degraded' ? 'border-warning/30' : 'border-success/30'
        } ${showDetails ? 'w-72' : 'w-auto'} p-3`}
      >
        <div className="flex items-center gap-2">
          {/* Overall Status */}
          <div className="flex items-center gap-1.5">
            <Server className={`w-4 h-4 ${
              overall === 'healthy' ? 'text-success' :
              overall === 'degraded' ? 'text-warning' : 'text-destructive'
            }`} />
            <span className="text-xs font-medium text-foreground capitalize hidden sm:block">
              {overall === 'healthy' ? 'All Systems' : overall === 'degraded' ? 'Degraded' : 'Critical'}
            </span>
          </div>

          {/* Expandable Details */}
          {showDetails && (
            <motion.div
              initial={{ opacity: 0, width: 0 }}
              animate={{ opacity: 1, width: 'auto' }}
              className="flex-1 overflow-hidden"
            >
              <div className="flex items-center gap-4 ml-2 border-l border-border/50 pl-3">
                {/* Database */}
                <div className="flex items-center gap-1.5">
                  <Database className="w-3.5 h-3.5 text-muted-foreground" />
                  <div className="flex items-center gap-1">
                    <span className={`w-2 h-2 rounded-full ${qualityStyles[database.quality].dot}`} />
                    <span className="text-xs text-muted-foreground">{qualityStyles[database.quality].label}</span>
                    <span className="text-[10px] text-muted-foreground/60 font-mono">
                      {database.latency}ms
                    </span>
                  </div>
                </div>

                {/* WebSocket */}
                <div className="flex items-center gap-1.5">
                  <Wifi className="w-3.5 h-3.5 text-muted-foreground" />
                  <div className="flex items-center gap-1">
                    <span className={`w-2 h-2 rounded-full ${wsStyles[wsKey].dot}`} />
                    <span className="text-xs text-muted-foreground">{wsStyles[wsKey].label}</span>
                  </div>
                </div>
              </div>
            </motion.div>
          )}
        </div>
      </motion.div>
    </motion.div>
  );
}

export default ConnectionStatus;