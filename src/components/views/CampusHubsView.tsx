import { Building2, Clock3, MapPin, Users } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { PageHeader } from '@/src/components/shared/PageHeader';
import { CAMPUS_HUBS } from '@/src/data/campusCareData';
import type { CampusHub } from '@/src/types/campuscare';
import { cn } from 'cn';

interface CampusHubsViewProps {
  onOpenNewIntake: () => void;
}

const HUB_STATE_LABELS: Record<
  CampusHub['operationalState'],
  { label: string; className: string }
> = {
  open: {
    label: 'Accepting Walk-Ins',
    className:
      'text-teal-700 dark:text-teal-300 bg-teal-500/10 border-teal-500/30 dark:border-teal-500/25',
  },
  'high-demand': {
    label: 'High Demand',
    className:
      'text-amber-700 dark:text-amber-300 bg-amber-500/10 border-amber-500/30 dark:border-amber-500/25',
  },
  'after-hours': {
    label: 'After-Hours Unit',
    className:
      'text-sky-700 dark:text-sky-300 bg-sky-500/10 border-sky-500/30 dark:border-sky-500/25',
  },
};

export function CampusHubsView({ onOpenNewIntake }: CampusHubsViewProps) {
  return (
    <div className="space-y-6">
      <PageHeader
        title="Campus Support Hubs"
        description="Monitor physical wellness centers, specialist staffing, and remaining same-day appointment capacity."
        metadata={[
          `${CAMPUS_HUBS.length} Campus Locations`,
          '18 Active Specialists',
        ]}
        actions={
          <Button
            type="button"
            size="sm"
            onClick={onOpenNewIntake}
            className="h-9 bg-teal-500 text-xs font-semibold text-slate-950 hover:bg-teal-400"
          >
            Route New Case
          </Button>
        }
      />

      <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
        {CAMPUS_HUBS.map((hub) => {
          const occupied = hub.totalSlots - hub.openSlots;
          const utilization = Math.round((occupied / hub.totalSlots) * 100);
          const stateMeta = HUB_STATE_LABELS[hub.operationalState];

          return (
            <article
              key={hub.id}
              className="group flex flex-col justify-between gap-5 rounded-xl border border-border bg-card p-6 transition-all duration-200 hover:border-teal-500/40 hover:bg-accent/25 dark:hover:bg-secondary/65"
            >
              <div className="space-y-3">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="flex items-center gap-3">
                    <div className="flex size-10 shrink-0 items-center justify-center rounded-lg border border-teal-500/20 bg-teal-500/10 text-teal-400 transition-colors group-hover:border-teal-400/40">
                      <Building2 className="size-4.5" aria-hidden="true" />
                    </div>
                    <div>
                      <h2 className="font-heading text-base font-semibold text-foreground">
                        {hub.name}
                      </h2>
                      <p className="text-xs text-muted-foreground">
                        {hub.building}
                      </p>
                    </div>
                  </div>

                  <span
                    className={cn(
                      'inline-flex items-center rounded-md border px-2 py-0.5 text-xs font-medium whitespace-nowrap shrink-0',
                      stateMeta.className
                    )}
                  >
                    {stateMeta.label}
                  </span>
                </div>

                <div className="flex flex-wrap items-center gap-2 text-xs text-slate-400">
                  {hub.focusAreas.map((area, index) => (
                    <span
                      key={area}
                      className="inline-flex items-center gap-2"
                    >
                      {index > 0 && (
                        <span aria-hidden="true" className="text-slate-600">
                          ·
                        </span>
                      )}
                      <span>{area}</span>
                    </span>
                  ))}
                </div>
              </div>

              <div className="space-y-2.5 border-y border-border py-4">
                <div className="flex items-center justify-between text-xs">
                  <span className="text-muted-foreground">
                    Daily Appointment Utilization
                  </span>
                  <span className="font-mono font-medium text-foreground tabular-nums">
                    {occupied} / {hub.totalSlots} booked ({utilization}%)
                  </span>
                </div>
                <div className="h-2 w-full overflow-hidden rounded-full bg-secondary">
                  <div
                    className={cn(
                      'h-full rounded-full transition-all duration-300',
                      utilization >= 80 ? 'bg-amber-400' : 'bg-teal-400'
                    )}
                    style={{ width: `${utilization}%` }}
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 gap-2.5 text-xs text-muted-foreground sm:grid-cols-3">
                <div className="flex items-center gap-1.5">
                  <MapPin
                    className="size-3.5 shrink-0 text-teal-400"
                    aria-hidden="true"
                  />
                  <span className="truncate">{hub.zone}</span>
                </div>
                <div className="flex items-center gap-1.5">
                  <Users
                    className="size-3.5 shrink-0 text-teal-400"
                    aria-hidden="true"
                  />
                  <span className="tabular-nums">
                    {hub.activeSpecialists} specialists
                  </span>
                </div>
                <div className="flex items-center gap-1.5">
                  <Clock3
                    className="size-3.5 shrink-0 text-teal-400"
                    aria-hidden="true"
                  />
                  <span className="font-mono tabular-nums">{hub.hours}</span>
                </div>
              </div>
            </article>
          );
        })}
      </div>
    </div>
  );
}
