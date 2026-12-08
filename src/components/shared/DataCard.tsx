import type { ReactNode } from 'react';
import { cn } from 'cn';

interface DataCardProps {
  title: string;
  subtitle?: string;
  action?: ReactNode;
  children: ReactNode;
  contentClassName?: string;
  className?: string;
}

export function DataCard({
  title,
  subtitle,
  action,
  children,
  contentClassName,
  className,
}: DataCardProps) {
  return (
    <section
      className={cn(
        'flex flex-col overflow-hidden rounded-xl border border-border bg-card transition-colors duration-200 hover:border-slate-700/80',
        className
      )}
    >
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-border px-5 py-4">
        <div className="min-w-0">
          <h2 className="font-heading text-base font-semibold tracking-tight text-foreground">
            {title}
          </h2>
          {subtitle && (
            <p className="mt-0.5 text-xs text-muted-foreground">{subtitle}</p>
          )}
        </div>
        {action && <div className="flex items-center gap-2 shrink-0">{action}</div>}
      </div>
      <div className={cn('p-5', contentClassName)}>{children}</div>
    </section>
  );
}
