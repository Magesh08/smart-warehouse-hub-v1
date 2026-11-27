import { robots } from "@/data/warehouse";
import { motion } from "framer-motion";
import { Bot, Battery, MapPin, Play, Square, AlertOctagon, Navigation, Wifi, Activity } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useState } from "react";

const statusStyle: Record<string, { dot: string; label: string; color: string; bg: string }> = {
  idle: { dot: 'slot-empty', label: 'Idle', color: 'text-[hsl(var(--success))]', bg: 'bg-[hsl(var(--success-soft))]' },
  moving: { dot: 'slot-inprogress animate-pulse', label: 'Moving', color: 'text-[hsl(var(--brand))]', bg: 'bg-[hsl(var(--brand-soft))]' },
  charging: { dot: 'slot-reserved', label: 'Charging', color: 'text-[hsl(var(--warning))]', bg: 'bg-[hsl(var(--warning-soft))]' },
  error: { dot: 'danger animate-pulse', label: 'Error', color: 'text-[hsl(var(--danger))]', bg: 'bg-[hsl(var(--danger-soft))]' },
};

export default function Robots() {
  const [eStop, setEStop] = useState(false);

  return (
    <div className="space-y-6 container-page max-w-5xl">
      <div className="section-header">
        <div>
          <h1 className="page-title">Robot Control</h1>
          <p className="page-subtitle">AGV / AMR Fleet Management</p>
        </div>
        <Button
          onClick={() => setEStop(!eStop)}
          variant={eStop ? "default" : "ghost"}
          className={`gap-2 ${eStop ? 'bg-[hsl(var(--danger))] text-white' : 'text-[hsl(var(--danger))] hover:bg-[hsl(var(--danger-soft))]'}`}
          size="sm"
        >
          <AlertOctagon className="w-4 h-4" />
          {eStop ? 'E-STOP ACTIVE' : 'Emergency Stop'}
        </Button>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {robots.map((robot, i) => {
          const s = statusStyle[robot.status];
          const batteryColor = robot.battery > 50 ? 'slot-empty' : robot.battery > 20 ? 'slot-reserved' : 'danger';

          return (
            <motion.div
              key={robot.id}
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: i * 0.05 }}
              className="surface p-5 rounded-xl surface-hover"
            >
              <div className="flex items-center justify-between mb-4">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-lg bg-[hsl(var(--brand-soft))] flex items-center justify-center">
                    <Bot className={`w-5 h-5 text-[hsl(var(--brand))] ${robot.status === 'moving' ? 'animate-robot-move' : ''}`} />
                  </div>
                  <div>
                    <p className="font-display font-bold text-[hsl(var(--fg))]">{robot.name}</p>
                    <div className="flex items-center gap-1.5 mt-0.5">
                      <span className={`w-2 h-2 rounded-full ${s.dot}`} />
                      <span className={`text-xs font-medium ${s.color}`}>{s.label}</span>
                    </div>
                  </div>
                </div>
                {eStop && (
                  <span className="text-[10px] font-bold text-[hsl(var(--danger))] bg-[hsl(var(--danger-soft))] px-2 py-0.5 rounded-full">
                    ESTOP
                  </span>
                )}
              </div>

              <div className="space-y-3 mb-4">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2 text-xs text-[hsl(var(--fg-muted))]">
                    <Battery className="w-3.5 h-3.5" /> Battery
                  </div>
                  <div className="flex items-center gap-2">
                    <div className="w-24 h-1.5 rounded-full bg-[hsl(var(--surface))] overflow-hidden">
                      <div className={`h-full rounded-full ${batteryColor}`} style={{ width: `${robot.battery}%` }} />
                    </div>
                    <span className="text-xs font-mono text-[hsl(var(--fg))] tabular-nums">{robot.battery}%</span>
                  </div>
                </div>
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2 text-xs text-[hsl(var(--fg-muted))]">
                    <MapPin className="w-3.5 h-3.5" /> Position
                  </div>
                  <span className="text-xs font-mono text-[hsl(var(--fg))]">{robot.position.rack} · {robot.position.slot}</span>
                </div>
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2 text-xs text-[hsl(var(--fg-muted))]">
                    <Wifi className="w-3.5 h-3.5" /> Signal
                  </div>
                  <span className="text-xs font-mono text-[hsl(var(--fg))]">-42 dBm</span>
                </div>
                {robot.task && (
                  <div className="text-xs text-[hsl(var(--brand))] bg-[hsl(var(--brand-soft))] rounded-md px-2 py-1.5 font-mono">{robot.task}</div>
                )}
              </div>

              <div className="flex gap-2 pt-2 border-t border-[hsl(var(--card-border))]">
                <Button size="sm" variant="secondary" className="flex-1 gap-1 text-xs h-8" disabled={eStop}>
                  <Play className="w-3 h-3" /> Start
                </Button>
                <Button size="sm" variant="ghost" className="flex-1 gap-1 text-xs h-8 text-[hsl(var(--danger))] hover:bg-[hsl(var(--danger-soft))]" disabled={eStop}>
                  <Square className="w-3 h-3" /> Stop
                </Button>
                <Button size="sm" variant="ghost" className="flex-1 gap-1 text-xs h-8" disabled={eStop}>
                  <Navigation className="w-3 h-3" /> Send
                </Button>
              </div>
            </motion.div>
          );
        })}
      </div>
    </div>
  );
}
