import apiClient, { withDemoFallback } from './client';
import { InventoryItem, InventoryItemCreate, InventoryItemUpdate, InventoryStats } from './types';
import { demoApi } from '@/data/demoStore';

// Lightweight SKU type for dropdowns
export interface InventorySku {
  sku: string;
  name: string;
  quantity: number;
  category: string;
}

export const inventoryApi = {
  getAll: (params?: { search?: string; category?: string; status?: string; limit?: number; offset?: number }): Promise<InventoryItem[]> =>
    withDemoFallback(
      () => apiClient.get('/inventory', { params }),
      () => demoApi.inventory.getAll(params)
    ),

  getById: (id: number): Promise<InventoryItem> =>
    withDemoFallback(
      () => apiClient.get(`/inventory/${id}`),
      () => demoApi.inventory.getById(id)
    ),

  create: (data: InventoryItemCreate): Promise<InventoryItem> =>
    withDemoFallback(
      () => apiClient.post('/inventory', data),
      () => demoApi.inventory.create(data)
    ),

  update: (id: number, data: InventoryItemUpdate): Promise<InventoryItem> =>
    withDemoFallback(
      () => apiClient.patch(`/inventory/${id}`, data),
      () => demoApi.inventory.update(id, data)
    ),

  delete: (id: number): Promise<any> =>
    withDemoFallback(
      () => apiClient.delete(`/inventory/${id}`),
      () => demoApi.inventory.delete(id)
    ),

  getStats: (): Promise<InventoryStats> =>
    withDemoFallback(
      () => apiClient.get('/inventory/stats'),
      () => demoApi.inventory.getStats()
    ),

  // Lightweight endpoint for dropdowns
  getSkus: (): Promise<InventorySku[]> =>
    withDemoFallback(
      () => apiClient.get('/inventory/skus'),
      () => demoApi.inventory.getSkus()
    ),
};
