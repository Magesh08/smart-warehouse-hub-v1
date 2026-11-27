import { motion } from "framer-motion";
import { LucideIcon } from "lucide-react";

interface StatCardProps {
  title: string;
  value: string | number;
  change?: string;
  changeType?: 'positive' | 'negative' | 'neutral';
  icon: LucideIcon;
  iconColor?: string;
}

export function StatCard({ title, value, change, changeType = 'neutral', icon: Icon, iconColor }: StatCardProps) {
  const changeStyles = {
    positive: 'badge-success',
    negative: 'badge-danger',
    neutral: 'badge-neutral',
  };

  return (
    <motion.div
      initial={{ opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
      className="stat-card surface-hover"
    >
      <div className="flex items-start justify-between mb-3">
        <div className={`w-10 h-10 rounded-lg flex items-center justify-center ${iconColor || 'bg-[hsl(var(--brand-soft))]'}`}>
          <Icon className={`w-5 h-5 ${iconColor ? 'text-white' : 'text-[hsl(var(--brand))]'}`} />
        </div>
        {change && (
          <span className={changeStyles[changeType]}>
            {change}
          </span>
        )}
      </div>
      <p className="text-2xl font-display font-bold text-[hsl(var(--fg))] tabular-nums mb-1">{value}</p>
      <p className="text-xs font-medium text-[hsl(var(--fg-muted))] uppercase tracking-wide">{title}</p>
    </motion.div>
  );
}
