import {
  DashboardData,
  FaultAlert,
  FaultAlertCreate,
  FaultAlertStats,
  FaultAlertUpdate,
  FaultStatus,
  InventoryItem,
  InventoryItemCreate,
  InventoryItemUpdate,
  InventoryStats,
  InventoryStatus,
  Order,
  OrderCreate,
  OrderStats,
  OrderStatus,
  OrderUpdate,
  RecentActivity,
  TokenResponse,
  User,
  UserLogin,
} from '@/api/types';
import { InventorySku } from '@/api/inventory.api';

export type AppDataMode = 'auto' | 'backend' | 'demo';

const MODE_STORAGE_KEY = 'boulty_app_mode';
const DEMO_ACTIVE_KEY = 'boulty_demo_active';
const DEMO_INVENTORY_KEY = 'boulty_demo_inventory_v1';
const DEMO_ORDERS_KEY = 'boulty_demo_orders_v1';
const DEMO_USERS_KEY = 'boulty_demo_users_v1';
const DEMO_ACTIVITY_KEY = 'boulty_demo_activity_v1';
const DEMO_FAULTS_KEY = 'boulty_demo_faults_v1';

const BOOT_TIME = Date.now();

const listeners = new Set<() => void>();
export function subscribeModeChange(fn: () => void): () => void {
  listeners.add(fn);
  return () => listeners.delete(fn);
}
function notifyModeChange() {
  listeners.forEach((fn) => fn());
}

export function getAppMode(): AppDataMode {
  const saved = localStorage.getItem(MODE_STORAGE_KEY);
  if (saved === 'backend' || saved === 'demo' || saved === 'auto') return saved;
  return 'auto';
}

export function isDemoActive(): boolean {
  const mode = getAppMode();
  if (mode === 'demo') return true;
  if (mode === 'backend') return false;
  return localStorage.getItem(DEMO_ACTIVE_KEY) === 'true';
}

export function setAppMode(mode: AppDataMode) {
  localStorage.setItem(MODE_STORAGE_KEY, mode);
  if (mode === 'demo') {
    localStorage.setItem(DEMO_ACTIVE_KEY, 'true');
  } else if (mode === 'backend') {
    localStorage.removeItem(DEMO_ACTIVE_KEY);
  }
  notifyModeChange();
}

export function activateDemoFallback() {
  if (getAppMode() === 'backend') return;
  if (localStorage.getItem(DEMO_ACTIVE_KEY) !== 'true') {
    localStorage.setItem(DEMO_ACTIVE_KEY, 'true');
    notifyModeChange();
  }
}

export function isBackendUnreachableError(err: unknown): boolean {
  if (!err || typeof err !== 'object') return false;
  const anyErr = err as { message?: string; response?: { status?: number } };
  const status = anyErr.response?.status;
  if (status && [404, 502, 503, 504].includes(status)) return true;
  const msg = (anyErr.message || '').toLowerCase();
  return (
    msg.includes('network error') ||
    msg.includes('failed to fetch') ||
    msg.includes('econnrefused') ||
    msg.includes('timeout')
  );
}

// ── Seed Data ────────────────────────────────────────────────────────────────

const SEED_USERS: User[] = [
  {
    id: 1,
    username: 'admin',
    email: 'admin@boulty.local',
    fullName: 'Warehouse Admin',
    role: 'admin',
    isActive: true,
    createdAt: '2026-11-01T08:00:00Z',
  },
  {
    id: 2,
    username: 'operator',
    email: 'operator@boulty.local',
    fullName: 'Shift Operator',
    role: 'operator',
    isActive: true,
    createdAt: '2026-11-02T08:00:00Z',
  },
  {
    id: 3,
    username: 'viewer',
    email: 'viewer@boulty.local',
    fullName: 'Audit Viewer',
    role: 'viewer',
    isActive: true,
    createdAt: '2026-11-05T08:00:00Z',
  },
];

