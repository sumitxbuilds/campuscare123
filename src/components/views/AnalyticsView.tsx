import { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowUpRight,
  Building2,
  CheckCircle2,
  ClipboardPlus,
  Clock,
  Database,
  Filter,
  Info,
  MapPin,
  Repeat,
  Wrench,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { DashboardCharts } from '@/src/components/dashboard/DashboardCharts';
import { DataCard } from '@/src/components/shared/DataCard';
import { EmptyState } from '@/src/components/shared/EmptyState';
import { PageHeader } from '@/src/components/shared/PageHeader';
import { StatCard } from '@/src/components/shared/StatCard';
import {
  computeProblematicBuildings,
  computeRecurringLocations,
  generatePreventiveRecommendations,
  SIMULATED_HISTORICAL_ARCHIVE,
  type PreventiveRecommendation,
} from '@/src/lib/analyticsEngine';
import {
  computeBuildingMetrics,
  computeCategoryMetrics,
  computeDashboardSummary,
  computeResolutionPerformance,
  computeWeeklyTrends,
} from '@/src/lib/dashboardMetrics';
import type { CareCase, CasePriority } from '@/src/types/campuscare';
import { cn } from 'cn';

interface AnalyticsViewProps {
  cases: CareCase[];
  onOpenIssueDetail: (caseId: string) => void;
  onCreatePreventiveWorkOrder: (newCase: CareCase) => void;
}

const DAYS_OF_WEEK: CareCase['dayOfWeek'][] = [
  'Sun',
  'Mon',
  'Tue',
  'Wed',
  'Thu',
  'Fri',
  'Sat',
];

function mapUrgencyToPriority(
  urgency: PreventiveRecommendation['urgencyLabel']
): CasePriority {
  if (urgency === 'High Focus') return 'high';
  if (urgency === 'Scheduled PM') return 'standard';
  return 'low';
}

function buildPreventiveWorkOrder(rec: PreventiveRecommendation): CareCase {
  const now = new Date();
  const timeLabel = now.toLocaleTimeString([], {
    hour: 'numeric',
    minute: '2-digit',
  });
  const nowLabel = `Today · ${timeLabel}`;
  const randomSuffix = Math.floor(100 + Math.random() * 900);
  const id = `PM-${String(now.getTime()).slice(-4)}${randomSuffix}`;
  const title = `PM: ${rec.title}`;

  return {
    id,
    title,
    description: `${rec.recommendedAction} Triggered from historical pattern: ${rec.observedPattern} (References: ${rec.linkedCaseIds.join(', ')}).`,
    studentAlias: 'Facility PM Program',
    studentYear: 'Preventive Operations',
    reporter: 'Analytics Historical Audit',
    campusZone: rec.building,
    locationDetail: rec.location,
    category: rec.category,
    priority: mapUrgencyToPriority(rec.urgencyLabel),
    status: 'reported',
    assignedStaff: 'Unassigned',
    assignedSpecialist: rec.recommendedOwner,
    summary: `Preventive maintenance work order (${rec.suggestedCadence}): ${rec.recommendedAction}`,
    submittedAt: nowLabel,
    dayOfWeek: DAYS_OF_WEEK[now.getDay()] ?? 'Sun',
    ageHours: 0,
    responseMinutes: 30,
    analysisSource: 'manual',
    statusTimeline: [
      {
        status: 'reported',
        label: 'Reported',
        timestamp: nowLabel,
        actor: 'Historical Pattern Audit',
        actorRole: 'System',
        note: `Created preventive work order from ${rec.historicalReportCount} observed historical reports (${rec.linkedCaseIds.join(', ')}).`,
      },
    ],
    progressNotes: [
      {
        id: `PN-${now.getTime()}`,
        author: 'CampusCare Analytics',
        authorRole: 'Administrator',
        note: `Recommended cadence: ${rec.suggestedCadence}. Suggested assignee: ${rec.recommendedOwner}.`,
        timestamp: nowLabel,
        statusAtTime: 'reported',
      },
    ],
    timestamps: {
      reportedAt: nowLabel,
      updatedAt: nowLabel,
    },
  };
}

export function AnalyticsView({
  cases,
  onOpenIssueDetail,
  onCreatePreventiveWorkOrder,
}: AnalyticsViewProps) {
  const [includeSimulatedArchive, setIncludeSimulatedArchive] = useState(true);
  const [selectedCategory, setSelectedCategory] = useState('all');
  const [selectedBuilding, setSelectedBuilding] = useState('all');
  const [queuedMap, setQueuedMap] = useState<Record<string, string>>({});

  const summary = useMemo(() => computeDashboardSummary(cases), [cases]);
  const categoryData = useMemo(() => computeCategoryMetrics(cases), [cases]);
  const buildingData = useMemo(() => computeBuildingMetrics(cases), [cases]);
  const weeklyTrends = useMemo(() => computeWeeklyTrends(cases), [cases]);
  const resolutionPerformance = useMemo(
    () => computeResolutionPerformance(cases),
    [cases]
  );

  const problematicBuildings = useMemo(
    () => computeProblematicBuildings(cases, includeSimulatedArchive),
    [cases, includeSimulatedArchive]
  );

  const allRecurringLocations = useMemo(
    () => computeRecurringLocations(cases, includeSimulatedArchive),
    [cases, includeSimulatedArchive]
  );

  const allRecommendations = useMemo(
    () => generatePreventiveRecommendations(cases, includeSimulatedArchive),
    [cases, includeSimulatedArchive]
  );

  const filteredRecurringLocations = useMemo(() => {
    return allRecurringLocations.filter((spot) => {
      if (selectedBuilding !== 'all' && spot.building !== selectedBuilding) {
        return false;
      }
      if (selectedCategory !== 'all' && spot.category !== selectedCategory) {
        return false;
      }
      return true;
    });
  }, [allRecurringLocations, selectedBuilding, selectedCategory]);

  const filteredRecommendations = useMemo(() => {
    return allRecommendations.filter((rec) => {
      if (selectedBuilding !== 'all' && rec.building !== selectedBuilding) {
        return false;
      }
      if (selectedCategory !== 'all' && rec.category !== selectedCategory) {
        return false;
      }
      return true;
    });
  }, [allRecommendations, selectedBuilding, selectedCategory]);

  const totalAnalyzedCount =
    cases.length +
    (includeSimulatedArchive ? SIMULATED_HISTORICAL_ARCHIVE.length : 0);

  const topBuilding = problematicBuildings[0];
  const totalCorroborations = allRecurringLocations.reduce(
    (sum, item) => sum + item.evidenceCount,
    0
  );

  const handleQueueWorkOrder = (rec: PreventiveRecommendation) => {
    const existing = cases.find(
      (c) => c.title === `PM: ${rec.title}` && c.status !== 'resolved'
    );
    if (existing) {
      setQueuedMap((prev) => ({ ...prev, [rec.id]: existing.id }));
      return;
    }
    const created = buildPreventiveWorkOrder(rec);
    onCreatePreventiveWorkOrder(created);
    setQueuedMap((prev) => ({ ...prev, [rec.id]: created.id }));
  };

  const hasActiveFilters =
    selectedBuilding !== 'all' || selectedCategory !== 'all';

  return (
    <div className="space-y-6">
      <PageHeader
        title="Recurring Maintenance & Facility Analytics"
        description="Identify problematic campus buildings, repeat incident locations, category volume, and SLA turnaround using observed historical reports."
        metadata={[
          includeSimulatedArchive
            ? 'Scope: Live Session + Simulated 30-Day Archive'
            : 'Scope: Live Session Reports Only',
          `${totalAnalyzedCount} Analyzed Records`,
          'Observed Historical Patterns (Non-Predictive)',
        ]}
        actions={
          <div className="inline-flex items-center rounded-lg border border-border bg-card p-1">
            <button
              type="button"
              onClick={() => setIncludeSimulatedArchive(true)}
              className={cn(
                'rounded-md px-3 py-1.5 text-xs font-medium transition-colors',
                includeSimulatedArchive
                  ? 'bg-teal-500/15 text-teal-600 dark:text-teal-300'
                  : 'text-muted-foreground hover:text-foreground'
              )}
            >
              Live + Simulated Archive
            </button>
            <button
              type="button"
              onClick={() => setIncludeSimulatedArchive(false)}
              className={cn(
                'rounded-md px-3 py-1.5 text-xs font-medium transition-colors',
                !includeSimulatedArchive
                  ? 'bg-teal-500/15 text-teal-600 dark:text-teal-300'
                  : 'text-muted-foreground hover:text-foreground'
              )}
            >
              Live Session Only
            </button>
          </div>
        }
      />

      {/* Simulated Data & Non-Predictive Disclosure */}
      <div className="flex flex-col gap-3 rounded-xl border border-amber-500/30 bg-amber-500/[0.06] px-4 py-3.5 sm:flex-row sm:items-start sm:justify-between">
        <div className="flex items-start gap-3">
          <Info
            className="mt-0.5 size-4 shrink-0 text-amber-600 dark:text-amber-300"
            aria-hidden="true"
          />
          <div className="space-y-1 text-xs leading-relaxed">
            <p className="font-medium text-foreground">
              Simulated Demo Data &amp; Historical Pattern Notice
            </p>
            <p className="text-muted-foreground">
              {includeSimulatedArchive ? (
                <>
                  Building hotspots, recurring locations, and weekly chart
                  baselines combine{' '}
                  <span className="font-medium text-foreground">
                    {cases.length} live session reports
                  </span>{' '}
                  with{' '}
                  <span className="font-medium text-foreground">
                    {SIMULATED_HISTORICAL_ARCHIVE.length} clearly labeled
                    simulated 30-day archive records (HIST-*)
                  </span>{' '}
                  and a simulated 7-day baseline.
                </>
              ) : (
                <>
                  Showing{' '}
                  <span className="font-medium text-foreground">
                    {cases.length} live session reports
                  </span>{' '}
                  (including initial demo seed cases). Weekly trend and SLA
                  charts below still incorporate a simulated 7-day rolling
                  baseline.
                </>
              )}{' '}
              Recommendations reflect{' '}
              <span className="font-medium text-foreground">
                observed historical frequency and turnaround times
              </span>{' '}
              only and do not claim to predict future equipment failures.
            </p>
          </div>
        </div>
        {hasActiveFilters && (
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => {
              setSelectedBuilding('all');
              setSelectedCategory('all');
            }}
            className="shrink-0 self-start text-xs"
          >
            <Filter className="mr-1.5 size-3.5" aria-hidden="true" />
            Clear Filters
          </Button>
        )}
      </div>

      {/* Top KPI Summary Row */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          label="Analyzed Maintenance Records"
          value={totalAnalyzedCount}
          delta={
            includeSimulatedArchive
              ? `${cases.length} live · ${SIMULATED_HISTORICAL_ARCHIVE.length} simulated`
              : `${cases.length} live only`
          }
          trend="neutral"
          context="Combined tickets evaluated for recurrence"
          icon={Database}
        />
        <StatCard
          label="Most Reported Building"
          value={topBuilding ? topBuilding.building.split(' ')[0] : '—'}
          delta={
            topBuilding
              ? `${topBuilding.totalReports} reports · ${topBuilding.activeBacklog} open`
              : undefined
          }
          trend={
            topBuilding && topBuilding.recurrenceDensity === 'High'
              ? 'down'
              : 'neutral'
          }
          context={
            topBuilding
              ? `${topBuilding.building} (${topBuilding.topCategory})`
              : 'No building records in scope'
          }
          icon={Building2}
          onClick={() => {
            if (topBuilding) {
              setSelectedBuilding((prev) =>
                prev === topBuilding.building ? 'all' : topBuilding.building
              );
            }
          }}
        />
        <StatCard
          label="Recurring Location Hotspots"
          value={allRecurringLocations.length}
          delta={`${totalCorroborations} corroborating links`}
          trend={allRecurringLocations.length > 0 ? 'down' : 'up'}
          context="Zones with 2+ historical tickets or corroborations"
          icon={Repeat}
        />
        <StatCard
          label="Mean Resolution Time"
          value={summary.avgResolutionFormatted}
          delta={`${summary.resolutionRatePercent}% closed`}
          trend={summary.avgResolutionMinutes <= 75 ? 'up' : 'down'}
          context="Live resolved cases against 75m campus SLA"
          icon={Clock}
        />
      </div>

      {/* Problematic Buildings Table */}
      <DataCard
        title="Problematic Campus Buildings"
        subtitle={
          includeSimulatedArchive
            ? 'Ranked by combined volume (live session reports + simulated 30-day archive). Click any row to filter charts and hotspots.'
            : 'Ranked strictly by live session reports. Click any row to filter charts and hotspots.'
        }
        action={
          selectedBuilding !== 'all' ? (
            <button
              type="button"
              onClick={() => setSelectedBuilding('all')}
              className="text-xs font-medium text-teal-600 hover:text-teal-500 dark:text-teal-400 dark:hover:text-teal-300"
            >
              Showing {selectedBuilding} · Reset
            </button>
          ) : (
            <span className="text-xs text-muted-foreground tabular-nums">
              {problematicBuildings.length} buildings tracked
            </span>
          )
        }
        contentClassName="p-0"
      >
        <div className="overflow-x-auto">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead className="pl-5">Building</TableHead>
                <TableHead>Reports (Live / Sim)</TableHead>
                <TableHead>Active Backlog</TableHead>
                <TableHead>Primary Category</TableHead>
                <TableHead>Avg Resolution</TableHead>
                <TableHead>Avg Priority</TableHead>
                <TableHead className="pr-5 text-right">
                  Recurrence Density
                </TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {problematicBuildings.map((item) => {
                const isSelected = selectedBuilding === item.building;
                return (
                  <TableRow
                    key={item.building}
                    onClick={() =>
                      setSelectedBuilding((prev) =>
                        prev === item.building ? 'all' : item.building
                      )
                    }
                    className={cn(
                      'cursor-pointer transition-colors',
                      isSelected
                        ? 'bg-teal-500/[0.08] hover:bg-teal-500/[0.12]'
                        : 'hover:bg-muted/40'
                    )}
                  >
                    <TableCell className="pl-5 font-medium text-foreground">
                      <div className="flex items-center gap-2">
                        <Building2
                          className={cn(
                            'size-4 shrink-0',
                            isSelected
                              ? 'text-teal-500'
                              : 'text-muted-foreground'
                          )}
                          aria-hidden="true"
                        />
                        <span>{item.building}</span>
                      </div>
                    </TableCell>
                    <TableCell className="tabular-nums">
                      <span className="font-mono font-semibold text-foreground">
                        {item.totalReports}
                      </span>{' '}
                      <span className="text-xs text-muted-foreground">
                        ({item.liveReports} live
                        {includeSimulatedArchive
                          ? ` / ${item.simulatedArchiveReports} sim`
                          : ''}
                        )
                      </span>
                    </TableCell>
                    <TableCell className="tabular-nums">
                      <span
                        className={cn(
                          'font-mono text-xs font-medium',
                          item.activeBacklog >= 2
                            ? 'text-amber-600 dark:text-amber-300'
                            : 'text-muted-foreground'
                        )}
                      >
                        {item.activeBacklog} open
                      </span>
                    </TableCell>
                    <TableCell className="text-xs text-muted-foreground">
                      {item.topCategory}
                    </TableCell>
                    <TableCell className="font-mono text-xs tabular-nums text-foreground">
                      {item.avgResolutionMinutes}m
                    </TableCell>
                    <TableCell className="font-mono text-xs tabular-nums text-foreground">
                      {item.avgPriorityScore}/100
                    </TableCell>
                    <TableCell className="pr-5 text-right">
                      <span
                        className={cn(
                          'inline-flex items-center rounded-md border px-2 py-0.5 text-[11px] font-medium',
                          item.recurrenceDensity === 'High' &&
                            'border-rose-500/30 bg-rose-500/10 text-rose-600 dark:text-rose-300',
                          item.recurrenceDensity === 'Elevated' &&
                            'border-amber-500/30 bg-amber-500/10 text-amber-600 dark:text-amber-300',
                          item.recurrenceDensity === 'Moderate' &&
                            'border-border bg-muted/40 text-muted-foreground'
                        )}
                      >
                        {item.recurrenceDensity}
                      </span>
                    </TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        </div>
      </DataCard>

      {/* Interactive Recharts Section */}
      <div className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2 px-0.5">
          <div>
            <h2 className="font-heading text-base font-semibold tracking-tight text-foreground">
              Category Distribution, Weekly Trends &amp; SLA Performance
            </h2>
            <p className="text-xs text-muted-foreground">
              Category and building charts reflect live session records; weekly
              intake and resolution charts blend live reports with a{' '}
              <span className="font-medium text-foreground">
                simulated 7-day rolling baseline
              </span>
              .
            </p>
          </div>
          {hasActiveFilters && (
            <button
              type="button"
              onClick={() => {
                setSelectedCategory('all');
                setSelectedBuilding('all');
              }}
              className="text-xs font-medium text-teal-600 hover:text-teal-500 dark:text-teal-400"
            >
              Reset Chart Filters
            </button>
          )}
        </div>

        <DashboardCharts
          categoryData={categoryData}
          buildingData={buildingData}
          weeklyTrends={weeklyTrends}
          resolutionPerformance={resolutionPerformance}
          selectedCategory={selectedCategory}
          onSelectCategory={setSelectedCategory}
          selectedBuilding={selectedBuilding}
          onSelectBuilding={setSelectedBuilding}
        />
      </div>

      {/* Frequent Issue Categories Grid */}
      <DataCard
        title="Frequent Issue Categories & Turnaround"
        subtitle="Live report distribution, open backlog share, and average resolution turnaround by support category"
        action={
          selectedCategory !== 'all' ? (
            <button
              type="button"
              onClick={() => setSelectedCategory('all')}
              className="text-xs font-medium text-teal-600 hover:text-teal-500 dark:text-teal-400"
            >
              Filter: {selectedCategory} · Clear
            </button>
          ) : undefined
        }
      >
        <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 lg:grid-cols-3">
          {categoryData.map((item) => {
            const share =
              cases.length > 0
                ? Math.round((item.total / cases.length) * 100)
                : 0;
            const isSelected = selectedCategory === item.category;

            return (
              <button
                key={item.category}
                type="button"
                onClick={() =>
                  setSelectedCategory((prev) =>
                    prev === item.category ? 'all' : item.category
                  )
                }
                className={cn(
                  'space-y-2.5 rounded-lg border p-4 text-left transition-colors',
                  isSelected
                    ? 'border-teal-500/50 bg-teal-500/[0.08]'
                    : 'border-border bg-background/50 hover:border-teal-500/30 hover:bg-muted/30'
                )}
              >
                <div className="flex items-center justify-between gap-2 text-xs">
                  <span className="font-medium text-foreground">
                    {item.category}
                  </span>
                  <span className="font-mono text-teal-600 dark:text-teal-300 tabular-nums">
                    {item.avgResolutionMin}m avg
                  </span>
                </div>
                <div className="h-1.5 w-full overflow-hidden rounded-full bg-muted">
                  <div
                    className="h-full rounded-full bg-teal-500 transition-all"
                    style={{ width: `${Math.max(8, share)}%` }}
                  />
                </div>
                <div className="flex items-center justify-between text-[11px] text-muted-foreground tabular-nums">
                  <span>{item.active} active</span>
                  <span>{item.resolved} resolved</span>
                  <span>
                    {item.total} total ({share}%)
                  </span>
                </div>
              </button>
            );
          })}
        </div>
      </DataCard>

      {/* Recurring Locations & Preventive Recommendations */}
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
        {/* Recurring Locations */}
        <DataCard
          title="Recurring Location Hotspots"
          subtitle="Zones with multiple tickets or student corroboration submissions"
          className="xl:col-span-5"
          action={
            <span className="text-xs text-muted-foreground tabular-nums">
              {filteredRecurringLocations.length} hotspot
              {filteredRecurringLocations.length === 1 ? '' : 's'}
            </span>
          }
        >
          {filteredRecurringLocations.length === 0 ? (
            <EmptyState
              icon={MapPin}
              title="No recurring locations match filter"
              description={
                includeSimulatedArchive
                  ? 'Clear building or category filters to inspect all recurring zones.'
                  : 'Enable the simulated 30-day archive or submit corroborating reports to surface repeat hotspots.'
              }
              actionLabel={
                hasActiveFilters ? 'Clear Filters' : 'Include Simulated Archive'
              }
              onAction={() => {
                if (hasActiveFilters) {
                  setSelectedBuilding('all');
                  setSelectedCategory('all');
                } else {
                  setIncludeSimulatedArchive(true);
                }
              }}
            />
          ) : (
            <div className="space-y-3">
              {filteredRecurringLocations.map((spot) => (
                <div
                  key={spot.key}
                  className="space-y-2.5 rounded-lg border border-border bg-background/50 p-4"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0 space-y-0.5">
                      <div className="flex items-center gap-1.5 text-sm font-medium text-foreground">
                        <MapPin
                          className="size-3.5 shrink-0 text-teal-500"
                          aria-hidden="true"
                        />
                        <span className="truncate">{spot.location}</span>
                      </div>
                      <p className="text-xs text-muted-foreground">
                        {spot.building} · {spot.category}
                      </p>
                    </div>
                    <span
                      className={cn(
                        'shrink-0 rounded-md border px-2 py-0.5 text-[11px] font-medium',
                        spot.sourceLabel === 'Live Session Reports'
                          ? 'border-teal-500/30 bg-teal-500/10 text-teal-600 dark:text-teal-300'
                          : spot.sourceLabel === 'Live + Simulated Archive'
                            ? 'border-sky-500/30 bg-sky-500/10 text-sky-600 dark:text-sky-300'
                            : 'border-amber-500/30 bg-amber-500/10 text-amber-600 dark:text-amber-300'
                      )}
                    >
                      {spot.sourceLabel}
                    </span>
                  </div>

                  <p className="text-xs leading-relaxed text-muted-foreground">
                    {spot.latestSummary}
                  </p>

                  <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border/70 pt-2.5">
                    <div className="flex flex-wrap items-center gap-3 text-[11px] text-muted-foreground tabular-nums">
                      <span className="font-medium text-foreground">
                        {spot.reportCount} report
                        {spot.reportCount === 1 ? '' : 's'}
                      </span>
                      {spot.evidenceCount > 0 && (
                        <span>+{spot.evidenceCount} corroborations</span>
                      )}
                      <span>{spot.avgResolutionMinutes}m avg</span>
                      {spot.activeCount > 0 && (
                        <span className="text-amber-600 dark:text-amber-300">
                          {spot.activeCount} open
                        </span>
                      )}
                    </div>

                    {spot.linkedLiveCaseId ? (
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={() =>
                          onOpenIssueDetail(spot.linkedLiveCaseId!)
                        }
                        className="h-7 px-2.5 text-xs"
                      >
                        Open Issue Details
                        <ArrowUpRight
                          className="ml-1 size-3.5"
                          aria-hidden="true"
                        />
                      </Button>
                    ) : (
                      <span className="text-[11px] text-muted-foreground">
                        Simulated Archive Only
                      </span>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </DataCard>

        {/* Preventive Maintenance Recommendations */}
        <DataCard
          title="Historical Preventive Maintenance Recommendations"
          subtitle="Deterministic maintenance actions generated from observed repeat reports and turnaround times (not future failure predictions)"
          className="xl:col-span-7"
          action={
            <span className="text-xs text-muted-foreground tabular-nums">
              {filteredRecommendations.length} recommendation
              {filteredRecommendations.length === 1 ? '' : 's'}
            </span>
          }
        >
          {filteredRecommendations.length === 0 ? (
            <EmptyState
              icon={Wrench}
              title="No preventive actions for current filter"
              description="Adjust building/category filters or enable the simulated 30-day archive to inspect historical preventive maintenance recommendations."
              actionLabel="Show All Recommendations"
              onAction={() => {
                setSelectedBuilding('all');
                setSelectedCategory('all');
                setIncludeSimulatedArchive(true);
              }}
            />
          ) : (
            <div className="space-y-4">
              {filteredRecommendations.map((rec) => {
                const matchedWorkOrder =
                  cases.find((c) => c.id === queuedMap[rec.id]) ??
                  cases.find((c) => c.title === `PM: ${rec.title}`);

                return (
                  <div
                    key={rec.id}
                    className="space-y-3 rounded-lg border border-border bg-background/50 p-4"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div className="space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span
                            className={cn(
                              'inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-[11px] font-medium',
                              rec.urgencyLabel === 'High Focus' &&
                                'border-rose-500/30 bg-rose-500/10 text-rose-600 dark:text-rose-300',
                              rec.urgencyLabel === 'Scheduled PM' &&
                                'border-amber-500/30 bg-amber-500/10 text-amber-600 dark:text-amber-300',
                              rec.urgencyLabel === 'Routine Check' &&
                                'border-teal-500/30 bg-teal-500/10 text-teal-600 dark:text-teal-300'
                            )}
                          >
                            {rec.urgencyLabel === 'High Focus' && (
                              <AlertTriangle
                                className="size-3"
                                aria-hidden="true"
                              />
                            )}
                            {rec.urgencyLabel}
                          </span>
                          <span className="text-xs text-muted-foreground">
                            {rec.building} · {rec.location}
                          </span>
                        </div>
                        <h3 className="font-heading text-sm font-semibold text-foreground">
                          {rec.title}
                        </h3>
                      </div>

                      <span className="font-mono text-xs text-muted-foreground tabular-nums">
                        {rec.historicalReportCount} historical ·{' '}
                        {rec.avgTurnaroundMinutes}m avg
                      </span>
                    </div>

                    <div className="grid grid-cols-1 gap-2.5 rounded-md border border-border/80 bg-card/60 p-3 text-xs sm:grid-cols-2">
                      <div className="space-y-1">
                        <span className="font-medium text-foreground">
                          Observed Historical Pattern
                        </span>
                        <p className="leading-relaxed text-muted-foreground">
                          {rec.observedPattern}
                        </p>
                        <p className="font-mono text-[11px] text-muted-foreground/90">
                          Records: {rec.linkedCaseIds.join(', ')}
                        </p>
                      </div>
                      <div className="space-y-1">
                        <span className="font-medium text-foreground">
                          Recommended Preventive Action
                        </span>
                        <p className="leading-relaxed text-muted-foreground">
                          {rec.recommendedAction}
                        </p>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-muted-foreground">
                        <span>
                          Cadence:{' '}
                          <strong className="font-medium text-foreground">
                            {rec.suggestedCadence}
                          </strong>
                        </span>
                        <span>
                          Suggested Owner:{' '}
                          <strong className="font-medium text-foreground">
                            {rec.recommendedOwner}
                          </strong>
                        </span>
                      </div>

                      {matchedWorkOrder ? (
                        <div className="flex items-center gap-2">
                          <span className="inline-flex items-center gap-1 text-xs font-medium text-teal-600 dark:text-teal-300">
                            <CheckCircle2
                              className="size-3.5"
                              aria-hidden="true"
                            />
                            Work Order {matchedWorkOrder.id} Queued
                          </span>
                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            onClick={() =>
                              onOpenIssueDetail(matchedWorkOrder.id)
                            }
                            className="h-8 text-xs"
                          >
                            View Ticket
                            <ArrowUpRight
                              className="ml-1 size-3.5"
                              aria-hidden="true"
                            />
                          </Button>
                        </div>
                      ) : (
                        <Button
                          type="button"
                          size="sm"
                          onClick={() => handleQueueWorkOrder(rec)}
                          className="h-8 bg-teal-600 text-xs text-white hover:bg-teal-500 dark:bg-teal-500 dark:text-slate-950 dark:hover:bg-teal-400"
                        >
                          <ClipboardPlus
                            className="mr-1.5 size-3.5"
                            aria-hidden="true"
                          />
                          Create Preventive Work Order
                        </Button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </DataCard>
      </div>
    </div>
  );
}
