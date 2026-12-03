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

export default function FaultAlerts() {
  const [search, setSearch] = useState("");
  const [sourceFilter, setSourceFilter] = useState("all");
  const [severityFilter, setSeverityFilter] = useState("all");
  const [statusFilter, setStatusFilter] = useState("all");
  const [createOpen, setCreateOpen] = useState(false);

  const [form, setForm] = useState<FaultAlertCreate>({
    sourceType: "robot",
    sourceId: "",
    title: "",
    description: "",
    severity: "high",
    location: "",
    errorCode: "",
  });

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
                    <SelectItem value="robot">Robot</SelectItem>
                    <SelectItem value="camera">Camera</SelectItem>
                    <SelectItem value="sensor">Sensor</SelectItem>
                    <SelectItem value="network">Network</SelectItem>
                    <SelectItem value="system">System</SelectItem>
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
                <Input
                  placeholder="e.g. AMR-01, CAM-B2"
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
              <Input
                placeholder="e.g. Zone A - Aisle 2"
                value={form.location || ""}
                onChange={(e) => setForm({ ...form, location: e.target.value })}
              />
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
