import type { LucideIcon } from 'lucide-react';
import { ArrowDownRight, ArrowUpRight } from 'lucide-react';
import { cn } from 'cn';

export interface StatCardProps {
  label: string;
  value: string | number;
  delta?: string;
  trend?: 'up' | 'down' | 'neutral';
  context: string;
  icon: LucideIcon;
  onClick?: () => void;
  className?: string;
}

export function StatCard({
  label,
  value,
  delta,
  trend = 'neutral',
  context,
  icon: Icon,
  onClick,
  className,
}: StatCardProps) {
  const isInteractive = Boolean(onClick);
  const Wrapper = isInteractive ? 'button' : 'div';

  return (
    <Wrapper
      type={isInteractive ? 'button' : undefined}
      onClick={onClick}
      className={cn(
        'group relative flex flex-col justify-between gap-4 rounded-xl border border-border bg-card p-5 text-left transition-all duration-200 ease-[cubic-bezier(0.16,1,0.3,1)]',
        'hover:border-teal-500/40 hover:bg-accent/30 dark:hover:bg-secondary/65',
        isInteractive &&
          'cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-400',
        className
      )}
    >
      <div className="flex items-start justify-between gap-3">
        <span className="text-sm font-medium text-muted-foreground">
          {label}
        </span>
        <div className="flex size-9 shrink-0 items-center justify-center rounded-lg border border-teal-500/25 bg-teal-500/10 text-teal-600 dark:text-teal-400 transition-colors duration-200 group-hover:border-teal-400/45 group-hover:bg-teal-500/15 group-hover:text-teal-500 dark:group-hover:text-teal-300">
          <Icon className="size-4" aria-hidden="true" />
        </div>
      </div>

      <div className="flex items-baseline justify-between gap-2">
        <span className="font-heading text-3xl font-semibold tracking-tight text-foreground tabular-nums">
          {value}
        </span>
        {delta && (
          <span
            className={cn(
              'inline-flex items-center gap-0.5 text-xs font-medium tabular-nums whitespace-nowrap shrink-0',
              trend === 'up' && 'text-teal-600 dark:text-teal-400',
              trend === 'down' && 'text-amber-600 dark:text-amber-400',
              trend === 'neutral' && 'text-muted-foreground'
            )}
          >
            {trend === 'up' && (
              <ArrowUpRight className="size-3.5" aria-hidden="true" />
            )}
            {trend === 'down' && (
              <ArrowDownRight className="size-3.5" aria-hidden="true" />
            )}
            <span>{delta}</span>
          </span>
        )}
      </div>

      <p className="text-xs text-muted-foreground">{context}</p>
    </Wrapper>
  );
}
