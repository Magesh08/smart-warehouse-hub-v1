import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { motion } from "framer-motion";
import {
  AlertTriangle,
  Bot,
  Camera,
  CheckCircle2,
  Cpu,
  Eye,
  Plus,
  RotateCcw,
  Search,
  Server,
  ShieldAlert,
  Trash2,
  Wifi,
} from "lucide-react";
import { faultAlertsApi } from "@/api/faultAlerts.api";
import {
  FaultAlert,
  FaultAlertCreate,
  FaultSeverity,
  FaultSourceType,
  FaultStatus,
} from "@/api/types";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { useToast } from "@/hooks/use-toast";

const SOURCE_META: Record<FaultSourceType, { label: string; icon: any; color: string }> = {
  robot: { label: "Robot", icon: Bot, color: "text-cyan-400 bg-cyan-500/15 border-cyan-500/30" },
  camera: { label: "Camera", icon: Camera, color: "text-indigo-400 bg-indigo-500/15 border-indigo-500/30" },
  sensor: { label: "Sensor", icon: Cpu, color: "text-amber-400 bg-amber-500/15 border-amber-500/30" },
  network: { label: "Network", icon: Wifi, color: "text-purple-400 bg-purple-500/15 border-purple-500/30" },
  system: { label: "System", icon: Server, color: "text-slate-300 bg-slate-500/15 border-slate-500/30" },
};

const SEVERITY_STYLES: Record<FaultSeverity, string> = {
  critical: "bg-red-500/15 text-red-400 border-red-500/30",
  high: "bg-orange-500/15 text-orange-400 border-orange-500/30",
  medium: "bg-amber-500/15 text-amber-400 border-amber-500/30",
  low: "bg-slate-500/15 text-slate-300 border-slate-500/30",
};

const STATUS_STYLES: Record<FaultStatus, string> = {
  open: "bg-red-500/15 text-red-400 border-red-500/30",
  acknowledged: "bg-amber-500/15 text-amber-400 border-amber-500/30",
  resolved: "bg-emerald-500/15 text-emerald-400 border-emerald-500/30",
};

interface FaultPreset {
  id: string;
  label: string;
  sourceType: FaultSourceType;
  sourceId: string;
  title: string;
  severity: FaultSeverity;
  location: string;
  errorCode: string;
  description: string;
}

