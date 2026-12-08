import { useState } from 'react';
import {
  Activity,
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  Clock3,
  Inbox,
  Paperclip,
  Plus,
  ShieldCheck,
  Timer,
  Wrench,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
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
import {
  FilterToolbar,
  type FilterTabOption,
} from '@/src/components/shared/FilterToolbar';
import { PageHeader } from '@/src/components/shared/PageHeader';
import { StatCard } from '@/src/components/shared/StatCard';
import {
  PriorityIndicator,
  StatusIndicator,
} from '@/src/components/shared/StatusIndicator';
import {
  computeBuildingMetrics,
  computeCategoryMetrics,
  computeDashboardSummary,
  computeResolutionPerformance,
  computeWeeklyTrends,
} from '@/src/lib/dashboardMetrics';
import { calculatePriorityScore } from '@/src/lib/priorityEngine';
import type {
  CareCase,
  CaseStatus,
  NavSectionId,
} from '@/src/types/campuscare';

interface OverviewViewProps {
  cases: CareCase[];
  searchQuery: string;
  onSearchChange: (value: string) => void;
  onSelectCase: (careCase: CareCase) => void;
  onUpdateStatus: (caseId: string, nextStatus: CaseStatus) => void;
  onNavigate: (section: NavSectionId) => void;
  onOpenNewIntake: () => void;
}

type OverviewStatusFilter = 'all' | 'pending' | 'in-progress' | 'resolved';

export function OverviewView({
  cases,
  searchQuery,
  onSearchChange,
  onSelectCase,
  onUpdateStatus,
  onNavigate,
  onOpenNewIntake,
}: OverviewViewProps) {
  const [statusFilter, setStatusFilter] =
    useState<OverviewStatusFilter>('all');
  const [priorityFilter, setPriorityFilter] = useState<string>('all');
  const [categoryFilter, setCategoryFilter] = useState<string>('all');
  const [buildingFilter, setBuildingFilter] = useState<string>('all');

  const summary = computeDashboardSummary(cases);
  const categoryData = computeCategoryMetrics(cases);
  const buildingData = computeBuildingMetrics(cases);
  const weeklyTrends = computeWeeklyTrends(cases);
  const resolutionPerformance = computeResolutionPerformance(cases);

  const statusTabs: FilterTabOption<OverviewStatusFilter>[] = [
    { value: 'all', label: 'All Reports', count: summary.totalIssues },
    { value: 'pending', label: 'Pending', count: summary.pendingIssues },
    {
      value: 'in-progress',
      label: 'In Progress',
      count: summary.inProgressIssues,
    },
    { value: 'resolved', label: 'Resolved', count: summary.resolvedIssues },
  ];

  const normalizedQuery = searchQuery.trim().toLowerCase();
  const filteredCases = cases.filter((item) => {
    const matchesStatus =
      statusFilter === 'all' ||
      (statusFilter === 'pending' &&
        (item.status === 'reported' || item.status === 'verified')) ||
      (statusFilter === 'in-progress' &&
        (item.status === 'assigned' || item.status === 'in-progress')) ||
      (statusFilter === 'resolved' && item.status === 'resolved');

    const breakdown = calculatePriorityScore(item, cases);
    const effectivePriority =
      item.priorityOverride?.priority ??
      (breakdown.tier === 'Critical' ? 'urgent' : item.priority);
    const matchesPriority =
      priorityFilter === 'all' || effectivePriority === priorityFilter;

    const matchesCategory =
      categoryFilter === 'all' || item.category === categoryFilter;

    const normalizedZone = item.campusZone.split('·')[0].trim();
    const matchesBuilding =
      buildingFilter === 'all' || normalizedZone === buildingFilter;

    const matchesQuery =
      !normalizedQuery ||
      item.id.toLowerCase().includes(normalizedQuery) ||
      item.studentAlias.toLowerCase().includes(normalizedQuery) ||
      item.campusZone.toLowerCase().includes(normalizedQuery) ||
      item.category.toLowerCase().includes(normalizedQuery) ||
      item.assignedSpecialist.toLowerCase().includes(normalizedQuery) ||
      item.summary.toLowerCase().includes(normalizedQuery);

    return (
      matchesStatus &&
      matchesPriority &&
      matchesCategory &&
      matchesBuilding &&
      matchesQuery
    );
  });

  const hasActiveFilters =
    statusFilter !== 'all' ||
    priorityFilter !== 'all' ||
    categoryFilter !== 'all' ||
    buildingFilter !== 'all' ||
    normalizedQuery.length > 0;

  const handleResetFilters = () => {
    setStatusFilter('all');
    setPriorityFilter('all');
    setCategoryFilter('all');
    setBuildingFilter('all');
    onSearchChange('');
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="CampusCare Operations Dashboard"
        description="Monitor live campus issues, building workload, weekly resolution trends, and report status transitions in real time."
        metadata={[
          `${summary.totalIssues} Total Issues`,
          `${summary.resolutionRatePercent}% Resolution Rate`,
          `${buildingData.length} Campus Zones Monitored`,
        ]}
        actions={
          <>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => onNavigate('issues')}
              className="h-9 border-border bg-card text-xs hover:border-teal-500/40 hover:bg-secondary/80 hover:text-teal-600 dark:hover:text-teal-300"
            >
              Issue Tracker
            </Button>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => onNavigate('triage')}
              className="h-9 border-border bg-card text-xs hover:border-teal-500/40 hover:bg-secondary/80 hover:text-teal-600 dark:hover:text-teal-300"
            >
              AI Sentiment Triage
            </Button>
            <Button
              type="button"
              size="sm"
              onClick={onOpenNewIntake}
              className="h-9 gap-1.5 bg-teal-500 text-xs font-semibold text-slate-950 hover:bg-teal-400"
            >
              <Plus className="size-3.5" aria-hidden="true" />
              <span>Report Issue</span>
            </Button>
          </>
        }
      />

      {/* 6 Dynamic KPI Cards */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 md:grid-cols-3 xl:grid-cols-6">
        <StatCard
          label="Total Issues"
          value={summary.totalIssues}
          delta={`${summary.resolutionRatePercent}% closed`}
          trend="up"
          context="All logged campus reports"
          icon={Activity}
          onClick={() => setStatusFilter('all')}
        />
        <StatCard
          label="Pending Issues"
          value={summary.pendingIssues}
          delta="Awaiting triage"
          trend={summary.pendingIssues > 2 ? 'down' : 'neutral'}
          context="Unassigned or queued reports"
          icon={Clock3}
          onClick={() => setStatusFilter('pending')}
        />
        <StatCard
          label="In-Progress Issues"
          value={summary.inProgressIssues}
          delta="Active dispatch"
          trend="neutral"
          context="Under review or scheduled"
          icon={Wrench}
          onClick={() => setStatusFilter('in-progress')}
        />
        <StatCard
          label="Resolved Issues"
          value={summary.resolvedIssues}
          delta="Verified closed"
          trend="up"
          context="Completed care & repairs"
          icon={CheckCircle2}
          onClick={() => setStatusFilter('resolved')}
        />
        <StatCard
          label="Avg Resolution Time"
          value={summary.avgResolutionFormatted}
          delta="75m SLA target"
          trend={summary.avgResolutionMinutes <= 75 ? 'up' : 'down'}
          context="Mean time to close reports"
          icon={Timer}
        />
        <StatCard
          label="Critical Issues"
          value={summary.criticalIssues}
          delta={`${summary.activeCriticalIssues} active`}
          trend={summary.activeCriticalIssues > 0 ? 'down' : 'up'}
          context="Urgent safety & wellness tier"
          icon={AlertTriangle}
          onClick={() => {
            setStatusFilter('all');
            setPriorityFilter('urgent');
          }}
        />
      </div>

      {/* 4 Interactive Recharts Graphs */}
      <DashboardCharts
        categoryData={categoryData}
        buildingData={buildingData}
        weeklyTrends={weeklyTrends}
        resolutionPerformance={resolutionPerformance}
        selectedCategory={categoryFilter}
        onSelectCategory={setCategoryFilter}
        selectedBuilding={buildingFilter}
        onSelectBuilding={setBuildingFilter}
      />

      {/* Recent Reports Section with Search, Filters, Priority Badges & Live Status Controls */}
      <div className="space-y-4">
        <FilterToolbar
          searchQuery={searchQuery}
          onSearchChange={onSearchChange}
          searchPlaceholder="Search reports, buildings, categories, or assignees..."
          tabs={statusTabs}
          activeTab={statusFilter}
          onTabChange={setStatusFilter}
          priorityFilter={priorityFilter}
          onPriorityChange={setPriorityFilter}
          hasActiveFilters={hasActiveFilters}
          onReset={handleResetFilters}
        />

        <DataCard
          title="Recent Campus Reports"
          subtitle={`Showing ${filteredCases.length} of ${cases.length} reports · Click any report to inspect its 0–100 priority breakdown or apply an admin override`}
          action={
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => onNavigate('triage')}
              className="gap-1 text-xs text-teal-600 dark:text-teal-400 hover:bg-teal-500/10 hover:text-teal-700 dark:hover:text-teal-300"
            >
              <span>AI Triage Queue</span>
              <ArrowRight className="size-3.5" aria-hidden="true" />
            </Button>
          }
          contentClassName="p-0"
        >
          {filteredCases.length === 0 ? (
            <div className="p-6">
              <EmptyState
                icon={Inbox}
                title="No reports match the active filters"
                description="Reset your search query, status tab, or chart filter to view all campus reports."
                actionLabel="Reset all filters"
                onAction={handleResetFilters}
              />
            </div>
          ) : (
            <div className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow className="border-border hover:bg-transparent">
                    <TableHead className="w-[96px] pl-5 text-xs font-medium text-muted-foreground">
                      Report ID
                    </TableHead>
                    <TableHead className="text-xs font-medium text-muted-foreground">
                      Issue &amp; Building
                    </TableHead>
                    <TableHead className="text-xs font-medium text-muted-foreground">
                      Category
                    </TableHead>
                    <TableHead className="text-xs font-medium text-muted-foreground">
                      Priority
                    </TableHead>
                    <TableHead className="text-xs font-medium text-muted-foreground">
                      Priority Score
                    </TableHead>
                    <TableHead className="text-xs font-medium text-muted-foreground">
                      Status
                    </TableHead>
                    <TableHead className="w-[155px] text-xs font-medium text-muted-foreground">
                      Update Status
                    </TableHead>
                    <TableHead className="pr-5 text-right text-xs font-medium text-muted-foreground">
                      Submitted
                    </TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {filteredCases.map((item) => {
                    const breakdown = calculatePriorityScore(item, cases);
                    const effectivePriority =
                      item.priorityOverride?.priority ??
                      (breakdown.tier === 'Critical' ? 'urgent' : item.priority);
                    const evidenceCount = item.supportingEvidence?.length ?? 0;

                    return (
                      <TableRow
                        key={item.id}
                        onClick={() => onSelectCase(item)}
                        className="cursor-pointer border-border transition-colors duration-150 hover:bg-teal-500/[0.06]"
                      >
                        <TableCell className="pl-5 font-mono text-xs font-medium text-teal-700 dark:text-teal-300 tabular-nums">
                          {item.id}
                        </TableCell>
                        <TableCell>
                          <div className="flex flex-wrap items-center gap-1.5 font-medium text-foreground">
                            <span>{item.studentAlias}</span>
                            {evidenceCount > 0 && (
                              <span className="inline-flex items-center gap-1 rounded border border-teal-500/30 bg-teal-500/10 px-1.5 py-0.5 text-[10px] font-medium text-teal-700 dark:text-teal-300 whitespace-nowrap">
                                <Paperclip className="size-2.5" aria-hidden="true" />
                                <span>+{evidenceCount} evidence</span>
                              </span>
                            )}
                          </div>
                          <div className="text-xs text-muted-foreground">
                            {item.campusZone} · {item.assignedSpecialist}
                          </div>
                        </TableCell>
                        <TableCell className="text-xs text-foreground/85">
                          {item.category}
                        </TableCell>
                        <TableCell>
                          <PriorityIndicator priority={effectivePriority} />
                        </TableCell>
                        <TableCell title={breakdown.explanation}>
                          <div className="flex items-center gap-1.5">
                            <span className="font-mono text-xs font-semibold text-foreground tabular-nums">
                              {breakdown.totalScore}/100
                            </span>
                            <span className="text-[11px] text-muted-foreground">
                              {breakdown.tier}
                            </span>
                            {breakdown.isOverridden && (
                              <span className="inline-flex items-center gap-0.5 rounded border border-amber-500/35 bg-amber-500/10 px-1 py-0.5 text-[10px] font-medium text-amber-700 dark:text-amber-300 whitespace-nowrap">
                                <ShieldCheck className="size-2.5" aria-hidden="true" />
                                <span>Override</span>
                              </span>
                            )}
                          </div>
                          <div className="font-mono text-[10px] text-muted-foreground tabular-nums">
                            Sev {breakdown.factors.severityPoints} · Risk{' '}
                            {breakdown.factors.safetyRiskPoints} · Sim{' '}
                            {breakdown.factors.similarReportsPoints} · Age{' '}
                            {breakdown.factors.issueAgePoints}
                          </div>
                        </TableCell>
                        <TableCell>
                          <StatusIndicator status={item.status} />
                        </TableCell>
                        <TableCell onClick={(e) => e.stopPropagation()}>
                          <Select
                            value={item.status}
                            onValueChange={(val) => {
                              if (val) {
                                onUpdateStatus(item.id, val as CaseStatus);
                              }
                            }}
                          >
                            <SelectTrigger
                              aria-label={`Change status for ${item.id}`}
                              className="h-8 w-[142px] border-border bg-background/70 text-xs hover:border-teal-500/40"
                            >
                              <SelectValue />
                            </SelectTrigger>
                            <SelectContent className="border-border bg-popover">
                              <SelectItem value="reported">Reported</SelectItem>
                              <SelectItem value="verified">Verified</SelectItem>
                              <SelectItem value="assigned">Assigned</SelectItem>
                              <SelectItem value="in-progress">
                                In Progress
                              </SelectItem>
                              <SelectItem value="resolved">Resolved</SelectItem>
                            </SelectContent>
                          </Select>
                        </TableCell>
                        <TableCell className="pr-5 text-right font-mono text-xs text-muted-foreground tabular-nums">
                          {item.submittedAt}
                        </TableCell>
                      </TableRow>
                    );
                  })}
                </TableBody>
              </Table>
            </div>
          )}
        </DataCard>
      </div>
    </div>
  );
}
