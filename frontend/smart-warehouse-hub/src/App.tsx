import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { BrowserRouter, Route, Routes, Navigate, useLocation } from "react-router-dom";
import { Toaster as Sonner } from "@/components/ui/sonner";
import { Toaster } from "@/components/ui/toaster";
import { TooltipProvider } from "@/components/ui/tooltip";
import { AppLayout } from "@/components/layout/AppLayout";
import { AuthProvider, useAuth } from "@/contexts/AuthContext";
import { useWarehouseWebSocket } from "./hooks/use-websocket";
import { useDashboardWebSocket } from "./hooks/use-dashboard-ws";
import { useConnectionMonitor } from "./hooks/use-db-health";
import Dashboard from "./pages/Dashboard";
import WarehouseMap from "./pages/WarehouseMap";
import Inventory from "./pages/Inventory";
import Orders from "./pages/Orders";
import Robots from "./pages/Robots";
import ControlPanel from "./pages/ControlPanel";
import Analytics from "./pages/Analytics";
import SettingsPage from "./pages/SettingsPage";
import CameraVision from "./pages/CameraVision";
import RobotHealth from "./pages/RobotHealth";
import Environment from "./pages/Environment";
import ActivityTimeline from "./pages/ActivityTimeline";
import FaultAlerts from "./pages/FaultAlerts";
import Login from "./pages/Login";
import NotFound from "./pages/NotFound";
import { ConnectionStatus } from "@/components/common/ConnectionStatus";

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      retry: 1,
      staleTime: 10_000,
      // Deduplicate requests made within 2 seconds
      refetchInterval: false,
    },
  },
});

/** WebSocket initialization component - no UI, just side effects */
function WebSocketInitializer() {
  const { setWebsocketStatus, setWebsocketReconnecting } = useConnectionMonitor();

  useWarehouseWebSocket(undefined, (state) => {
    setWebsocketStatus(state.connected);
    setWebsocketReconnecting(state.reconnecting);
  });
  useDashboardWebSocket();
  return null;
}

/** Redirects to /login if the user is not authenticated */
function ProtectedRoute({ children }: { children: React.ReactNode }) {
  const { user, loading } = useAuth();
  const location = useLocation();

  if (loading) {
    return (
      <div className="flex items-center justify-center min-h-screen bg-background">
        <div className="flex flex-col items-center gap-3">
          <div className="w-8 h-8 rounded-full border-2 border-primary border-t-transparent animate-spin" />
          <p className="text-sm text-muted-foreground">Authenticating…</p>
        </div>
      </div>
    );
  }

  if (!user) {
    return <Navigate to="/login" state={{ from: location }} replace />;
  }

  return <>{children}</>;
}

const App = () => (
  <QueryClientProvider client={queryClient}>
    <TooltipProvider>
      <Toaster />
      <Sonner />
      <BrowserRouter basename={import.meta.env.PROD ? "/smartwarehouseapp" : "/"}>
        <AuthProvider>
          {/* Initialize WebSockets globally */}
          <WebSocketInitializer />
          {/* Connection status indicator */}
          <ConnectionStatus />
          <Routes>
            {/* Public route */}
            <Route path="/login" element={<Login />} />

            {/* Protected routes — all inside AppLayout */}
            <Route
              path="/*"
              element={
                <ProtectedRoute>
                  <AppLayout>
                    <Routes>
                      <Route path="/" element={<Dashboard />} />
                      <Route path="/warehouse" element={<WarehouseMap />} />
                      <Route path="/inventory" element={<Inventory />} />
                      <Route path="/orders" element={<Orders />} />
                      <Route path="/robots" element={<Robots />} />
                      <Route path="/control" element={<ControlPanel />} />
                      <Route path="/analytics" element={<Analytics />} />
                      <Route path="/camera" element={<CameraVision />} />
                      <Route path="/robot-health" element={<RobotHealth />} />
                      <Route path="/environment" element={<Environment />} />
                      <Route path="/activity" element={<ActivityTimeline />} />
                      <Route path="/fault-alerts" element={<FaultAlerts />} />
                      <Route path="/settings" element={<SettingsPage />} />
                      <Route path="*" element={<NotFound />} />
                    </Routes>
                  </AppLayout>
                </ProtectedRoute>
              }
            />
          </Routes>
        </AuthProvider>
      </BrowserRouter>
    </TooltipProvider>
  </QueryClientProvider>
);

export default App;