const WAREHOUSE_FAULT_PRESETS: FaultPreset[] = [
  {
    id: "lidar-timeout",
    label: "[Robot] LiDAR Obstacle Sensor Timeout (AMR-02)",
    sourceType: "robot",
    sourceId: "AMR-02",
    title: "LiDAR Obstacle Sensor Timeout",
    severity: "critical",
    location: "Zone A - Aisle 2",
    errorCode: "ERR_LIDAR_TIMEOUT",
    description: "Front 360 LiDAR scan frame delayed >350ms during aisle navigation.",
  },
  {
    id: "slam-lost",
    label: "[Robot] Navigation / SLAM Localization Lost (AMR-01)",
    sourceType: "robot",
    sourceId: "AMR-01",
    title: "Navigation SLAM Localization Lost",
    severity: "critical",
    location: "Zone B - Aisle 1",
    errorCode: "ERR_SLAM_LOST",
    description: "AGV lost pose confidence below 0.35; awaiting operator relocalization.",
  },
  {
    id: "fork-jam",
    label: "[Robot] Telescopic Fork Lift Jam (AMR-03)",
    sourceType: "robot",
    sourceId: "AMR-03",
    title: "Telescopic Fork Lift Jam",
    severity: "high",
    location: "Zone A - Rack A1",
    errorCode: "ERR_FORK_JAM",
    description: "Lift carriage stalled at 1.45m tier height during pallet extraction.",
  },
  {
    id: "low-battery",
    label: "[Robot] Low Battery Threshold <20% (AMR-04)",
    sourceType: "robot",
    sourceId: "AMR-04",
    title: "Low Battery Threshold Warning",
    severity: "medium",
    location: "Charging Bay",
    errorCode: "BAT_LOW_20",
    description: "Battery voltage dropped below 20% while returning to charging dock.",
  },
  {
    id: "motor-overheat",
    label: "[Robot] Drive Motor Overtemperature (AMR-05)",
    sourceType: "robot",
    sourceId: "AMR-05",
    title: "Drive Motor Overtemperature",
    severity: "high",
    location: "Zone C - Aisle 2",
    errorCode: "ERR_MOTOR_TEMP",
    description: "Left hub drive motor exceeded 78°C under continuous load.",
  },
  {
    id: "estop-triggered",
    label: "[Robot] Emergency Stop (E-Stop) Triggered (AMR-01)",
    sourceType: "robot",
    sourceId: "AMR-01",
    title: "Emergency Stop Triggered",
    severity: "critical",
    location: "Dock Bay 1",
    errorCode: "ERR_ESTOP_ACTIVE",
    description: "Hardware safety bumper or E-stop loop engaged; motion halted.",
  },
  {
    id: "cam-frame-drop",
    label: "[Camera] Overhead Vision Feed Frame Drop (CAM-B2)",
    sourceType: "camera",
    sourceId: "CAM-B2",
    title: "Overhead Vision Feed Frame Drop",
    severity: "high",
    location: "Dock Bay 2",
    errorCode: "CAM_FRAME_DROP",
    description: "RTSP stream packet loss exceeded 12% on pallet inspection bay.",
  },
  {
    id: "cam-depth-glare",
    label: "[Camera] Depth Camera Auto-Exposure / Glare (CAM-D1)",
    sourceType: "camera",
    sourceId: "CAM-D1",
    title: "Depth Camera Auto-Exposure Fault",
    severity: "high",
    location: "Dock Bay 1",
    errorCode: "CAM_DEPTH_LOW_CONF",
    description: "Ambient glare caused RGB-D depth confidence to fall below 0.45.",
  },
  {
    id: "cam-qr-fail",
    label: "[Camera] Barcode / QR Scanner Read Failure (CAM-A1)",
    sourceType: "camera",
    sourceId: "CAM-A1",
    title: "Barcode / QR Read Failure",
    severity: "medium",
    location: "Zone A - Aisle 1",
    errorCode: "CAM_QR_DECODE_FAIL",
    description: "Consecutive pallet label decode failures on rack entry check.",
  },
  {
    id: "cam-offline",
    label: "[Camera] RTSP Camera Stream Offline (CAM-DOCK-1)",
    sourceType: "camera",
    sourceId: "CAM-DOCK-1",
    title: "RTSP Camera Stream Offline",
    severity: "critical",
    location: "Dock Bay 1",
    errorCode: "CAM_RTSP_OFFLINE",
    description: "No video frames received from dock vision camera for 15 seconds.",
  },
  {
    id: "rfid-drift",
    label: "[Sensor] UHF RFID Portal Calibration Drift (RFID-GATE-01)",
    sourceType: "sensor",
    sourceId: "RFID-GATE-01",
    title: "UHF RFID Portal Calibration Drift",
    severity: "medium",
    location: "Outbound Gate 1",
    errorCode: "RFID_READ_DEGRADED",
    description: "Tag read rate dropped below 90% on outbound dispatch portal.",
  },
  {
    id: "rack-sensor-offline",
    label: "[Sensor] Rack Slot Presence Sensor Offline (RACK-A1)",
    sourceType: "sensor",
    sourceId: "RACK-A1",
    title: "Rack Slot Presence Sensor Offline",
    severity: "medium",
    location: "Zone A - Rack A1",
    errorCode: "SENS_SLOT_OFFLINE",
    description: "ToF shelf occupancy sensor stopped reporting slot S01–S04.",
  },
  {
    id: "charger-fault",
    label: "[Sensor] Charging Dock Contact Fault (CHARGER-BAY-1)",
    sourceType: "sensor",
    sourceId: "CHARGER-BAY-1",
    title: "AGV Charging Dock Contact Fault",
    severity: "high",
    location: "Charging Bay",
    errorCode: "PWR_DOCK_FAULT",
    description: "Charging pad current draw unstable during AMR-04 docking.",
  },
  {
    id: "temp-spike",
    label: "[Sensor] Zone Temperature Threshold High (TEMP-ZONE-B)",
    sourceType: "sensor",
    sourceId: "TEMP-ZONE-B",
    title: "Zone Temperature Threshold Exceeded",
    severity: "high",
    location: "Zone B - Rack B1",
    errorCode: "ENV_TEMP_HIGH",
    description: "Ambient sensor reading 34.5°C exceeded 30°C threshold.",
  },
  {
    id: "wifi-roaming",
    label: "[Network] Wi-Fi Roaming Handoff Spike (AP-ZONE-C)",
    sourceType: "network",
    sourceId: "AP-ZONE-C",
    title: "Wi-Fi Roaming Handoff Spike",
    severity: "low",
    location: "Zone C - Rack C2",
    errorCode: "NET_ROAM_LATENCY",
    description: "AMR telemetry latency spiked to 420ms during AP handoff.",
  },
  {
    id: "mqtt-drop",
    label: "[System] MQTT Telemetry Broker Disconnect (MQTT-BROKER)",
    sourceType: "system",
    sourceId: "MQTT-BROKER",
    title: "MQTT Telemetry Broker Disconnect",
    severity: "critical",
    location: "Server Room / Core",
    errorCode: "SYS_MQTT_DROP",
    description: "Real-time pub/sub telemetry stream lost connection to broker.",
  },
  {
    id: "db-pool",
    label: "[System] Database Pool Saturation (DB-POSTGRES)",
    sourceType: "system",
    sourceId: "DB-POSTGRES",
    title: "Database Connection Pool Saturation",
    severity: "high",
    location: "Server Room / Core",
    errorCode: "SYS_DB_POOL",
    description: "Active DB connections reached 90% of configured pool size.",
  },
];