const SEED_INVENTORY: InventoryItem[] = [
  {
    id: 1,
    sku: 'SKU-1001',
    name: 'LiDAR Navigation Module',
    description: '360-degree solid-state LiDAR sensor for AMR navigation',
    rack: 'A1',
    slot: 'S01',
    quantity: 42,
    min_stock_level: 10,
    category: 'Sensors',
    status: 'in-stock',
    tags: ['lidar', 'amr', 'critical'],
    value: 340,
    created_at: '2026-11-10T09:00:00Z',
    updated_at: '2026-12-01T11:30:00Z',
  },
  {
    id: 2,
    sku: 'SKU-1002',
    name: '48V LiFePO4 Battery Pack',
    description: 'High-cycle smart battery pack with CAN-bus BMS',
    rack: 'A2',
    slot: 'S04',
    quantity: 8,
    min_stock_level: 12,
    category: 'Power',
    status: 'low-stock',
    tags: ['battery', '48v'],
    value: 620,
    created_at: '2026-11-11T10:15:00Z',
    updated_at: '2026-12-01T14:20:00Z',
  },
  {
    id: 3,
    sku: 'SKU-1003',
    name: 'Brushless Hub Drive Motor',
    description: 'Heavy-duty 400W planetary geared hub motor',
    rack: 'B1',
    slot: 'S02',
    quantity: 27,
    min_stock_level: 8,
    category: 'Actuators',
    status: 'in-stock',
    tags: ['motor', 'drive'],
    value: 215,
    created_at: '2026-11-12T08:40:00Z',
    updated_at: '2026-12-02T09:10:00Z',
  },
  {
    id: 4,
    sku: 'SKU-1004',
    name: 'UHF RFID Reader Array',
    description: 'Long-range 4-port EPC Gen2 portal reader',
    rack: 'B3',
    slot: 'S06',
    quantity: 0,
    min_stock_level: 5,
    category: 'Sensors',
    status: 'out-of-stock',
    tags: ['rfid', 'gate'],
    value: 480,
    created_at: '2026-11-14T12:00:00Z',
    updated_at: '2026-12-02T16:45:00Z',
  },
  {
    id: 5,
    sku: 'SKU-1005',
    name: 'Stereo Depth Camera D455',
    description: 'Wide-FOV RGB-D vision camera for pallet alignment',
    rack: 'C1',
    slot: 'S03',
    quantity: 19,
    min_stock_level: 6,
    category: 'Vision',
    status: 'in-stock',
    tags: ['camera', 'depth'],
    value: 390,
    created_at: '2026-11-15T13:20:00Z',
    updated_at: '2026-12-02T18:00:00Z',
  },
  {
    id: 6,
    sku: 'SKU-1006',
    name: 'Industrial PoE+ Managed Switch',
    description: '8-port Gigabit DIN-rail industrial switch',
    rack: 'C2',
    slot: 'S01',
    quantity: 6,
    min_stock_level: 10,
    category: 'Networking',
    status: 'low-stock',
    tags: ['poe', 'network'],
    value: 295,
    created_at: '2026-11-16T09:50:00Z',
    updated_at: '2026-12-03T07:15:00Z',
  },
  {
    id: 7,
    sku: 'SKU-1007',
    name: 'Pallet Barcode Label Roll (5k)',
    description: 'Thermal transfer weather-resistant warehouse labels',
    rack: 'D1',
    slot: 'S08',
    quantity: 115,
    min_stock_level: 25,
    category: 'Consumables',
    status: 'in-stock',
    tags: ['labels', 'barcode'],
    value: 28,
    created_at: '2026-11-18T11:00:00Z',
    updated_at: '2026-12-03T08:30:00Z',
  },
  {
    id: 8,
    sku: 'SKU-1008',
    name: 'Safety Laser Scanner S300',
    description: 'PLd-rated protective field safety scanner',
    rack: 'D2',
    slot: 'S05',
    quantity: 14,
    min_stock_level: 5,
    category: 'Safety',
    status: 'in-stock',
    tags: ['safety', 'scanner'],
    value: 1150,
    created_at: '2026-11-20T15:10:00Z',
    updated_at: '2026-12-03T10:05:00Z',
  },
];

