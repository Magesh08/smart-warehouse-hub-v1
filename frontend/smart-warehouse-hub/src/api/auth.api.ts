import apiClient, { withDemoFallback } from './client';
import { User, TokenResponse, UserLogin } from './types';
import { demoApi } from '@/data/demoStore';

export const authApi = {
  login: (data: UserLogin): Promise<TokenResponse> =>
    withDemoFallback(
      () => apiClient.post('/auth/login', data),
      () => demoApi.auth.login(data)
    ),

  getMe: (): Promise<User> =>
    withDemoFallback(
      () => apiClient.get('/auth/me'),
      () => demoApi.auth.getMe()
    ),

  register: (data: any): Promise<User> =>
    withDemoFallback(
      () => apiClient.post('/auth/register', data),
      () => demoApi.auth.register(data)
    ),

  listUsers: (): Promise<User[]> =>
    withDemoFallback(
      () => apiClient.get('/users'),
      () => demoApi.auth.listUsers()
    ),

  updateUser: (id: number, data: any): Promise<User> =>
    withDemoFallback(
      () => apiClient.patch(`/users/${id}`, data),
      () => demoApi.auth.updateUser(id, data)
    ),

  deleteUser: (id: number): Promise<any> =>
    withDemoFallback(
      () => apiClient.delete(`/users/${id}`),
      () => demoApi.auth.deleteUser(id)
    ),
};
