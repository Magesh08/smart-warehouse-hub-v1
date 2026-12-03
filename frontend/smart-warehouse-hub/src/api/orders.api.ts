import apiClient, { withDemoFallback } from './client';
import { Order, OrderCreate, OrderUpdate, OrderStats } from './types';
import { demoApi } from '@/data/demoStore';

export const ordersApi = {
  getAll: (params?: { status?: string }): Promise<Order[]> =>
    withDemoFallback(
      () => apiClient.get('/orders', { params }),
      () => demoApi.orders.getAll(params)
    ),

  getById: (id: string | number): Promise<Order> =>
    withDemoFallback(
      () => apiClient.get(`/orders/${id}`),
      () => demoApi.orders.getById(id)
    ),

  create: (data: OrderCreate): Promise<Order> =>
    withDemoFallback(
      () => apiClient.post('/orders', data),
      () => demoApi.orders.create(data)
    ),

  update: (id: number, data: OrderUpdate): Promise<Order> =>
    withDemoFallback(
      () => apiClient.patch(`/orders/${id}`, data),
      () => demoApi.orders.update(id, data)
    ),

  updateStatus: (id: number, status: string): Promise<Order> =>
    withDemoFallback(
      () => apiClient.patch(`/orders/${id}/status`, { status }),
      () => demoApi.orders.updateStatus(id, status)
    ),

  delete: (id: number): Promise<any> =>
    withDemoFallback(
      () => apiClient.delete(`/orders/${id}`),
      () => demoApi.orders.delete(id)
    ),

  getStats: (): Promise<OrderStats> =>
    withDemoFallback(
      () => apiClient.get('/orders/stats'),
      () => demoApi.orders.getStats()
    ),
};
