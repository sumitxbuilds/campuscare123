import type { ReactNode } from 'react';

interface PageHeaderProps {
  title: string;
  description: string;
  metadata?: string[];
  actions?: ReactNode;
}

export function PageHeader({
  title,
  description,
  metadata,
  actions,
}: PageHeaderProps) {
  return (
    <div className="flex flex-col justify-between gap-4 border-b border-border pb-6 sm:flex-row sm:items-end">
      <div className="min-w-0 space-y-1.5">
        <h1 className="font-heading text-2xl font-semibold tracking-tight text-foreground sm:text-[1.75rem] text-balance">
          {title}
        </h1>
        <p className="max-w-2xl text-sm text-muted-foreground leading-relaxed">
          {description}
        </p>
        {metadata && metadata.length > 0 && (
          <div className="flex flex-wrap items-center gap-2 pt-1 text-xs text-slate-400 tabular-nums">
            {metadata.map((item, idx) => (
              <span key={item} className="inline-flex items-center gap-2">
                {idx > 0 && (
                  <span aria-hidden="true" className="text-slate-600">
                    ·
                  </span>
                )}
                <span>{item}</span>
              </span>
            ))}
          </div>
        )}
      </div>
      {actions && (
        <div className="flex items-center gap-2.5 shrink-0">{actions}</div>
      )}
    </div>
  );
}
