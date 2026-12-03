import axios, { AxiosError, InternalAxiosRequestConfig } from 'axios';
import { activateDemoFallback, isBackendUnreachableError, isDemoActive } from '@/data/demoStore';

// ============================================================================
// API Client Configuration
// ============================================================================

const apiClient = axios.create({
  baseURL: import.meta.env.VITE_API_URL || '/api',
  headers: {
    'Content-Type': 'application/json',
  },
  timeout: 30000,
  withCredentials: false,
});

// ============================================================================
// Request/Response Interceptors
// ============================================================================

// Request: Attach JWT token
apiClient.interceptors.request.use(
  (config: InternalAxiosRequestConfig) => {
    const token = localStorage.getItem('auth_token');
    if (token) {
      config.headers.Authorization = `Bearer ${token}`;
    }
    // Add request timestamp for debugging
    config.metadata = { startTime: Date.now() };
    return config;
  },
  (error) => Promise.reject(error)
);

// Response: Unwrap envelopes, handle errors, track latency
apiClient.interceptors.response.use(
  (response) => {
    // Track API latency
    const latency = Date.now() - (response.config.metadata?.startTime || Date.now());
    if (latency > 5000) {
      console.warn(`⚠️ Slow API call: ${response.config.method?.toUpperCase()} ${response.config.url} took ${latency}ms`);
    }

    const resData = response.data;
    // Handle envelope structure { success, data, message, timestamp }
    if (
      resData &&
      typeof resData === 'object' &&
      'success' in resData &&
      'data' in resData
    ) {
      if (!resData.success) {
        return Promise.reject(new Error(resData.message || 'API request failed'));
      }
      return resData.data;
    }
    return resData;
  },
  (error: AxiosError) => {
    const latency = Date.now() - (error.config?.metadata?.startTime || Date.now());

    // Auto logout on 401 (only when not in demo mode)
    if (error.response?.status === 401 && !isDemoActive()) {
      localStorage.removeItem('auth_token');
      localStorage.removeItem('auth_user');
      if (!window.location.pathname.includes('/login')) {
        const base = (import.meta.env.BASE_URL || '/').replace(/\/$/, '');
        window.location.href = `${base}/login`;
      }
    }

    // Network error detection
    if (!error.response) {
      console.error(`🌐 Network error (${latency}ms):`, error.message);
      return Promise.reject(new Error('Network error - check your connection'));
    }

    // Server errors
    if (error.response.status >= 500) {
      console.error(`🔥 Server error (${error.response.status}):`, error.response.data);
      return Promise.reject(new Error('Server error - please try again later'));
    }

    // Client errors with detail
    const detail = (error.response.data as any)?.detail;
    const message = detail || error.message || 'An unexpected error occurred';
    return Promise.reject(new Error(message));
  }
);

// ============================================================================
// Helper Functions
// ============================================================================

/** Check if backend is reachable */
export async function checkApiHealth(): Promise<{ healthy: boolean; latency: number }> {
  if (isDemoActive()) {
    return { healthy: true, latency: 12 };
  }
  const start = Date.now();
  try {
    await apiClient.get('/health', { timeout: 5000 });
    return { healthy: true, latency: Date.now() - start };
  } catch {
    return { healthy: false, latency: Date.now() - start };
  }
}

/** Run live API call; if Demo Mode is active or backend is unreachable (in 'auto' mode), seamlessly use demo fallback */
export async function withDemoFallback<T>(
  liveFn: () => Promise<T>,
  demoFn: () => Promise<T>
): Promise<T> {
  if (isDemoActive()) {
    return demoFn();
  }
  try {
    return await liveFn();
  } catch (err) {
    if (isBackendUnreachableError(err)) {
      activateDemoFallback();
      return demoFn();
    }
    throw err;
  }
}

/** Retry wrapper with exponential backoff */
export async function withRetry<T>(
  fn: () => Promise<T>,
  options: { retries?: number; baseDelay?: number; maxDelay?: number } = {}
): Promise<T> {
  const { retries = 3, baseDelay = 1000, maxDelay = 10000 } = options;
  let lastError: Error;

  for (let attempt = 0; attempt <= retries; attempt++) {
    try {
      return await fn();
    } catch (error) {
      lastError = error as Error;
      if (attempt === retries) break;

      const delay = Math.min(baseDelay * Math.pow(2, attempt), maxDelay);
      await new Promise(resolve => setTimeout(resolve, delay));
    }
  }
  throw lastError!;
}

export default apiClient;