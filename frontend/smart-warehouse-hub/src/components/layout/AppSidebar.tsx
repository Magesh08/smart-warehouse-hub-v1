import { LayoutDashboard, Map, Package, ShoppingCart, Bot, BarChart3, Settings, SlidersHorizontal, Warehouse, Camera, HeartPulse, Thermometer, ClipboardList, Activity, Server, Wrench, AlertTriangle } from "lucide-react";
import { NavLink } from "@/components/NavLink";
import { useLocation } from "react-router-dom";
import { motion } from "framer-motion";
import {
  Sidebar,
  SidebarContent,
  SidebarGroup,
  SidebarGroupContent,
  SidebarGroupLabel,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  useSidebar,
} from "@/components/ui/sidebar";

const navigationSections = [
  {
    label: "Operations",
    icon: Activity,
    items: [
      { title: "Dashboard", url: "/", icon: LayoutDashboard, badge: null },
      { title: "Warehouse Map", url: "/warehouse", icon: Map, badge: null },
      { title: "Inventory", url: "/inventory", icon: Package, badge: "Live" },
      { title: "Orders", url: "/orders", icon: ShoppingCart, badge: "Active" },
    ],
  },
  {
    label: "Fleet & Control",
    icon: Bot,
    items: [
      { title: "Robots / AGV", url: "/robots", icon: Bot, badge: "5 Online" },
      { title: "Control Panel", url: "/control", icon: SlidersHorizontal, badge: null },
      { title: "Camera & Vision", url: "/camera", icon: Camera, badge: "AI" },
      { title: "Robot Health", url: "/robot-health", icon: HeartPulse, badge: null },
      { title: "Fault Alerts", url: "/fault-alerts", icon: AlertTriangle, badge: "Alerts" },
    ],
  },
  {
    label: "Intelligence",
    icon: Server,
    items: [
      { title: "Analytics", url: "/analytics", icon: BarChart3, badge: null },
      { title: "Environment", url: "/environment", icon: Thermometer, badge: null },
      { title: "Activity Log", url: "/activity", icon: ClipboardList, badge: null },
    ],
  },
  {
    label: "System",
    icon: Wrench,
    items: [
      { title: "Settings", url: "/settings", icon: Settings, badge: null },
    ],
  },
];

function NavBadge({ text, variant = "default" }: { text: string; variant?: "default" | "success" | "warning" | "info" }) {
  const variants = {
    default: "bg-[hsl(var(--surface))] text-[hsl(var(--fg-muted))] border border-[hsl(var(--card-border))]",
    success: "bg-[hsl(var(--success-soft))] text-[hsl(var(--success))]",
    warning: "bg-[hsl(var(--warning-soft))] text-[hsl(var(--warning))]",
    info: "bg-[hsl(var(--info-soft))] text-[hsl(var(--info))]",
  };
  return (
    <span className={`px-1.5 py-0.5 rounded-full text-[10px] font-medium ${variants[variant]}`}>
      {text}
    </span>
  );
}