const SEED_ORDERS: Order[] = [
  {
    id: 1,
    orderId: 'ORD-2041',
    status: 'picking',
    assignedRobot: 'AMR-01',
    progress: 68,
    notes: 'Priority bay 2 replenishment',
    items: [
      { id: 1, sku: 'SKU-1001', name: 'LiDAR Navigation Module', quantity: 4 },
      { id: 2, sku: 'SKU-1005', name: 'Stereo Depth Camera D455', quantity: 2 },
    ],
    createdAt: '2026-12-03T08:15:00Z',
    updatedAt: '2026-12-03T09:10:00Z',
  },
  {
    id: 2,
    orderId: 'ORD-2042',
    status: 'pending',
    assignedRobot: 'AMR-03',
    progress: 0,
    notes: 'Awaiting dock clearance',
    items: [
      { id: 3, sku: 'SKU-1003', name: 'Brushless Hub Drive Motor', quantity: 6 },
    ],
    createdAt: '2026-12-03T08:45:00Z',
    updatedAt: '2026-12-03T08:45:00Z',
  },
  {
    id: 3,
    orderId: 'ORD-2043',
    status: 'completed',
    assignedRobot: 'AMR-02',
    progress: 100,
    notes: 'Dispatched to Assembly Line B',
    items: [
      { id: 4, sku: 'SKU-1007', name: 'Pallet Barcode Label Roll (5k)', quantity: 10 },
      { id: 5, sku: 'SKU-1008', name: 'Safety Laser Scanner S300', quantity: 2 },
    ],
    createdAt: '2026-12-03T06:20:00Z',
    updatedAt: '2026-12-03T07:55:00Z',
  },
  {
    id: 4,
    orderId: 'ORD-2044',
    status: 'picking',
    assignedRobot: 'AMR-04',
    progress: 35,
    notes: 'Battery swap station restock',
    items: [
      { id: 6, sku: 'SKU-1002', name: '48V LiFePO4 Battery Pack', quantity: 3 },
    ],
    createdAt: '2026-12-03T09:00:00Z',
    updatedAt: '2026-12-03T09:20:00Z',
  },
  {
    id: 5,
    orderId: 'ORD-2045',
    status: 'cancelled',
    assignedRobot: undefined,
    progress: 0,
    notes: 'Cancelled due to SKU-1004 out of stock',
    items: [
      { id: 7, sku: 'SKU-1004', name: 'UHF RFID Reader Array', quantity: 2 },
    ],
    createdAt: '2026-12-02T17:10:00Z',
    updatedAt: '2026-12-02T17:25:00Z',
  },
];

const SEED_ACTIVITY: RecentActivity[] = [
  {
    id: 1,
    channel: 'warehouse/orders',
    message: 'AMR-01 picked 4x SKU-1001 for ORD-2041 (68%)',
    eventType: 'order.updated',
    timestamp: new Date(Date.now() - 2 * 60_000).toISOString(),
  },
  {
    id: 2,
    channel: 'warehouse/inventory',
    message: 'Low stock alert: SKU-1002 (8 remaining, min 12)',
    eventType: 'inventory.low_stock',
    timestamp: new Date(Date.now() - 8 * 60_000).toISOString(),
  },
  {
    id: 3,
    channel: 'warehouse/robots',
    message: 'AMR-02 completed dispatch for ORD-2043',
    eventType: 'order.completed',
    timestamp: new Date(Date.now() - 19 * 60_000).toISOString(),
  },
  {
    id: 4,
    channel: 'warehouse/inventory',
    message: 'Out of stock: SKU-1004 (UHF RFID Reader Array)',
    eventType: 'inventory.out_of_stock',
    timestamp: new Date(Date.now() - 42 * 60_000).toISOString(),
  },
];

