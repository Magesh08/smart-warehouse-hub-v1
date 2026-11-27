import { useState, useMemo } from "react";
import { motion } from "framer-motion";
import { Bot, RefreshCw, Package, AlertTriangle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useInventoryItems } from "@/hooks/use-inventory";
import type { InventoryItem } from "@/api/types";

// ── Types matching SlotPanel expectations ────────────────────────────────────
type SlotStatus = 'empty' | 'occupied' | 'reserved' | 'inprogress';

interface Slot {
  id: string;
  rackId: string;
  label: string;
  status: SlotStatus;
  item?: {
    name: string;
    sku: string;
    quantity: number;
    lastUpdated: string;
  };
}

interface RackGroup {
  id: string;
  label: string;
  slots: Slot[];
}

// Map inventory status → slot status color
function itemToSlotStatus(item: InventoryItem): SlotStatus {
  if (item.status === 'out-of-stock') return 'empty';
  if (item.status === 'low-stock') return 'reserved';
  return 'occupied';
}

// Build rack groups from live inventory items
function buildRacksFromInventory(items: InventoryItem[]): RackGroup[] {
  const rackMap = new Map<string, Map<string, Slot>>();

  items.forEach(item => {
    const rackKey = item.rack;
    if (!rackMap.has(rackKey)) rackMap.set(rackKey, new Map());
    const slots = rackMap.get(rackKey)!;
    const slotId = `${rackKey}-${item.slot}`;
    slots.set(item.slot, {
      id: slotId,
      rackId: rackKey,
      label: item.slot,
      status: itemToSlotStatus(item),
      item: {
        name: item.name,
        sku: item.sku,
        quantity: item.quantity,
        lastUpdated: item.updated_at ?? item.created_at ?? new Date().toISOString(),
      },
    });
  });

  return Array.from(rackMap.entries())
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([rackLabel, slotsMap]) => ({
      id: `rack-${rackLabel}`,
      label: rackLabel,
      slots: Array.from(slotsMap.values()).sort((a, b) => a.label.localeCompare(b.label)),
    }));
}

// Inline slot detail panel
function SlotDetailPanel({ slot, onClose }: { slot: Slot; onClose: () => void }) {
  if (!slot) return null;
  const statusLabel = slot.status.charAt(0).toUpperCase() + slot.status.slice(1);

  return (
    <motion.div
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, y: 10 }}
      className="surface p-5 rounded-xl border border-[hsl(var(--brand))/0.2]"
    >
      <div className="flex items-center justify-between mb-3">
        <h3 className="text-sm font-bold text-[hsl(var(--fg))]">
          Slot {slot.label} · Rack {slot.rackId}
        </h3>
        <button
          onClick={onClose}
          className="text-xs text-[hsl(var(--fg-muted))] hover:text-[hsl(var(--fg))] px-2 py-1 rounded hover:bg-[hsl(var(--surface-hover))] transition-colors"
        >
          Close ✕
        </button>
      </div>

      <div className="flex items-center gap-2 mb-4">
        <span className={`w-3 h-3 rounded-sm slot-${slot.status}`} />
        <span className="text-xs font-semibold capitalize text-[hsl(var(--fg))]">{statusLabel}</span>
      </div>

      {slot.item ? (
        <div className="space-y-2.5">
          <div className="flex items-start gap-3 p-3 rounded-lg bg-[hsl(var(--surface))]">
            <Package className="w-4 h-4 text-[hsl(var(--brand))] mt-0.5 flex-shrink-0" />
            <div>
              <p className="text-sm font-bold text-[hsl(var(--fg))]">{slot.item.name}</p>
              <p className="text-xs font-mono text-[hsl(var(--fg-muted))]">{slot.item.sku}</p>
            </div>
          </div>
          <div className="grid grid-cols-2 gap-2 text-xs">
            <div className="bg-[hsl(var(--surface))] rounded-lg p-2.5">
              <p className="text-[hsl(var(--fg-muted))]">Quantity</p>
              <p className="font-bold text-[hsl(var(--fg))] text-base">{slot.item.quantity}</p>
            </div>
            <div className="bg-[hsl(var(--surface))] rounded-lg p-2.5">
              <p className="text-[hsl(var(--fg-muted))]">Last Updated</p>
              <p className="font-semibold text-[hsl(var(--fg))]">
                {new Date(slot.item.lastUpdated).toLocaleDateString()}
              </p>
            </div>
          </div>
        </div>
      ) : (
        <p className="text-xs text-[hsl(var(--fg-muted))]">This slot is empty.</p>
      )}
    </motion.div>
  );
}