export function AppSidebar() {
  const { state } = useSidebar();
  const collapsed = state === "collapsed";
  const location = useLocation();

  return (
    <Sidebar collapsible="icon" className="border-r border-[hsl(var(--sidebar-border))] bg-[hsl(var(--sidebar-bg))]">
      <SidebarContent className="flex flex-col h-full">
        {/* Brand Header */}
        <div className="px-4 py-4 flex items-center gap-3 border-b border-[hsl(var(--sidebar-border))]">
          <motion.div
            initial={{ scale: 0, rotate: -180 }}
            animate={{ scale: 1, rotate: 0 }}
            transition={{ type: "spring", stiffness: 260, damping: 20 }}
            className="w-9 h-9 rounded-xl bg-gradient-to-br from-[hsl(var(--brand))] to-[hsl(var(--brand-strong))] flex items-center justify-center flex-shrink-0 shadow-[0_4px_16px_hsl(var(--brand)_/_0.3)]"
          >
            <Warehouse className="w-5 h-5 text-white" />
          </motion.div>
          {!collapsed && (
            <motion.div
              initial={{ opacity: 0, x: -20 }}
              animate={{ opacity: 1, x: 0 }}
              transition={{ delay: 0.1 }}
              className="overflow-hidden"
            >
              <h1 className="font-display text-sm font-bold text-[hsl(var(--sidebar-fg))] tracking-tight truncate">SmartWMS</h1>
              <p className="text-[10px] text-[hsl(var(--sidebar-fg-muted))] uppercase tracking-widest">Warehouse Intelligence</p>
            </motion.div>
          )}
        </div>

        {/* Navigation Sections */}
        <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-6" aria-label="Main navigation">
          {navigationSections.map((section, sectionIdx) => (
            <motion.div
              key={section.label}
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: sectionIdx * 0.08 }}
              className="space-y-1"
            >
              {!collapsed && (
                <div className="flex items-center gap-2 px-2 py-1">
                  <section.icon className="w-3.5 h-3.5 text-[hsl(var(--sidebar-fg-muted))] opacity-50" />
                  <span className="text-[10px] font-semibold uppercase tracking-widest text-[hsl(var(--sidebar-fg-muted))]">
                    {section.label}
                  </span>
                </div>
              )}
              <SidebarMenu>
                {section.items.map((item, itemIdx) => (
                  <SidebarMenuItem key={item.title}>
                    <SidebarMenuButton asChild>
                      <NavLink
                        to={item.url}
                        end={item.url === "/"}
                        className={({ isActive }) => `
                          flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium transition-all duration-200
                          ${isActive
                            ? "bg-[hsl(var(--brand-soft))] text-[hsl(var(--brand))] shadow-[0_0_0_1px_hsl(var(--brand)_/_0.2)]"
                            : "text-[hsl(var(--sidebar-fg-muted))] hover:bg-[hsl(var(--sidebar-accent-hover))] hover:text-[hsl(var(--sidebar-fg))]"
                          }
                          ${collapsed ? "justify-center" : ""}
                        `}
                        title={collapsed ? item.title : undefined}
                        aria-label={collapsed ? item.title : undefined}
                      >
                        <motion.span
                          initial={{ scale: 0.8 }}
                          animate={{ scale: 1 }}
                          transition={{ delay: sectionIdx * 0.08 + itemIdx * 0.03, type: "spring", stiffness: 300 }}
                          className="w-5 h-5 flex-shrink-0 flex items-center justify-center"
                        >
                          <item.icon className="w-4 h-4" />
                        </motion.span>
                        {!collapsed && (
                          <>
                            <span className="truncate flex-1">{item.title}</span>
                            {item.badge && <NavBadge text={item.badge} variant={item.badge === "Live" || item.badge === "5 Online" ? "success" : item.badge === "AI" ? "info" : "warning"} />}
                          </>
                        )}
                      </NavLink>
                    </SidebarMenuButton>
                  </SidebarMenuItem>
                ))}
              </SidebarMenu>
            </motion.div>
          ))}
        </nav>

        {/* System Status Footer */}
        {!collapsed && (
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.3 }}
            className="p-4 border-t border-[hsl(var(--sidebar-border))]"
          >
            <div className="rounded-xl bg-[hsl(var(--sidebar-accent))] p-4">
              <div className="flex items-center gap-3 mb-3">
                <div className="relative">
                  <div className="w-2.5 h-2.5 rounded-full bg-[hsl(var(--success))] animate-pulse-ring" />
                  <div className="absolute inset-0 w-2.5 h-2.5 rounded-full bg-[hsl(var(--success))] animate-pulse opacity-50" />
                </div>
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-semibold text-[hsl(var(--sidebar-fg))] truncate">System Operational</p>
                  <p className="text-[11px] text-[hsl(var(--sidebar-fg-muted))]">All subsystems nominal</p>
                </div>
              </div>
              <div className="grid grid-cols-3 gap-2 text-center">
                <div className="rounded-lg bg-[hsl(var(--sidebar-bg))] p-2">
                  <p className="font-display text-lg font-bold text-[hsl(var(--brand))]">5</p>
                  <p className="text-[10px] text-[hsl(var(--sidebar-fg-muted))]">Robots</p>
                </div>
                <div className="rounded-lg bg-[hsl(var(--sidebar-bg))] p-2">
                  <p className="font-display text-lg font-bold text-[hsl(var(--success))]">6</p>
                  <p className="text-[10px] text-[hsl(var(--sidebar-fg-muted))]">Cameras</p>
                </div>
                <div className="rounded-lg bg-[hsl(var(--sidebar-bg))] p-2">
                  <p className="font-display text-lg font-bold text-[hsl(var(--warning))]">99.8%</p>
                  <p className="text-[10px] text-[hsl(var(--sidebar-fg-muted))]">Uptime</p>
                </div>
              </div>
            </div>
          </motion.div>
        )}
      </SidebarContent>
    </Sidebar>
  );
}