const SEED_FAULTS: FaultAlert[] = [
  {
    id: 1,
    alertCode: 'FLT-1001',
    sourceType: 'robot',
    sourceId: 'AMR-02',
    title: 'LiDAR Obstacle Sensor Timeout',
    description: 'Front LiDAR scan frame delayed >350ms during aisle turn.',
    severity: 'critical',
    status: 'open',
    location: 'Zone A - Aisle 2',
    errorCode: 'ERR_LIDAR_TIMEOUT',
    createdAt: new Date(Date.now() - 5 * 60_000).toISOString(),
    updatedAt: new Date(Date.now() - 5 * 60_000).toISOString(),
  },
  {
    id: 2,
    alertCode: 'FLT-1002',
    sourceType: 'camera',
    sourceId: 'CAM-B2',
    title: 'Overhead Vision Feed Frame Drop',
    description: 'RTSP stream packet loss exceeded 12% on pallet inspection bay.',
    severity: 'high',
    status: 'open',
    location: 'Dock Bay 2',
    errorCode: 'CAM_FRAME_DROP',
    createdAt: new Date(Date.now() - 14 * 60_000).toISOString(),
    updatedAt: new Date(Date.now() - 14 * 60_000).toISOString(),
  },
  {
    id: 3,
    alertCode: 'FLT-1003',
    sourceType: 'robot',
    sourceId: 'AMR-04',
    title: 'Low Battery Threshold Warning',
    description: 'Battery voltage dropped below 22% while carrying payload for ORD-2044.',
    severity: 'medium',
    status: 'acknowledged',
    location: 'Charging Corridor C',
    errorCode: 'BAT_LOW_22',
    createdAt: new Date(Date.now() - 28 * 60_000).toISOString(),
    updatedAt: new Date(Date.now() - 20 * 60_000).toISOString(),
  },
  {
    id: 4,
    alertCode: 'FLT-1004',
    sourceType: 'sensor',
    sourceId: 'RFID-GATE-01',
    title: 'UHF RFID Portal Calibration Drift',
    description: 'Tag read rate dropped below 90% on outbound gate 1.',
    severity: 'medium',
    status: 'open',
    location: 'Outbound Gate 1',
    errorCode: 'RFID_READ_DEGRADED',
    createdAt: new Date(Date.now() - 45 * 60_000).toISOString(),
    updatedAt: new Date(Date.now() - 45 * 60_000).toISOString(),
  },
  {
    id: 5,
    alertCode: 'FLT-1005',
    sourceType: 'network',
    sourceId: 'AP-ZONE-C',
    title: 'Wi-Fi Roaming Handoff Spike',
    description: 'AMR telemetry latency spiked to 420ms during AP handoff.',
    severity: 'low',
    status: 'resolved',
    location: 'Zone C - Rack C2',
    errorCode: 'NET_ROAM_LATENCY',
    resolvedBy: 'admin',
    resolvedAt: new Date(Date.now() - 55 * 60_000).toISOString(),
    createdAt: new Date(Date.now() - 90 * 60_000).toISOString(),
    updatedAt: new Date(Date.now() - 55 * 60_000).toISOString(),
  },
  {
    id: 6,
    alertCode: 'FLT-1006',
    sourceType: 'camera',
    sourceId: 'CAM-D1',
    title: 'Depth Camera Auto-Exposure Fault',
    description: 'Glare from dock bay door caused depth map confidence <0.45.',
    severity: 'high',
    status: 'acknowledged',
    location: 'Dock Bay 1',
    errorCode: 'CAM_DEPTH_LOW_CONF',
    createdAt: new Date(Date.now() - 110 * 60_000).toISOString(),
    updatedAt: new Date(Date.now() - 75 * 60_000).toISOString(),
  },
];

// ── Storage Helpers ──────────────────────────────────────────────────────────

function loadList<T>(key: string, seed: T[]): T[] {
  try {
    const raw = localStorage.getItem(key);
    if (raw) return JSON.parse(raw) as T[];
  } catch {
    // ignore corrupted local storage
  }
  localStorage.setItem(key, JSON.stringify(seed));
  return [...seed];
}

function saveList<T>(key: string, data: T[]) {
  localStorage.setItem(key, JSON.stringify(data));
}

function computeInventoryStatus(quantity: number, minStock: number): InventoryStatus {
  if (quantity <= 0) return 'out-of-stock';
  if (quantity <= minStock) return 'low-stock';
  return 'in-stock';
}

function pushActivity(channel: string, message: string, eventType: string) {
  const list = loadList<RecentActivity>(DEMO_ACTIVITY_KEY, SEED_ACTIVITY);
  const nextId = list.reduce((max, a) => Math.max(max, a.id), 0) + 1;
  list.unshift({
    id: nextId,
    channel,
    message,
    eventType,
    timestamp: new Date().toISOString(),
  });
  saveList(DEMO_ACTIVITY_KEY, list.slice(0, 25));
}