// Placeholder robots (would come from a robots API in a full implementation)
const mockActiveRobots = [
  { id: 'agv-01', name: 'AGV-01', position: { rack: 'A', slot: 'A3' } },
  { id: 'amr-02', name: 'AMR-02', position: { rack: 'C', slot: 'C7' } },
];

export default function WarehouseMap() {
  const [selectedSlot, setSelectedSlot] = useState<Slot | null>(null);
  const { data: inventoryItems = [], isLoading, refetch, isFetching } = useInventoryItems();

  const racks = useMemo(() => buildRacksFromInventory(inventoryItems), [inventoryItems]);

  const totalSlots = racks.reduce((s, r) => s + r.slots.length, 0);
  const emptySlots = racks.reduce((s, r) => s + r.slots.filter(sl => sl.status === 'empty').length, 0);
  const lowStockSlots = racks.reduce((s, r) => s + r.slots.filter(sl => sl.status === 'reserved').length, 0);

  return (
    <div className="space-y-6 container-page">
      {/* Header */}
      <div className="section-header flex-wrap">
        <div>
          <h1 className="page-title">Warehouse Map</h1>
          <p className="page-subtitle">Interactive digital twin · Real-time view from live inventory</p>
        </div>

        <div className="flex items-center gap-4 flex-wrap">
          {/* Legend */}
          {([
            { label: 'In Stock', status: 'slot-occupied' },
            { label: 'Low Stock', status: 'slot-reserved' },
            { label: 'Empty', status: 'slot-empty' },
          ] as const).map(l => (
            <div key={l.label} className="flex items-center gap-1.5">
              <span className={`w-3 h-3 rounded-sm ${l.status}`} />
              <span className="text-xs text-[hsl(var(--fg-muted))]">{l.label}</span>
            </div>
          ))}

          <Button size="sm" variant="secondary" onClick={() => refetch()} disabled={isFetching} className="gap-1.5 text-xs h-8">
            <RefreshCw className={`w-3 h-3 ${isFetching ? 'animate-spin' : ''}`} />
            Refresh
          </Button>
        </div>
      </div>

      {/* Summary Stats */}
      <div className="grid grid-cols-3 gap-3">
        {[
          { label: 'Total Locations', value: totalSlots },
          { label: 'Empty Slots', value: emptySlots, color: 'text-[hsl(var(--slot-empty))]' },
          { label: 'Low Stock', value: lowStockSlots, color: 'text-[hsl(var(--slot-reserved))]' },
        ].map(stat => (
          <div key={stat.label} className="surface p-3 text-center rounded-xl">
            <p className={`text-2xl font-display font-bold ${stat.color || 'text-[hsl(var(--fg))]'}`}>{stat.value}</p>
            <p className="text-xs text-[hsl(var(--fg-muted))] mt-0.5">{stat.label}</p>
          </div>
        ))}
      </div>

      {/* Rack Grid */}
      <div className="surface relative overflow-hidden rounded-xl">
        <div className="absolute inset-0 opacity-5" style={{ backgroundImage: 'radial-gradient(circle at 1px 1px, currentColor 1px, transparent 0)', backgroundSize: '24px 24px' }} />

        {isLoading ? (
          <div className="flex items-center justify-center py-20">
            <div className="flex flex-col items-center gap-3">
              <div className="w-8 h-8 rounded-full border-2 border-[hsl(var(--brand))] border-t-transparent animate-spin" />
              <p className="text-sm text-[hsl(var(--fg-muted))]">Loading warehouse map…</p>
            </div>
          </div>
        ) : racks.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-16 text-center">
            <AlertTriangle className="w-8 h-8 text-[hsl(var(--fg-muted))] mb-3" />
            <p className="text-sm font-medium text-[hsl(var(--fg))]">No inventory data</p>
            <p className="text-xs text-[hsl(var(--fg-muted))] mt-1">Add inventory items to see the warehouse map populate.</p>
          </div>
        ) : (
          <div className="relative rack-grid p-6">
            {racks.map((rack, rackIdx) => (
              <motion.div
                key={rack.id}
                initial={{ opacity: 0, scale: 0.95 }}
                animate={{ opacity: 1, scale: 1 }}
                transition={{ delay: rackIdx * 0.05 }}
                className="surface-elevated p-4 rounded-lg"
              >
                {/* Industrial Rack Header */}
                <div className="flex items-center justify-between mb-4 pb-2 border-b-2 border-[hsl(var(--card-border))]">
                  <h3 className="text-sm font-display font-bold text-[hsl(var(--fg-muted))] tracking-wider font-mono">
                    RACK {rack.label}
                  </h3>
                  <span className="text-[10px] font-bold text-[hsl(var(--fg-muted))] bg-[hsl(var(--surface))] px-2 py-0.5 rounded-sm">
                    {rack.slots.filter(s => s.status === 'empty').length}/{rack.slots.length} free
                  </span>
                </div>

                <div className="grid grid-cols-4 gap-2 relative z-10">
                  {rack.slots.map(slot => (
                    <button
                      key={slot.id}
                      onClick={() => setSelectedSlot(selectedSlot?.id === slot.id ? null : slot)}
                      className={`relative flex items-center justify-center h-12 rounded-sm text-[10px] font-bold text-white transition-all duration-300 cursor-pointer
                      bg-gradient-to-b from-white/40 to-black/10 dark:from-white/20 dark:to-black/40
                      shadow-[inset_0_1px_1px_rgba(255,255,255,0.7),inset_0_-4px_8px_rgba(0,0,0,0.2),0_4px_6px_rgba(0,0,0,0.2)] dark:shadow-[inset_0_1px_1px_rgba(255,255,255,0.4),inset_0_-4px_8px_rgba(0,0,0,0.6),0_4px_6px_rgba(0,0,0,0.5)]
                      border border-black/20 dark:border-black/50 slot-${slot.status} ${
                        selectedSlot?.id === slot.id
                          ? 'ring-2 ring-[hsl(var(--brand))] scale-110 z-20 brightness-110 dark:brightness-125'
                          : 'hover:brightness-110 dark:hover:brightness-125 hover:-translate-y-0.5'
                      }`}
                      title={slot.item ? `${slot.item.name} (${slot.item.sku}) — Qty: ${slot.item.quantity}` : 'Empty slot'}
                    >
                      <span className="drop-shadow-md">{slot.label}</span>
                    </button>
                  ))}
                </div>
              </motion.div>
            ))}
          </div>
        )}

        {/* Active Robots Section */}
        <div className="p-6 pt-0 border-t border-[hsl(var(--card-border))]">
          <h4 className="text-xs font-semibold text-[hsl(var(--fg-muted))] uppercase tracking-widest mb-3">Active Robots</h4>
          <div className="flex flex-wrap gap-3">
            {mockActiveRobots.map(robot => (
              <div key={robot.id} className="flex items-center gap-2 px-3 py-1.5 rounded-full bg-[hsl(var(--slot-inprogress))/0.1] border border-[hsl(var(--slot-inprogress))/0.3]">
                <Bot className="w-3.5 h-3.5 text-[hsl(var(--slot-inprogress))] animate-pulse" />
                <span className="text-xs font-mono font-medium text-[hsl(var(--fg))]">{robot.name}</span>
                <span className="text-[10px] text-[hsl(var(--fg-muted))]">→ {robot.position.slot}</span>
              </div>
            ))}
            {mockActiveRobots.length === 0 && (
              <p className="text-xs text-[hsl(var(--fg-muted))]">No robots currently active.</p>
            )}
          </div>
        </div>
      </div>

      {/* Slot Detail Panel */}
      {selectedSlot && (
        <SlotDetailPanel slot={selectedSlot} onClose={() => setSelectedSlot(null)} />
      )}
    </div>
  );
}
