import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { inventoryApi, InventorySku } from '../api/inventory.api';
import { InventoryItemCreate, InventoryItemUpdate, InventoryItem } from '../api/types';
import { useToast } from './use-toast';
import { useConnectionMonitor } from './use-db-health';

export function useInventoryItems(params?: { search?: string; category?: string; status?: string; limit?: number; offset?: number }) {
  const { database } = useConnectionMonitor();

  return useQuery({
    queryKey: ['inventory', params],
    queryFn: () => inventoryApi.getAll(params),
    staleTime: 10000,
    // Don't refetch if DB is offline - wait for reconnection
    enabled: database.connected,
    retry: (failureCount, error) => {
      if (!database.connected) return false;
      return failureCount < 2;
    },
  });
}

export function useInventoryItem(id: number) {
  const { database } = useConnectionMonitor();

  return useQuery({
    queryKey: ['inventoryItem', id],
    queryFn: () => inventoryApi.getById(id),
    enabled: !!id && database.connected,
    staleTime: 10000,
  });
}

export function useInventoryStats() {
  const { database } = useConnectionMonitor();

  return useQuery({
    queryKey: ['inventoryStats'],
    queryFn: () => inventoryApi.getStats(),
    staleTime: 30000,
    enabled: database.connected,
  });
}

// Lightweight SKU list for dropdowns
export function useInventorySkus() {
  const { database } = useConnectionMonitor();

  return useQuery({
    queryKey: ['inventorySkus'],
    queryFn: () => inventoryApi.getSkus(),
    staleTime: 30000,
    enabled: database.connected,
  });
}

export function useCreateInventoryItem() {
  const queryClient = useQueryClient();
  const { toast } = useToast();
  const { database } = useConnectionMonitor();

  return useMutation({
    mutationFn: async (data: InventoryItemCreate) => {
      if (!database.connected) {
        throw new Error('Database offline - cannot create item');
      }
      return inventoryApi.create(data);
    },
    onMutate: async (newItem) => {
      await queryClient.cancelQueries({ queryKey: ['inventory'] });

      const previousItems = queryClient.getQueryData<InventoryItem[]>(['inventory']);

      const tempId = Date.now();
      const optimisticItem: InventoryItem = {
        ...newItem,
        id: tempId,
        status: newItem.quantity === 0 ? 'out-of-stock' :
                newItem.quantity <= newItem.min_stock_level ? 'low-stock' : 'in-stock',
        tags: newItem.tags || [],
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      };

      queryClient.setQueryData(['inventory'], (old: InventoryItem[] | undefined) =>
        old ? [...old, optimisticItem] : [optimisticItem]
      );

      return { previousItems, tempId };
    },
    onError: (err, newItem, context) => {
      if (context?.previousItems) {
        queryClient.setQueryData(['inventory'], context.previousItems);
      }
      toast({
        title: 'Error',
        description: err.message || 'Failed to create inventory item.',
        variant: 'destructive',
      });
    },
    onSuccess: (data) => {
      queryClient.invalidateQueries({ queryKey: ['inventory'] });
      queryClient.invalidateQueries({ queryKey: ['inventoryStats'] });
      queryClient.invalidateQueries({ queryKey: ['dashboard'] });
      toast({
        title: 'Success',
        description: `Inventory item ${data.name} (SKU: ${data.sku}) created successfully.`,
      });
    },
    onSettled: () => {
      queryClient.invalidateQueries({ queryKey: ['inventory'] });
    },
  });
}

export function useUpdateInventoryItem() {
  const queryClient = useQueryClient();
  const { toast } = useToast();
  const { database } = useConnectionMonitor();

  return useMutation({
    mutationFn: async ({ id, data }: { id: number; data: InventoryItemUpdate }) => {
      if (!database.connected) {
        throw new Error('Database offline - cannot update item');
      }
      return inventoryApi.update(id, data);
    },
    onMutate: async ({ id, data }) => {
      await queryClient.cancelQueries({ queryKey: ['inventory'] });
      await queryClient.cancelQueries({ queryKey: ['inventoryItem', id] });

      const previousItems = queryClient.getQueryData<InventoryItem[]>(['inventory']);
      const previousItem = queryClient.getQueryData<InventoryItem>(['inventoryItem', id]);

      queryClient.setQueryData(['inventory'], (old: InventoryItem[] | undefined) =>
        old?.map(item => item.id === id ? { ...item, ...data } : item) || []
      );

      queryClient.setQueryData(['inventoryItem', id], (old: InventoryItem | undefined) =>
        old ? { ...old, ...data } : undefined
      );

      return { previousItems, previousItem };
    },
    onError: (err, variables, context) => {
      if (context?.previousItems) {
        queryClient.setQueryData(['inventory'], context.previousItems);
      }
      if (context?.previousItem) {
        queryClient.setQueryData(['inventoryItem', variables.id], context.previousItem);
      }
      toast({
        title: 'Error',
        description: err.message || 'Failed to update inventory item.',
        variant: 'destructive',
      });
    },
    onSuccess: (data) => {
      queryClient.invalidateQueries({ queryKey: ['inventory'] });
      queryClient.invalidateQueries({ queryKey: ['inventoryItem', data.id] });
      queryClient.invalidateQueries({ queryKey: ['inventoryStats'] });
      queryClient.invalidateQueries({ queryKey: ['dashboard'] });
      toast({
        title: 'Success',
        description: `Inventory item ${data.name} updated successfully.`,
      });
    },
  });
}

export function useDeleteInventoryItem() {
  const queryClient = useQueryClient();
  const { toast } = useToast();
  const { database } = useConnectionMonitor();

  return useMutation({
    mutationFn: async (id: number) => {
      if (!database.connected) {
        throw new Error('Database offline - cannot delete item');
      }
      return inventoryApi.delete(id);
    },
    onMutate: async (id) => {
      await queryClient.cancelQueries({ queryKey: ['inventory'] });

      const previousItems = queryClient.getQueryData<InventoryItem[]>(['inventory']);

      queryClient.setQueryData(['inventory'], (old: InventoryItem[] | undefined) =>
        old?.filter(item => item.id !== id) || []
      );

      return { previousItems };
    },
    onError: (err, id, context) => {
      if (context?.previousItems) {
        queryClient.setQueryData(['inventory'], context.previousItems);
      }
      toast({
        title: 'Error',
        description: err.message || 'Failed to delete inventory item.',
        variant: 'destructive',
      });
    },
    onSuccess: (data) => {
      queryClient.invalidateQueries({ queryKey: ['inventory'] });
      queryClient.invalidateQueries({ queryKey: ['inventoryStats'] });
      queryClient.invalidateQueries({ queryKey: ['dashboard'] });
      toast({
        title: 'Deleted',
        description: 'Inventory item has been deleted successfully.',
      });
    },
  });
}