function formatUptime(seconds: number): string {
  const h = Math.floor(seconds / 3600);
  const m = Math.floor((seconds % 3600) / 60);
  const s = seconds % 60;
  return `${h}h ${m}m ${s}s`;
}

export function resetDemoData() {
  saveList(DEMO_INVENTORY_KEY, SEED_INVENTORY);
  saveList(DEMO_ORDERS_KEY, SEED_ORDERS);
  saveList(DEMO_USERS_KEY, SEED_USERS);
  saveList(DEMO_ACTIVITY_KEY, SEED_ACTIVITY);
  saveList(DEMO_FAULTS_KEY, SEED_FAULTS);
}

// ── Demo API Implementations ─────────────────────────────────────────────────

export const demoApi = {
  auth: {
    login: async (credentials: UserLogin): Promise<TokenResponse> => {
      const users = loadList<User>(DEMO_USERS_KEY, SEED_USERS);
      const found =
        users.find((u) => u.username.toLowerCase() === credentials.username.toLowerCase()) ||
        users[0];
      return {
        accessToken: `demo-jwt-${found.username}-${Date.now()}`,
        tokenType: 'bearer',
        user: found,
      };
    },
    getMe: async (): Promise<User> => {
      const raw = localStorage.getItem('auth_user');
      if (raw) return JSON.parse(raw) as User;
      return SEED_USERS[0];
    },
    register: async (data: any): Promise<User> => {
      const users = loadList<User>(DEMO_USERS_KEY, SEED_USERS);
      const nextId = users.reduce((m, u) => Math.max(m, u.id), 0) + 1;
      const created: User = {
        id: nextId,
        username: data.username,
        email: data.email || `${data.username}@boulty.local`,
        fullName: data.fullName || data.username,
        role: data.role || 'operator',
        isActive: true,
        createdAt: new Date().toISOString(),
      };
      users.push(created);
      saveList(DEMO_USERS_KEY, users);
      return created;
    },
    listUsers: async (): Promise<User[]> => loadList<User>(DEMO_USERS_KEY, SEED_USERS),
    updateUser: async (id: number, data: any): Promise<User> => {
      const users = loadList<User>(DEMO_USERS_KEY, SEED_USERS);
      const idx = users.findIndex((u) => u.id === id);
      if (idx === -1) throw new Error('User not found');
      users[idx] = { ...users[idx], ...data };
      saveList(DEMO_USERS_KEY, users);
      return users[idx];
    },
    deleteUser: async (id: number) => {
      const users = loadList<User>(DEMO_USERS_KEY, SEED_USERS).filter((u) => u.id !== id);
      saveList(DEMO_USERS_KEY, users);
      return { deleted: true };
    },
  },

  inventory: {
    getAll: async (params?: {
      search?: string;
      category?: string;
      status?: string;
      limit?: number;
      offset?: number;
    }): Promise<InventoryItem[]> => {
      let items = loadList<InventoryItem>(DEMO_INVENTORY_KEY, SEED_INVENTORY);
      if (params?.search) {
        const q = params.search.toLowerCase();
        items = items.filter(
          (i) =>
            i.sku.toLowerCase().includes(q) ||
            i.name.toLowerCase().includes(q) ||
            i.rack.toLowerCase().includes(q) ||
            i.category.toLowerCase().includes(q)
        );
      }
      if (params?.category && params.category !== 'all') {
        items = items.filter((i) => i.category === params.category);
      }
      if (params?.status && params.status !== 'all') {
        items = items.filter((i) => i.status === params.status);
      }
      const offset = params?.offset ?? 0;
      const limit = params?.limit ?? items.length;
      return items.slice(offset, offset + limit);
    },

    getById: async (id: number): Promise<InventoryItem> => {
      const item = loadList<InventoryItem>(DEMO_INVENTORY_KEY, SEED_INVENTORY).find(
        (i) => i.id === id
      );
      if (!item) throw new Error('Inventory item not found');
      return item;
    },

    create: async (data: InventoryItemCreate): Promise<InventoryItem> => {
      const items = loadList<InventoryItem>(DEMO_INVENTORY_KEY, SEED_INVENTORY);
      const nextId = items.reduce((m, i) => Math.max(m, i.id), 0) + 1;
      const now = new Date().toISOString();
      const created: InventoryItem = {
        id: nextId,
        sku: data.sku,
        name: data.name,
        description: data.description,
        rack: data.rack,
        slot: data.slot,
        quantity: data.quantity,
        min_stock_level: data.min_stock_level,
        category: data.category,
        status: computeInventoryStatus(data.quantity, data.min_stock_level),
        tags: data.tags || [],
        value: data.value ?? 0,
        created_at: now,
        updated_at: now,
      };
      items.unshift(created);
      saveList(DEMO_INVENTORY_KEY, items);
      pushActivity('warehouse/inventory', `Added ${created.sku} (${created.name})`, 'inventory.created');
      return created;
    },

    update: async (id: number, data: InventoryItemUpdate): Promise<InventoryItem> => {
      const items = loadList<InventoryItem>(DEMO_INVENTORY_KEY, SEED_INVENTORY);
      const idx = items.findIndex((i) => i.id === id);
      if (idx === -1) throw new Error('Inventory item not found');
      const merged = { ...items[idx], ...data, updated_at: new Date().toISOString() };
      merged.status = data.status ?? computeInventoryStatus(merged.quantity, merged.min_stock_level);
      items[idx] = merged;
      saveList(DEMO_INVENTORY_KEY, items);
      pushActivity('warehouse/inventory', `Updated ${merged.sku} (qty: ${merged.quantity})`, 'inventory.updated');
      return merged;
    },

    delete: async (id: number) => {
      const items = loadList<InventoryItem>(DEMO_INVENTORY_KEY, SEED_INVENTORY);
      const target = items.find((i) => i.id === id);
      saveList(
        DEMO_INVENTORY_KEY,
        items.filter((i) => i.id !== id)
      );
      if (target) {
        pushActivity('warehouse/inventory', `Removed ${target.sku}`, 'inventory.deleted');
      }
      return { deleted: true };
    },

    getStats: async (): Promise<InventoryStats> => {
      const items = loadList<InventoryItem>(DEMO_INVENTORY_KEY, SEED_INVENTORY);
      const categories = Array.from(new Set(items.map((i) => i.category)));
      return {
        totalSkus: items.length,
        inStockCount: items.filter((i) => i.status === 'in-stock').length,
        lowStockCount: items.filter((i) => i.status === 'low-stock').length,
        outOfStockCount: items.filter((i) => i.status === 'out-of-stock').length,
        totalValuation: items.reduce((sum, i) => sum + (i.value || 0) * i.quantity, 0),
        categories,
      };
    },

    getSkus: async (): Promise<InventorySku[]> => {
      const items = loadList<InventoryItem>(DEMO_INVENTORY_KEY, SEED_INVENTORY);
      return items.map((i) => ({
        sku: i.sku,
        name: i.name,
        quantity: i.quantity,
        category: i.category,
      }));
    },
  },

  orders: {
    getAll: async (params?: { status?: string }): Promise<Order[]> => {
      let orders = loadList<Order>(DEMO_ORDERS_KEY, SEED_ORDERS);
      if (params?.status && params.status !== 'all') {
        orders = orders.filter((o) => o.status === params.status);
      }
      return orders;
    },

    getById: async (id: string | number): Promise<Order> => {
      const orders = loadList<Order>(DEMO_ORDERS_KEY, SEED_ORDERS);
      const order = orders.find((o) => String(o.id) === String(id) || o.orderId === String(id));
      if (!order) throw new Error('Order not found');
      return order;
    },

    create: async (data: OrderCreate): Promise<Order> => {
      const orders = loadList<Order>(DEMO_ORDERS_KEY, SEED_ORDERS);
      const nextId = orders.reduce((m, o) => Math.max(m, o.id), 0) + 1;
      const now = new Date().toISOString();
      const created: Order = {
        id: nextId,
        orderId: data.orderId,
        status: 'pending',
        assignedRobot: 'AMR-01',
        progress: 0,
        notes: data.notes,
        items: data.items.map((it, idx) => ({ id: nextId * 100 + idx, ...it })),
        createdAt: now,
        updatedAt: now,
      };
      orders.unshift(created);
      saveList(DEMO_ORDERS_KEY, orders);
      pushActivity('warehouse/orders', `Created order ${created.orderId}`, 'order.created');
      return created;
    },

    update: async (id: number, data: OrderUpdate): Promise<Order> => {
      const orders = loadList<Order>(DEMO_ORDERS_KEY, SEED_ORDERS);
      const idx = orders.findIndex((o) => o.id === id);
      if (idx === -1) throw new Error('Order not found');
      orders[idx] = { ...orders[idx], ...data, updatedAt: new Date().toISOString() };
      saveList(DEMO_ORDERS_KEY, orders);
      return orders[idx];
    },

    updateStatus: async (id: number, status: string): Promise<Order> => {
      const orders = loadList<Order>(DEMO_ORDERS_KEY, SEED_ORDERS);
      const idx = orders.findIndex((o) => o.id === id);
      if (idx === -1) throw new Error('Order not found');
      const typedStatus = status as OrderStatus;
      orders[idx] = {
        ...orders[idx],
        status: typedStatus,
        progress: typedStatus === 'completed' ? 100 : typedStatus === 'picking' ? 50 : orders[idx].progress,
        updatedAt: new Date().toISOString(),
      };
      saveList(DEMO_ORDERS_KEY, orders);
      pushActivity('warehouse/orders', `Order ${orders[idx].orderId} -> ${typedStatus}`, `order.${typedStatus}`);
      return orders[idx];
    },

    delete: async (id: number) => {
      const orders = loadList<Order>(DEMO_ORDERS_KEY, SEED_ORDERS);
      saveList(
        DEMO_ORDERS_KEY,
        orders.filter((o) => o.id !== id)
      );
      return { deleted: true };
    },

    getStats: async (): Promise<OrderStats> => {
      const orders = loadList<Order>(DEMO_ORDERS_KEY, SEED_ORDERS);
      const total = orders.length;
      const avg = total
        ? Math.round(orders.reduce((s, o) => s + (o.progress || 0), 0) / total)
        : 0;
      return {
        totalOrders: total,
        pendingCount: orders.filter((o) => o.status === 'pending').length,
        pickingCount: orders.filter((o) => o.status === 'picking').length,
        completedCount: orders.filter((o) => o.status === 'completed').length,
        cancelledCount: orders.filter((o) => o.status === 'cancelled').length,
        ordersToday: total,
        averageProgress: avg,
      };
    },
  },

  dashboard: {
    getDashboardData: async (): Promise<DashboardData> => {
      const items = loadList<InventoryItem>(DEMO_INVENTORY_KEY, SEED_INVENTORY);
      const orders = loadList<Order>(DEMO_ORDERS_KEY, SEED_ORDERS);
      const activity = loadList<RecentActivity>(DEMO_ACTIVITY_KEY, SEED_ACTIVITY);
      const categories = new Set(items.map((i) => i.category));
      const uptimeSeconds = Math.max(1, Math.floor((Date.now() - BOOT_TIME) / 1000));

      return {
        inventory: {
          totalSkus: items.length,
          inStock: items.filter((i) => i.status === 'in-stock').length,
          lowStock: items.filter((i) => i.status === 'low-stock').length,
          outOfStock: items.filter((i) => i.status === 'out-of-stock').length,
          categoriesCount: categories.size,
        },
        orders: {
          totalToday: orders.length,
          pending: orders.filter((o) => o.status === 'pending').length,
          picking: orders.filter((o) => o.status === 'picking').length,
          completed: orders.filter((o) => o.status === 'completed').length,
          cancelled: orders.filter((o) => o.status === 'cancelled').length,
        },
        system: {
          dbStatus: 'demo (local)',
          uptimeSeconds,
          uptimeHuman: formatUptime(uptimeSeconds),
          timestamp: Math.floor(Date.now() / 1000),
        },
        recentActivity: activity.slice(0, 10),
      };
    },
  },

  faultAlerts: {
    getAll: async (params?: {
      search?: string;
      source_type?: string;
      severity?: string;
      status?: string;
    }): Promise<FaultAlert[]> => {
      let list = loadList<FaultAlert>(DEMO_FAULTS_KEY, SEED_FAULTS);
      if (params?.search) {
        const q = params.search.toLowerCase();
        list = list.filter(
          (f) =>
            f.alertCode.toLowerCase().includes(q) ||
            f.sourceId.toLowerCase().includes(q) ||
            f.title.toLowerCase().includes(q) ||
            (f.errorCode || '').toLowerCase().includes(q) ||
            (f.location || '').toLowerCase().includes(q)
        );
      }
      if (params?.source_type && params.source_type !== 'all') {
        list = list.filter((f) => f.sourceType === params.source_type);
      }
      if (params?.severity && params.severity !== 'all') {
        list = list.filter((f) => f.severity === params.severity);
      }
      if (params?.status && params.status !== 'all') {
        list = list.filter((f) => f.status === params.status);
      }
      return list;
    },

    getStats: async (): Promise<FaultAlertStats> => {
      const list = loadList<FaultAlert>(DEMO_FAULTS_KEY, SEED_FAULTS);
      const bySource: Record<string, number> = {};
      for (const f of list) {
        bySource[f.sourceType] = (bySource[f.sourceType] || 0) + 1;
      }
      return {
        totalAlerts: list.length,
        openCount: list.filter((f) => f.status === 'open').length,
        acknowledgedCount: list.filter((f) => f.status === 'acknowledged').length,
        resolvedCount: list.filter((f) => f.status === 'resolved').length,
        criticalOpenCount: list.filter((f) => f.severity === 'critical' && f.status !== 'resolved').length,
        bySource,
      };
    },

    create: async (data: FaultAlertCreate): Promise<FaultAlert> => {
      const list = loadList<FaultAlert>(DEMO_FAULTS_KEY, SEED_FAULTS);
      const nextId = list.reduce((m, f) => Math.max(m, f.id), 0) + 1;
      const now = new Date().toISOString();
      const created: FaultAlert = {
        id: nextId,
        alertCode: data.alertCode || `FLT-${1000 + nextId}`,
        sourceType: data.sourceType,
        sourceId: data.sourceId,
        title: data.title,
        description: data.description,
        severity: data.severity,
        status: 'open',
        location: data.location,
        errorCode: data.errorCode,
        createdAt: now,
        updatedAt: now,
      };
      list.unshift(created);
      saveList(DEMO_FAULTS_KEY, list);
      pushActivity('warehouse/faults', `[${created.severity.toUpperCase()}] ${created.sourceId}: ${created.title}`, 'fault_alert.created');
      return created;
    },

    update: async (id: number, data: FaultAlertUpdate): Promise<FaultAlert> => {
      const list = loadList<FaultAlert>(DEMO_FAULTS_KEY, SEED_FAULTS);
      const idx = list.findIndex((f) => f.id === id);
      if (idx === -1) throw new Error('Fault alert not found');
      list[idx] = { ...list[idx], ...data, updatedAt: new Date().toISOString() };
      saveList(DEMO_FAULTS_KEY, list);
      return list[idx];
    },

    updateStatus: async (id: number, status: FaultStatus, resolvedBy?: string): Promise<FaultAlert> => {
      const list = loadList<FaultAlert>(DEMO_FAULTS_KEY, SEED_FAULTS);
      const idx = list.findIndex((f) => f.id === id);
      if (idx === -1) throw new Error('Fault alert not found');
      const now = new Date().toISOString();
      list[idx] = {
        ...list[idx],
        status,
        resolvedBy: status === 'resolved' ? resolvedBy || 'admin' : undefined,
        resolvedAt: status === 'resolved' ? now : undefined,
        updatedAt: now,
      };
      saveList(DEMO_FAULTS_KEY, list);
      pushActivity('warehouse/faults', `${list[idx].alertCode} marked ${status}`, 'fault_alert.updated');
      return list[idx];
    },

    delete: async (id: number) => {
      const list = loadList<FaultAlert>(DEMO_FAULTS_KEY, SEED_FAULTS);
      saveList(
        DEMO_FAULTS_KEY,
        list.filter((f) => f.id !== id)
      );
      return { deleted: true };
    },
  },
};
