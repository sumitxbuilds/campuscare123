import {
  AlertTriangle,
  CheckCircle2,
  ClipboardCheck,
  Clock3,
  ShieldAlert,
  UserCheck,
  Wrench,
} from 'lucide-react';
import { cn } from 'cn';
import type { CasePriority, CaseStatus } from '@/src/types/campuscare';

interface StatusIndicatorProps {
  status: CaseStatus;
  className?: string;
}

const STATUS_CONFIG: Record<
  CaseStatus,
  {
    label: string;
    icon: typeof Clock3;
    toneClass: string;
  }
> = {
  reported: {
    label: 'Reported',
    icon: ShieldAlert,
    toneClass:
      'text-amber-700 dark:text-amber-300 bg-amber-500/10 border-amber-500/30 dark:border-amber-500/25',
  },
  verified: {
    label: 'Verified',
    icon: ClipboardCheck,
    toneClass:
      'text-sky-700 dark:text-sky-300 bg-sky-500/10 border-sky-500/30 dark:border-sky-500/25',
  },
  assigned: {
    label: 'Assigned',
    icon: UserCheck,
    toneClass:
      'text-indigo-700 dark:text-indigo-300 bg-indigo-500/10 border-indigo-500/30 dark:border-indigo-500/25',
  },
  'in-progress': {
    label: 'In Progress',
    icon: Wrench,
    toneClass:
      'text-teal-700 dark:text-teal-300 bg-teal-500/10 border-teal-500/30 dark:border-teal-500/25',
  },
  resolved: {
    label: 'Resolved',
    icon: CheckCircle2,
    toneClass:
      'text-emerald-700 dark:text-emerald-300 bg-emerald-500/10 border-emerald-500/30 dark:border-emerald-500/25',
  },
};

export function StatusIndicator({ status, className }: StatusIndicatorProps) {
  const config = STATUS_CONFIG[status] ?? STATUS_CONFIG.reported;
  const Icon = config.icon;

  return (
    <span
      className={cn(
        'inline-flex items-center gap-1.5 rounded-md border px-2 py-0.5 text-xs font-medium whitespace-nowrap shrink-0',
        config.toneClass,
        className
      )}
    >
      <Icon className="size-3.5 shrink-0" aria-hidden="true" />
      <span>{config.label}</span>
    </span>
  );
}

interface PriorityIndicatorProps {
  priority: CasePriority;
  className?: string;
}

const PRIORITY_CONFIG: Record<
  CasePriority,
  {
    label: string;
    badgeClass: string;
    showAlertIcon?: boolean;
  }
> = {
  urgent: {
    label: 'Critical',
    badgeClass:
      'text-rose-700 dark:text-rose-300 bg-rose-500/12 border-rose-500/35',
    showAlertIcon: true,
  },
  high: {
    label: 'High',
    badgeClass:
      'text-amber-700 dark:text-amber-300 bg-amber-500/12 border-amber-500/30',
  },
  standard: {
    label: 'Medium',
    badgeClass:
      'text-sky-700 dark:text-sky-300 bg-sky-500/10 border-sky-500/25',
  },
  low: {
    label: 'Low',
    badgeClass:
      'text-slate-600 dark:text-slate-300 bg-slate-500/10 border-slate-500/25',
  },
};

export function PriorityIndicator({
  priority,
  className,
}: PriorityIndicatorProps) {
  const config = PRIORITY_CONFIG[priority];

  return (
    <span
      className={cn(
        'inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-[11px] font-medium whitespace-nowrap shrink-0',
        config.badgeClass,
        className
      )}
    >
      {config.showAlertIcon && (
        <AlertTriangle className="size-3 shrink-0" aria-hidden="true" />
      )}
      <span>{config.label}</span>
    </span>
  );
}
