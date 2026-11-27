import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { ordersApi } from '../api/orders.api';
import { OrderCreate, OrderUpdate, Order } from '../api/types';
import { useToast } from './use-toast';
import { useConnectionMonitor } from './use-db-health';

export function useOrders(params?: { status?: string }) {
  const { database } = useConnectionMonitor();

  return useQuery({
    queryKey: ['orders', params],
    queryFn: () => ordersApi.getAll(params),
    staleTime: 10000,
    enabled: database.connected,
    retry: (failureCount, error) => {
      if (!database.connected) return false;
      return failureCount < 2;
    },
  });
}

export function useOrder(id: string | number) {
  const { database } = useConnectionMonitor();

  return useQuery({
    queryKey: ['order', id],
    queryFn: () => ordersApi.getById(id),
    enabled: !!id && database.connected,
    staleTime: 10000,
  });
}

export function useOrdersStats() {
  const { database } = useConnectionMonitor();

  return useQuery({
    queryKey: ['ordersStats'],
    queryFn: () => ordersApi.getStats(),
    staleTime: 30000,
    enabled: database.connected,
  });
}

export function useCreateOrder() {
  const queryClient = useQueryClient();
  const { toast } = useToast();
  const { database } = useConnectionMonitor();

  return useMutation({
    mutationFn: async (data: OrderCreate) => {
      if (!database.connected) {
        throw new Error('Database offline - cannot create order');
      }
      return ordersApi.create(data);
    },
    onMutate: async (newOrder) => {
      await queryClient.cancelQueries({ queryKey: ['orders'] });

      const previousOrders = queryClient.getQueryData<Order[]>(['orders']);

      const tempId = Date.now();
      const optimisticOrder: Order = {
        id: tempId,
        orderId: newOrder.orderId,
        status: 'pending',
        progress: 0,
        notes: newOrder.notes,
        items: newOrder.items.map((item, idx) => ({
          id: tempId + idx,
          sku: item.sku,
          name: item.name,
          quantity: item.quantity,
        })),
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      };

      queryClient.setQueryData(['orders'], (old: Order[] | undefined) =>
        old ? [optimisticOrder, ...old] : [optimisticOrder]
      );

      return { previousOrders, tempId };
    },
    onError: (err, newOrder, context) => {
      if (context?.previousOrders) {
        queryClient.setQueryData(['orders'], context.previousOrders);
      }
      toast({
        title: 'Error',
        description: err.message || 'Failed to create order.',
        variant: 'destructive',
      });
    },
    onSuccess: (data) => {
      queryClient.invalidateQueries({ queryKey: ['orders'] });
      queryClient.invalidateQueries({ queryKey: ['ordersStats'] });
      queryClient.invalidateQueries({ queryKey: ['dashboard'] });
      toast({
        title: 'Order Created',
        description: `Order ${data.orderId} created successfully.`,
      });
    },
    onSettled: () => {
      queryClient.invalidateQueries({ queryKey: ['orders'] });
    },
  });
}

export function useUpdateOrder() {
  const queryClient = useQueryClient();
  const { toast } = useToast();
  const { database } = useConnectionMonitor();

  return useMutation({
    mutationFn: async ({ id, data }: { id: number; data: OrderUpdate }) => {
      if (!database.connected) {
        throw new Error('Database offline - cannot update order');
      }
      return ordersApi.update(id, data);
    },
    onMutate: async ({ id, data }) => {
      await queryClient.cancelQueries({ queryKey: ['orders'] });
      await queryClient.cancelQueries({ queryKey: ['order', id] });

      const previousOrders = queryClient.getQueryData<Order[]>(['orders']);
      const previousOrder = queryClient.getQueryData<Order>(['order', id]);

      queryClient.setQueryData(['orders'], (old: Order[] | undefined) =>
        old?.map(order => order.id === id ? { ...order, ...data } : order) || []
      );

      queryClient.setQueryData(['order', id], (old: Order | undefined) =>
        old ? { ...old, ...data } : undefined
      );

      return { previousOrders, previousOrder };
    },
    onError: (err, variables, context) => {
      if (context?.previousOrders) {
        queryClient.setQueryData(['orders'], context.previousOrders);
      }
      if (context?.previousOrder) {
        queryClient.setQueryData(['order', variables.id], context.previousOrder);
      }
      toast({
        title: 'Error',
        description: err.message || 'Failed to update order details.',
        variant: 'destructive',
      });
    },
    onSuccess: (data) => {
      queryClient.invalidateQueries({ queryKey: ['orders'] });
      queryClient.invalidateQueries({ queryKey: ['order', data.id] });
      queryClient.invalidateQueries({ queryKey: ['ordersStats'] });
      queryClient.invalidateQueries({ queryKey: ['dashboard'] });
      toast({
        title: 'Order Updated',
        description: `Order ${data.orderId} details updated.`,
      });
    },
  });
}