const WAREHOUSE_DEVICES = [
  "AMR-01", "AMR-02", "AMR-03", "AMR-04", "AMR-05",
  "CAM-A1", "CAM-B2", "CAM-D1", "CAM-DOCK-1",
  "RFID-GATE-01", "RFID-GATE-02", "RACK-A1", "RACK-B1", "RACK-C1", "RACK-D1",
  "CHARGER-BAY-1", "TEMP-ZONE-B", "AP-ZONE-C", "MQTT-BROKER", "DB-POSTGRES",
];

const WAREHOUSE_LOCATIONS = [
  "Zone A - Aisle 1",
  "Zone A - Aisle 2",
  "Zone A - Rack A1",
  "Zone B - Aisle 1",
  "Zone B - Rack B1",
  "Zone C - Rack C2",
  "Zone D - Aisle 1",
  "Dock Bay 1",
  "Dock Bay 2",
  "Outbound Gate 1",
  "Charging Bay",
  "Server Room / Core",
];

export default function FaultAlerts() {
  const [search, setSearch] = useState("");
  const [sourceFilter, setSourceFilter] = useState("all");
  const [severityFilter, setSeverityFilter] = useState("all");
  const [statusFilter, setStatusFilter] = useState("all");
  const [createOpen, setCreateOpen] = useState(false);
  const [selectedPreset, setSelectedPreset] = useState("custom");

  const [form, setForm] = useState<FaultAlertCreate>({
    sourceType: "robot",
    sourceId: "AMR-01",
    title: "",
    description: "",
    severity: "high",
    location: "Zone A - Aisle 1",
    errorCode: "",
  });

  const applyPreset = (presetId: string) => {
    setSelectedPreset(presetId);
    if (presetId === "custom") return;
    const preset = WAREHOUSE_FAULT_PRESETS.find((p) => p.id === presetId);
    if (preset) {
      setForm({
        sourceType: preset.sourceType,
        sourceId: preset.sourceId,
        title: preset.title,
        severity: preset.severity,
        location: preset.location,
        errorCode: preset.errorCode,
        description: preset.description,
      });
    }
  };

  const queryClient = useQueryClient();
  const { toast } = useToast();

  const { data: alerts = [], isLoading } = useQuery({
    queryKey: ["faultAlerts", search, sourceFilter, severityFilter, statusFilter],
    queryFn: () =>
      faultAlertsApi.getAll({
        search: search || undefined,
        source_type: sourceFilter,
        severity: severityFilter,
        status: statusFilter,
      }),
  });

  const { data: stats } = useQuery({
    queryKey: ["faultAlertStats"],
    queryFn: () => faultAlertsApi.getStats(),
  });

  const invalidateAll = () => {
    queryClient.invalidateQueries({ queryKey: ["faultAlerts"] });
    queryClient.invalidateQueries({ queryKey: ["faultAlertStats"] });
    queryClient.invalidateQueries({ queryKey: ["dashboard"] });
  };

  const createMutation = useMutation({
    mutationFn: (payload: FaultAlertCreate) => faultAlertsApi.create(payload),
    onSuccess: (created) => {
      invalidateAll();
      setCreateOpen(false);
      setForm({
        sourceType: "robot",
        sourceId: "",
        title: "",
        description: "",
        severity: "high",
        location: "",
        errorCode: "",
      });
      toast({
        title: "Fault Alert Logged",
        description: `${created.alertCode} (${created.sourceId}) has been recorded.`,
      });
    },
    onError: (err: any) => {
      toast({
        title: "Failed to log fault",
        description: err?.message || "Unexpected error",
        variant: "destructive",
      });
    },
  });

  const statusMutation = useMutation({
    mutationFn: ({ id, status }: { id: number; status: FaultStatus }) =>
      faultAlertsApi.updateStatus(id, status),
    onSuccess: (updated) => {
      invalidateAll();
      toast({
        title: "Alert Updated",
        description: `${updated.alertCode} marked as ${updated.status}.`,
      });
    },
  });

  const deleteMutation = useMutation({
    mutationFn: (id: number) => faultAlertsApi.delete(id),
    onSuccess: () => {
      invalidateAll();
      toast({ title: "Alert Deleted", description: "Fault alert removed from log." });
    },
  });

  const handleCreate = (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.sourceId.trim() || !form.title.trim()) {
      toast({
        title: "Validation Error",
        description: "Device/Source ID and Fault Title are required.",
        variant: "destructive",
      });
      return;
    }
    createMutation.mutate(form);
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight flex items-center gap-2.5">
            <AlertTriangle className="w-6 h-6 text-amber-400" />
            Fault Alerts & Incident Log
          </h1>
          <p className="text-sm text-muted-foreground mt-1">
            Centralized log for robot, camera, sensor, network, and system faults.
          </p>
        </div>

        <Button
          onClick={() => setCreateOpen(true)}
          className="gap-2 bg-gradient-to-r from-cyan-500 to-indigo-500 text-white hover:opacity-90"
        >
          <Plus className="w-4 h-4" />
          Log Fault Alert
        </Button>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} className="glass rounded-2xl p-4 border border-[hsl(var(--card-border))]">
          <div className="flex items-center justify-between text-xs text-muted-foreground">
            <span>Total Logged</span>
            <ShieldAlert className="w-4 h-4 text-cyan-400" />
          </div>
          <p className="text-2xl font-bold mt-2">{stats?.totalAlerts ?? alerts.length}</p>
        </motion.div>

        <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.05 }} className="glass rounded-2xl p-4 border border-red-500/20">
          <div className="flex items-center justify-between text-xs text-muted-foreground">
            <span>Open Faults</span>
            <AlertTriangle className="w-4 h-4 text-red-400" />
          </div>
          <p className="text-2xl font-bold text-red-400 mt-2">{stats?.openCount ?? 0}</p>
        </motion.div>

        <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.1 }} className="glass rounded-2xl p-4 border border-orange-500/20">
          <div className="flex items-center justify-between text-xs text-muted-foreground">
            <span>Critical Active</span>
            <Bot className="w-4 h-4 text-orange-400" />
          </div>
          <p className="text-2xl font-bold text-orange-400 mt-2">{stats?.criticalOpenCount ?? 0}</p>
        </motion.div>

        <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.15 }} className="glass rounded-2xl p-4 border border-emerald-500/20">
          <div className="flex items-center justify-between text-xs text-muted-foreground">
            <span>Resolved</span>
            <CheckCircle2 className="w-4 h-4 text-emerald-400" />
          </div>
          <p className="text-2xl font-bold text-emerald-400 mt-2">{stats?.resolvedCount ?? 0}</p>
        </motion.div>
      </div>

      {/* Filters */}
      <div className="glass rounded-2xl p-4 border border-[hsl(var(--card-border))] flex flex-col md:flex-row gap-3">
        <div className="relative flex-1">
          <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
          <Input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search alert code, AMR-02, CAM-B2, error code, location..."
            className="pl-9"
          />
        </div>

        <Select value={sourceFilter} onValueChange={setSourceFilter}>
          <SelectTrigger className="w-full md:w-40">
            <SelectValue placeholder="Source" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All Sources</SelectItem>
            <SelectItem value="robot">Robot</SelectItem>
            <SelectItem value="camera">Camera</SelectItem>
            <SelectItem value="sensor">Sensor</SelectItem>
            <SelectItem value="network">Network</SelectItem>
            <SelectItem value="system">System</SelectItem>
          </SelectContent>
        </Select>

        <Select value={severityFilter} onValueChange={setSeverityFilter}>
          <SelectTrigger className="w-full md:w-40">
            <SelectValue placeholder="Severity" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All Severities</SelectItem>
            <SelectItem value="critical">Critical</SelectItem>
            <SelectItem value="high">High</SelectItem>
            <SelectItem value="medium">Medium</SelectItem>
            <SelectItem value="low">Low</SelectItem>
          </SelectContent>
        </Select>

        <Select value={statusFilter} onValueChange={setStatusFilter}>
          <SelectTrigger className="w-full md:w-40">
            <SelectValue placeholder="Status" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All Statuses</SelectItem>
            <SelectItem value="open">Open</SelectItem>
            <SelectItem value="acknowledged">Acknowledged</SelectItem>
            <SelectItem value="resolved">Resolved</SelectItem>
          </SelectContent>
        </Select>
      </div>

      {/* Fault Alerts Table */}
      <div className="glass rounded-2xl border border-[hsl(var(--card-border))] overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-[hsl(var(--card-border))] text-left text-xs uppercase tracking-wider text-muted-foreground bg-black/10">
                <th className="py-3.5 px-4">Code</th>
                <th className="py-3.5 px-4">Source / Device</th>
                <th className="py-3.5 px-4">Issue</th>
                <th className="py-3.5 px-4">Location</th>
                <th className="py-3.5 px-4">Severity</th>
                <th className="py-3.5 px-4">Status</th>
                <th className="py-3.5 px-4">Logged</th>
                <th className="py-3.5 px-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[hsl(var(--card-border))]">
              {isLoading ? (
                <tr>
                  <td colSpan={8} className="py-10 text-center text-muted-foreground">
                    Loading fault alerts...
                  </td>
                </tr>
              ) : alerts.length === 0 ? (
                <tr>
                  <td colSpan={8} className="py-10 text-center text-muted-foreground">
                    No fault alerts match your filters.
                  </td>
                </tr>
              ) : (
                alerts.map((alert: FaultAlert) => {
                  const src = SOURCE_META[alert.sourceType] || SOURCE_META.system;
                  const SrcIcon = src.icon;
                  return (
                    <tr key={alert.id} className="hover:bg-white/[0.02] transition-colors">
                      <td className="py-3.5 px-4 font-mono text-xs font-semibold text-cyan-400">
                        {alert.alertCode}
                      </td>
                      <td className="py-3.5 px-4">
                        <div className="flex items-center gap-2">
                          <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-lg text-xs border ${src.color}`}>
                            <SrcIcon className="w-3.5 h-3.5" />
                            {src.label}
                          </span>
                          <span className="font-mono text-xs font-medium">{alert.sourceId}</span>
                        </div>
                      </td>
                      <td className="py-3.5 px-4 max-w-xs">
                        <div className="font-medium text-foreground">{alert.title}</div>
                        {alert.errorCode && (
                          <span className="inline-block mt-0.5 font-mono text-[11px] text-muted-foreground bg-white/5 px-1.5 py-0.5 rounded">
                            {alert.errorCode}
                          </span>
                        )}
                        {alert.description && (
                          <p className="text-xs text-muted-foreground truncate mt-0.5">
                            {alert.description}
                          </p>
                        )}
                      </td>
                      <td className="py-3.5 px-4 text-xs text-muted-foreground">
                        {alert.location || "—"}
                      </td>
                      <td className="py-3.5 px-4">
                        <span className={`px-2 py-0.5 rounded-full text-xs font-medium border capitalize ${SEVERITY_STYLES[alert.severity]}`}>
                          {alert.severity}
                        </span>
                      </td>
                      <td className="py-3.5 px-4">
                        <span className={`px-2 py-0.5 rounded-full text-xs font-medium border capitalize ${STATUS_STYLES[alert.status]}`}>
                          {alert.status}
                        </span>
                      </td>
                      <td className="py-3.5 px-4 text-xs text-muted-foreground whitespace-nowrap">
                        {alert.createdAt ? new Date(alert.createdAt).toLocaleString() : "—"}
                      </td>
                      <td className="py-3.5 px-4">
                        <div className="flex items-center justify-end gap-1.5">
                          {alert.status === "open" && (
                            <Button
                              size="sm"
                              variant="outline"
                              className="h-7 text-xs gap-1"
                              onClick={() => statusMutation.mutate({ id: alert.id, status: "acknowledged" })}
                            >
                              <Eye className="w-3 h-3" />
                              Ack
                            </Button>
                          )}
                          {alert.status !== "resolved" ? (
                            <Button
                              size="sm"
                              variant="outline"
                              className="h-7 text-xs gap-1 text-emerald-400 border-emerald-500/30 hover:bg-emerald-500/15"
                              onClick={() => statusMutation.mutate({ id: alert.id, status: "resolved" })}
                            >
                              <CheckCircle2 className="w-3 h-3" />
                              Resolve
                            </Button>
                          ) : (
                            <Button
                              size="sm"
                              variant="outline"
                              className="h-7 text-xs gap-1"
                              onClick={() => statusMutation.mutate({ id: alert.id, status: "open" })}
                            >
                              <RotateCcw className="w-3 h-3" />
                              Reopen
                            </Button>
                          )}
                          <Button
                            size="icon"
                            variant="ghost"
                            className="h-7 w-7 text-red-400 hover:text-red-300 hover:bg-red-500/10"
                            onClick={() => deleteMutation.mutate(alert.id)}
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </Button>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Create Fault Alert Dialog */}
      <Dialog open={createOpen} onOpenChange={setCreateOpen}>
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>Log New Fault Alert</DialogTitle>
            <DialogDescription>
              Record a robot, camera, sensor, network, or system issue into the fault log.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleCreate} className="space-y-4">
            <div className="space-y-1.5">
              <Label>Quick Fault Preset (All Warehouse Issues)</Label>
              <Select value={selectedPreset} onValueChange={applyPreset}>
                <SelectTrigger>
                  <SelectValue placeholder="Choose a warehouse fault or enter custom..." />
                </SelectTrigger>
                <SelectContent className="max-h-72">
                  <SelectItem value="custom">Custom Fault (Enter manually)</SelectItem>
                  {WAREHOUSE_FAULT_PRESETS.map((p) => (
                    <SelectItem key={p.id} value={p.id}>
                      {p.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label>Source Type</Label>
                <Select
                  value={form.sourceType}
                  onValueChange={(v) => setForm({ ...form, sourceType: v as FaultSourceType })}
                >
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="robot">Robot / AGV</SelectItem>
                    <SelectItem value="camera">Camera / Vision</SelectItem>
                    <SelectItem value="sensor">Sensor / RFID / Dock</SelectItem>
                    <SelectItem value="network">Network / Wi-Fi</SelectItem>
                    <SelectItem value="system">System / Broker / DB</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1.5">
                <Label>Severity</Label>
                <Select
                  value={form.severity}
                  onValueChange={(v) => setForm({ ...form, severity: v as FaultSeverity })}
                >
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="critical">Critical</SelectItem>
                    <SelectItem value="high">High</SelectItem>
                    <SelectItem value="medium">Medium</SelectItem>
                    <SelectItem value="low">Low</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label>Device / Source ID *</Label>
                <Select
                  value={WAREHOUSE_DEVICES.includes(form.sourceId) ? form.sourceId : "__custom__"}
                  onValueChange={(v) => {
                    if (v !== "__custom__") setForm({ ...form, sourceId: v });
                  }}
                >
                  <SelectTrigger>
                    <SelectValue placeholder="Select device..." />
                  </SelectTrigger>
                  <SelectContent className="max-h-64">
                    {WAREHOUSE_DEVICES.map((dev) => (
                      <SelectItem key={dev} value={dev}>
                        {dev}
                      </SelectItem>
                    ))}
                    <SelectItem value="__custom__">Custom Device...</SelectItem>
                  </SelectContent>
                </Select>
                <Input
                  placeholder="Or type device ID (e.g. AMR-01)"
                  value={form.sourceId}
                  onChange={(e) => setForm({ ...form, sourceId: e.target.value })}
                  required
                />
              </div>
              <div className="space-y-1.5">
                <Label>Error Code</Label>
                <Input
                  placeholder="e.g. ERR_CAM_TIMEOUT"
                  value={form.errorCode || ""}
                  onChange={(e) => setForm({ ...form, errorCode: e.target.value })}
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <Label>Fault Title *</Label>
              <Input
                placeholder="e.g. Camera feed frozen on Dock Bay 2"
                value={form.title}
                onChange={(e) => setForm({ ...form, title: e.target.value })}
                required
              />
            </div>

            <div className="space-y-1.5">
              <Label>Location</Label>
              <Select
                value={WAREHOUSE_LOCATIONS.includes(form.location || "") ? form.location : "__custom__"}
                onValueChange={(v) => {
                  if (v !== "__custom__") setForm({ ...form, location: v });
                }}
              >
                <SelectTrigger>
                  <SelectValue placeholder="Select warehouse location..." />
                </SelectTrigger>
                <SelectContent className="max-h-64">
                  {WAREHOUSE_LOCATIONS.map((loc) => (
                    <SelectItem key={loc} value={loc}>
                      {loc}
                    </SelectItem>
                  ))}
                  <SelectItem value="__custom__">Custom Location...</SelectItem>
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-1.5">
              <Label>Description</Label>
              <Textarea
                rows={3}
                placeholder="Details about the fault or diagnostics..."
                value={form.description || ""}
                onChange={(e) => setForm({ ...form, description: e.target.value })}
              />
            </div>

            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setCreateOpen(false)}>
                Cancel
              </Button>
              <Button type="submit" disabled={createMutation.isPending}>
                {createMutation.isPending ? "Saving..." : "Log Fault"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
