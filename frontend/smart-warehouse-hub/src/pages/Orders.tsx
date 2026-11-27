import React, { useState } from 'react';
import { motion } from 'framer-motion';
import { Bot, Clock, CheckCircle2, Loader2, Plus, Play, X, AlertTriangle, Package, Trash2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { useOrders, useCreateOrder, useUpdateOrder, useUpdateOrderStatus, useDeleteOrder } from '@/hooks/use-orders';
import { useInventorySkus } from '@/hooks/use-inventory';
import { FormDialog } from '@/components/common/FormDialog';
import { StatusBadge } from '@/components/common/StatusBadge';
import { ErrorState } from '@/components/common/ErrorState';
import { LoadingState } from '@/components/common/LoadingState';

const statusConfig: Record<string, { icon: any; color: string; bg: string }> = {
  pending: { icon: Clock, color: 'text-[hsl(var(--info))]', bg: 'bg-[hsl(var(--info-soft))] border-[hsl(var(--info))/0.3]' },
  picking: { icon: Loader2, color: 'text-[hsl(var(--brand))]', bg: 'bg-[hsl(var(--brand-soft))] border-[hsl(var(--brand))/0.3]' },
  completed: { icon: CheckCircle2, color: 'text-[hsl(var(--success))]', bg: 'bg-[hsl(var(--success-soft))] border-[hsl(var(--success))/0.3]' },
  cancelled: { icon: X, color: 'text-[hsl(var(--danger))]', bg: 'bg-[hsl(var(--danger-soft))] border-[hsl(var(--danger))/0.3]' },
};

// Seed robot options matching mockup list
const ROBOT_OPTIONS = ['AGV-01', 'AGV-02', 'AGV-03', 'AMR-01', 'AMR-02'];

export default function Orders() {
  const { data: orders = [], isLoading, isError, error, refetch } = useOrders();
  const { data: inventorySkus = [] } = useInventorySkus();

  // Mutations
  const createMutation = useCreateOrder();
  const updateMutation = useUpdateOrder();
  const statusMutation = useUpdateOrderStatus();
  const deleteMutation = useDeleteOrder();

  // Dialog states
  const [createDialogOpen, setCreateDialogOpen] = useState(false);
  const [robotDialogOpen, setRobotDialogOpen] = useState(false);
  const [selectedOrder, setSelectedOrder] = useState<any>(null);

  // Form states - Create Order
  const [formOrderId, setFormOrderId] = useState('');
  const [formNotes, setFormNotes] = useState('');
  const [selectedSku, setSelectedSku] = useState('');
  const [selectedQty, setSelectedQty] = useState(1);
  const [orderItems, setOrderItems] = useState<{ sku: string; name: string; quantity: number }[]>([]);

  // Form states - Assign Robot
  const [selectedRobot, setSelectedRobot] = useState('');

  const resetCreateForm = () => {
    setFormOrderId(`ORD-${Math.floor(1000 + Math.random() * 9000)}`);
    setFormNotes('');
    setSelectedSku('');
    setSelectedQty(1);
    setOrderItems([]);
  };

  const handleOpenCreate = () => {
    resetCreateForm();
    setCreateDialogOpen(true);
  };

  const handleAddItemToOrder = () => {
    if (!selectedSku) return;
    const invItem = inventorySkus.find((i) => i.sku === selectedSku);
    if (!invItem) return;

    // Check if item is already added
    const existingIndex = orderItems.findIndex((item) => item.sku === selectedSku);
    if (existingIndex > -1) {
      const updated = [...orderItems];
      updated[existingIndex].quantity += Number(selectedQty);
      setOrderItems(updated);
    } else {
      setOrderItems([...orderItems, { sku: selectedSku, name: invItem.name, quantity: Number(selectedQty) }]);
    }

    setSelectedSku('');
    setSelectedQty(1);
  };

  const handleRemoveItemFromOrder = (index: number) => {
    setOrderItems(orderItems.filter((_, i) => i !== index));
  };

  const handleCreateSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!formOrderId || orderItems.length === 0) return;

    try {
      await createMutation.mutateAsync({
        orderId: formOrderId,
        notes: formNotes || undefined,
        items: orderItems.map((item) => ({
          sku: item.sku,
          name: item.name,
          quantity: item.quantity,
        })),
      });
      setCreateDialogOpen(false);
      resetCreateForm();
    } catch (err) {
      // error is handled inside hook
    }
  };

  const handleOpenAssignRobot = (order: any) => {
    setSelectedOrder(order);
    setSelectedRobot(order.assignedRobot || ROBOT_OPTIONS[0]);
    setRobotDialogOpen(true);
  };

  const handleAssignRobotSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedOrder || !selectedRobot) return;

    try {
      // 1. Assign robot and advance status to 'picking'
      await updateMutation.mutateAsync({
        id: selectedOrder.id,
        data: {
          assignedRobot: selectedRobot,
          progress: 10, // Start picking at 10%
        },
      });

      await statusMutation.mutateAsync({
        id: selectedOrder.id,
        status: 'picking',
      });

      setRobotDialogOpen(false);
      setSelectedOrder(null);
    } catch (err) {
      // error is handled inside hook
    }
  };

  const handleAdvanceProgress = async (order: any) => {
    const nextProgress = Math.min((order.progress || 0) + 25, 100);
    try {
      await updateMutation.mutateAsync({
        id: order.id,
        data: {
          progress: nextProgress,
        },
      });

      if (nextProgress === 100) {
        await statusMutation.mutateAsync({
          id: order.id,
          status: 'completed',
        });
      }
    } catch (err) {
      // error is handled inside hook
    }
  };

  const handleCancelOrder = async (id: number) => {
    if (window.confirm('Are you sure you want to cancel and delete this order?')) {
      try {
        await deleteMutation.mutateAsync(id);
      } catch (err) {
        // error is handled inside hook
      }
    }
  };

  if (isLoading) {
    return (
      <div className="p-12">
        <LoadingState message="Connecting to orders register..." />
      </div>
    );
  }

  if (isError) {
    return (
      <div className="p-6">
        <ErrorState
          title="Orders Offline"
          message={error?.message || 'Failed to fetch active orders from PostgreSQL'}
          onRetry={refetch}
        />
      </div>
    );
  }

  return (
    <div className="space-y-6 container-page max-w-5xl">
      <div className="section-header">
        <div>
          <h1 className="page-title">Warehouse Orders</h1>
          <p className="page-subtitle">{orders.length} registered orders active today</p>
        </div>
        <Button
          onClick={handleOpenCreate}
          size="sm"
          className="gap-2 btn-primary"
        >
          <Plus className="w-4 h-4" /> Create Order
        </Button>
      </div>

      <div className="space-y-4">
        {orders.length > 0 ? (
          orders.map((order, i) => {
            const cfg = statusConfig[order.status] || statusConfig.pending;
            const Icon = cfg.icon;

            return (
              <motion.div
                key={order.id}
                initial={{ opacity: 0, y: 12 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.3, delay: i * 0.05 }}
                className="surface p-5 rounded-xl transition-all duration-300 hover:shadow-lg"
              >
                {/* Header Info */}
                <div className="flex items-center justify-between mb-4">
                  <div className="flex items-center gap-3">
                    <div className={`w-9 h-9 rounded-xl flex items-center justify-center border ${cfg.bg}`}>
                      <Icon className={`w-4 h-4 ${cfg.color} ${order.status === 'picking' ? 'animate-spin' : ''}`} />
                    </div>
                    <div>
                      <p className="font-display font-bold text-[hsl(var(--fg))] text-sm tracking-wide">{order.orderId}</p>
                      <p className="text-[10px] text-[hsl(var(--fg-muted))]">
                        {order.createdAt ? new Date(order.createdAt).toLocaleString() : 'Just now'}
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <StatusBadge status={order.status} type="order" />
                    {order.status !== 'completed' && order.status !== 'cancelled' && (
                      <Button
                        onClick={() => handleCancelOrder(order.id)}
                        variant="ghost"
                        size="sm"
                        className="h-7 px-2 text-[hsl(var(--danger))] hover:bg-[hsl(var(--danger-soft))] text-xs"
                      >
                        <Trash2 className="w-3.5 h-3.5 mr-1" /> Cancel
                      </Button>
                    )}
                  </div>
                </div>

                {/* Items in Order */}
                <div className="text-xs text-[hsl(var(--fg-muted))] mb-4 bg-[hsl(var(--surface))] border border-[hsl(var(--card-border))] rounded-xl p-3">
                  <span className="text-[hsl(var(--fg-muted))] font-semibold uppercase tracking-wider block mb-1">Products</span>
                  <div className="space-y-1">
                    {order.items?.map((item: any, idx: number) => (
                      <div key={idx} className="flex justify-between font-mono">
                        <span>{item.name} <span className="text-[hsl(var(--fg-muted))]">(SKU: {item.sku})</span></span>
                        <span className="font-bold text-[hsl(var(--brand))] tabular-nums">x{item.quantity}</span>
                      </div>
                    ))}
                  </div>
                  {order.notes && (
                    <div className="mt-2 pt-2 border-t border-[hsl(var(--card-border))] text-[hsl(var(--fg-muted))] italic">
                      Notes: {order.notes}
                    </div>
                  )}
                </div>

                {/* Operations & Progress */}
                {order.status !== 'completed' && order.status !== 'cancelled' && (
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pt-2">
                    {/* Progress slider bar */}
                    <div className="flex-1">
                      <div className="flex justify-between text-[10px] text-[hsl(var(--fg-muted))] mb-1 font-mono">
                        <span>Picking Progress</span>
                        <span>{order.progress}%</span>
                      </div>
                      <div className="w-full h-2 rounded-full bg-[hsl(var(--surface))] overflow-hidden">
                        <div
                          className="h-full rounded-full bg-gradient-to-r from-[hsl(var(--brand))] to-[hsl(var(--brand-strong))] transition-all duration-500"
                          style={{ width: `${order.progress}%` }}
                        />
                      </div>
                    </div>

                    {/* Robot assignments */}
                    <div className="flex items-center gap-2 self-end sm:self-center">
                      {order.assignedRobot ? (
                        <div className="flex items-center gap-2">
                          <span className="text-xs font-mono bg-[hsl(var(--brand-soft))] border border-[hsl(var(--brand))/0.3] text-[hsl(var(--brand))] px-3 py-1 rounded-xl flex items-center gap-1.5">
                            <Bot className="w-3.5 h-3.5 text-[hsl(var(--brand))]" /> {order.assignedRobot}
                          </span>

                          {/* Progress simulation button */}
                          <Button
                            onClick={() => handleAdvanceProgress(order)}
                            size="sm"
                            className="h-8 gap-1.5 btn-primary text-xs"
                          >
                            <Play className="w-3 h-3" /> Advance Progress
                          </Button>
                        </div>
                      ) : (
                        <Button
                          onClick={() => handleOpenAssignRobot(order)}
                          size="sm"
                          variant="secondary"
                          className="h-8 gap-1.5 text-xs"
                        >
                          <Bot className="w-3.5 h-3.5" /> Assign AGV/AMR
                        </Button>
                      )}
                    </div>
                  </div>
                )}
              </motion.div>
            );
          })
        ) : (
          <div className="text-center p-12 surface rounded-2xl text-[hsl(var(--fg-muted))]">
            <Package className="w-12 h-12 text-[hsl(var(--fg-subtle))] mx-auto mb-3 opacity-50" />
            <p className="font-medium text-[hsl(var(--fg))]">No active orders</p>
            <p className="text-sm mt-1">Create an order to trigger robot fleets.</p>
          </div>
        )}
      </div>

      {/* CREATE ORDER DIALOG */}
      <FormDialog
        open={createDialogOpen}
        onOpenChange={setCreateDialogOpen}
        title="Create New Dispatch Order"
        description="Select items from inventory to compile a picking dispatch payload."
      >
        <form onSubmit={handleCreateSubmit} className="space-y-4">
          <div className="space-y-1">
            <Label className="text-xs font-semibold uppercase tracking-wider text-[hsl(var(--fg-muted))]">Order ID</Label>
            <Input
              value={formOrderId}
              onChange={(e) => setFormOrderId(e.target.value.toUpperCase())}
              placeholder="ORD-1000"
              required
              className="input-base font-mono font-bold"
            />
          </div>

          {/* Selector to add items */}
          <div className="p-3 border border-[hsl(var(--card-border))] bg-[hsl(var(--surface))] rounded-xl space-y-3">
            <span className="text-xs font-semibold uppercase tracking-wider text-[hsl(var(--fg-muted))] block">Add Product Line</span>

            <div className="grid grid-cols-3 gap-2">
              <div className="col-span-2">
                <Select value={selectedSku} onValueChange={setSelectedSku}>
                  <SelectTrigger className="input-base text-xs">
                    <SelectValue placeholder="Choose inventory item..." />
                  </SelectTrigger>
                  <SelectContent className="bg-[hsl(var(--bg-elevated))] border-[hsl(var(--card-border))] text-[hsl(var(--fg))] max-h-[200px]">
                    {inventorySkus.map((item) => (
                      <SelectItem key={item.sku} value={item.sku} className="text-xs">
                        {item.name} ({item.sku}) — Stock: {item.quantity}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <div>
                <Input
                  type="number"
                  value={selectedQty}
                  onChange={(e) => setSelectedQty(Number(e.target.value))}
                  min={1}
                  placeholder="Qty"
                  className="input-base font-mono text-xs tabular-nums"
                />
              </div>
            </div>

            <Button
              type="button"
              onClick={handleAddItemToOrder}
              disabled={!selectedSku}
              variant="secondary"
              className="w-full h-8 text-xs"
            >
              Add Line Item
            </Button>
          </div>

          {/* Current added items list */}
          {orderItems.length > 0 && (
            <div className="space-y-1.5">
              <Label className="text-xs font-semibold uppercase tracking-wider text-[hsl(var(--fg-muted))] block">Lines to Dispatch</Label>
              <div className="border border-[hsl(var(--card-border))] rounded-xl p-2.5 max-h-[140px] overflow-y-auto space-y-1.5 bg-[hsl(var(--surface))]">
                {orderItems.map((item, idx) => (
                  <div key={idx} className="flex justify-between items-center bg-[hsl(var(--bg-elevated))] rounded-lg px-2.5 py-1.5 text-xs">
                    <span className="text-[hsl(var(--fg))] font-mono font-medium">
                      {item.name} <span className="text-[hsl(var(--fg-muted))]">x{item.quantity}</span>
                    </span>
                    <button
                      type="button"
                      onClick={() => handleRemoveItemFromOrder(idx)}
                      className="text-[hsl(var(--danger))] hover:bg-[hsl(var(--danger-soft))] p-1 rounded transition-colors"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}

          <div className="space-y-1">
            <Label className="text-xs font-semibold uppercase tracking-wider text-[hsl(var(--fg-muted))]">Order Notes / Instructions</Label>
            <Input
              value={formNotes}
              onChange={(e) => setFormNotes(e.target.value)}
              placeholder="e.g. Express loading dock dispatch"
              className="input-base"
            />
          </div>

          <Button
            type="submit"
            disabled={orderItems.length === 0 || createMutation.isPending}
            className="w-full btn-primary mt-2 py-2.5"
          >
            {createMutation.isPending ? 'Submitting Dispatch...' : 'Dispatch Order'}
          </Button>
        </form>
      </FormDialog>

      {/* ASSIGN ROBOT DIALOG */}
      <FormDialog
        open={robotDialogOpen}
        onOpenChange={setRobotDialogOpen}
        title="Assign AGV/AMR Fleet Robot"
        description="Select an active autonomous mobile robot to dispatch for picking."
      >
        <form onSubmit={handleAssignRobotSubmit} className="space-y-4">
          <div className="space-y-2">
            <Label className="text-xs font-semibold uppercase tracking-wider text-[hsl(var(--fg-muted))]">Select AGV/AMR Robot</Label>
            <Select value={selectedRobot} onValueChange={setSelectedRobot}>
              <SelectTrigger className="input-base">
                <SelectValue placeholder="Choose AGV..." />
              </SelectTrigger>
              <SelectContent className="bg-[hsl(var(--bg-elevated))] border-[hsl(var(--card-border))] text-[hsl(var(--fg))]">
                {ROBOT_OPTIONS.map((bot) => (
                  <SelectItem key={bot} value={bot}>
                    {bot} (Operational — Battery OK)
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div className="p-3 bg-[hsl(var(--warning-soft))] border border-[hsl(var(--warning))/0.3] text-[hsl(var(--warning))] rounded-xl flex gap-2.5 text-xs">
            <AlertTriangle className="w-5 h-5 shrink-0" />
            <p>
              Dispatching AGV starts the autonomous picking sequence. Status updates will be sent in real-time.
            </p>
          </div>

          <Button
            type="submit"
            disabled={updateMutation.isPending}
            className="w-full btn-primary mt-2 py-2.5"
          >
            {updateMutation.isPending ? 'Allocating Fleet...' : 'Dispatch AGV'}
          </Button>
        </form>
      </FormDialog>
    </div>
  );
}