export function useUpdateOrderStatus() {
  const queryClient = useQueryClient();
  const { toast } = useToast();
  const { database } = useConnectionMonitor();

  return useMutation({
    mutationFn: async ({ id, status }: { id: number; status: string }) => {
      if (!database.connected) {
        throw new Error('Database offline - cannot update order status');
      }
      return ordersApi.updateStatus(id, status);
    },
    onMutate: async ({ id, status }) => {
      await queryClient.cancelQueries({ queryKey: ['orders'] });
      await queryClient.cancelQueries({ queryKey: ['order', id] });

      const previousOrders = queryClient.getQueryData<Order[]>(['orders']);
      const previousOrder = queryClient.getQueryData<Order>(['order', id]);

      const progress = status === 'completed' ? 100 : undefined;

      queryClient.setQueryData(['orders'], (old: Order[] | undefined) =>
        old?.map(order => order.id === id ? { ...order, status, ...(progress !== undefined ? { progress } : {}) } : order) || []
      );

      queryClient.setQueryData(['order', id], (old: Order | undefined) =>
        old ? { ...old, status, ...(progress !== undefined ? { progress } : {}) } : undefined
      );

      return { previousOrders, previousOrder };
    },
    onError: (err, variables, context) => {
      if (context?.previousOrders) {
        queryClient.setQueryData(['orders'], context.previousOrders);
      }
      if (context?.previousOrder) {
        queryClient.setQueryData(['order', variables.id], context.previousOrder);
      }
      toast({
        title: 'Error',
        description: err.message || 'Failed to change order status.',
        variant: 'destructive',
      });
    },
    onSuccess: (data) => {
      queryClient.invalidateQueries({ queryKey: ['orders'] });
      queryClient.invalidateQueries({ queryKey: ['order', data.id] });
      queryClient.invalidateQueries({ queryKey: ['ordersStats'] });
      queryClient.invalidateQueries({ queryKey: ['dashboard'] });
      toast({
        title: 'Status Updated',
        description: `Order ${data.orderId} status changed to ${data.status}.`,
      });
    },
  });
}

export function useDeleteOrder() {
  const queryClient = useQueryClient();
  const { toast } = useToast();
  const { database } = useConnectionMonitor();

  return useMutation({
    mutationFn: async (id: number) => {
      if (!database.connected) {
        throw new Error('Database offline - cannot cancel order');
      }
      return ordersApi.delete(id);
    },
    onMutate: async (id) => {
      await queryClient.cancelQueries({ queryKey: ['orders'] });

      const previousOrders = queryClient.getQueryData<Order[]>(['orders']);

      queryClient.setQueryData(['orders'], (old: Order[] | undefined) =>
        old?.filter(order => order.id !== id) || []
      );

      return { previousOrders };
    },
    onError: (err, id, context) => {
      if (context?.previousOrders) {
        queryClient.setQueryData(['orders'], context.previousOrders);
      }
      toast({
        title: 'Error',
        description: err.message || 'Failed to cancel order.',
        variant: 'destructive',
      });
    },
    onSuccess: (data) => {
      queryClient.invalidateQueries({ queryKey: ['orders'] });
      queryClient.invalidateQueries({ queryKey: ['ordersStats'] });
      queryClient.invalidateQueries({ queryKey: ['dashboard'] });
      toast({
        title: 'Cancelled',
        description: 'Order cancelled/deleted successfully.',
      });
    },
  });
}
