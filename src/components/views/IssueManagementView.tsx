import { useMemo, useState } from 'react';
import {
  ArrowRight,
  CheckCircle2,
  ClipboardCheck,
  FolderKanban,
  Image as ImageIcon,
  MessageSquareText,
  Plus,
  ShieldCheck,
  User,
  UserCheck,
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
import { DataCard } from '@/src/components/shared/DataCard';
import { EmptyState } from '@/src/components/shared/EmptyState';
import {
  FilterToolbar,
  type FilterTabOption,
} from '@/src/components/shared/FilterToolbar';
import { PageHeader } from '@/src/components/shared/PageHeader';
import {
  PriorityIndicator,
  StatusIndicator,
} from '@/src/components/shared/StatusIndicator';
import {
  STAFF_ROSTER,
  WORKSPACE_PERSONAS,
} from '@/src/data/campusCareData';
import { calculatePriorityScore } from '@/src/lib/priorityEngine';
import type {
  CareCase,
  CaseStatus,
  WorkspaceRole,
} from '@/src/types/campuscare';
import { cn } from 'cn';

interface IssueManagementViewProps {
  cases: CareCase[];
  activeRole: WorkspaceRole;
  onChangeRole: (role: WorkspaceRole) => void;
  searchQuery: string;
  onSearchChange: (value: string) => void;
  onOpenIssueDetail: (caseId: string) => void;
  onOpenReportPage: () => void;
  onVerifyIssue: (caseId: string) => void;
  onAssignStaff: (caseId: string, staffName: string) => void;
  onTransitionStatus: (
    caseId: string,
    nextStatus: CaseStatus,
    note?: string
  ) => void;
}

type IssueStatusFilter = 'all' | CaseStatus;

const WORKFLOW_STEPS: Array<{ status: CaseStatus; label: string }> = [
  { status: 'reported', label: 'Reported' },
  { status: 'verified', label: 'Verified' },
  { status: 'assigned', label: 'Assigned' },
  { status: 'in-progress', label: 'In Progress' },
  { status: 'resolved', label: 'Resolved' },
];

export function IssueManagementView({
  cases,
  activeRole,
  onChangeRole,
  searchQuery,
  onSearchChange,
  onOpenIssueDetail,
  onOpenReportPage,
  onVerifyIssue,
  onAssignStaff,
  onTransitionStatus,
}: IssueManagementViewProps) {
  const [statusFilter, setStatusFilter] = useState<IssueStatusFilter>('all');
  const [priorityFilter, setPriorityFilter] = useState<string>('all');
  const [scopeFilter, setScopeFilter] = useState<'all' | 'mine'>('all');

  const studentPersona = WORKSPACE_PERSONAS.Student;
  const workerPersona = WORKSPACE_PERSONAS['Maintenance Worker'];

  const scopedCases = useMemo(() => {
    if (scopeFilter === 'all') return cases;
    if (activeRole === 'Student') {
      return cases.filter((c) => c.reporter === studentPersona);
    }
    if (activeRole === 'Maintenance Worker') {
      return cases.filter((c) => c.assignedStaff === workerPersona);
    }
    return cases.filter(
      (c) => c.status === 'reported' || c.status === 'verified'
    );
  }, [cases, scopeFilter, activeRole, studentPersona, workerPersona]);

  const statusTabs: FilterTabOption<IssueStatusFilter>[] = [
    { value: 'all', label: 'All Issues', count: scopedCases.length },
    {
      value: 'reported',
      label: 'Reported',
      count: scopedCases.filter((c) => c.status === 'reported').length,
    },
    {
      value: 'verified',
      label: 'Verified',
      count: scopedCases.filter((c) => c.status === 'verified').length,
    },
    {
      value: 'assigned',
      label: 'Assigned',
      count: scopedCases.filter((c) => c.status === 'assigned').length,
    },
    {
      value: 'in-progress',
      label: 'In Progress',
      count: scopedCases.filter((c) => c.status === 'in-progress').length,
    },
    {
      value: 'resolved',
      label: 'Resolved',
      count: scopedCases.filter((c) => c.status === 'resolved').length,
    },
  ];

  const normalizedQuery = searchQuery.trim().toLowerCase();
  const filteredCases = scopedCases.filter((item) => {
    const matchesStatus =
      statusFilter === 'all' || item.status === statusFilter;

    const breakdown = calculatePriorityScore(item, cases);
    const effectivePriority =
      item.priorityOverride?.priority ??
      (breakdown.tier === 'Critical' ? 'urgent' : item.priority);
    const matchesPriority =
      priorityFilter === 'all' || effectivePriority === priorityFilter;

    const matchesQuery =
      !normalizedQuery ||
      item.id.toLowerCase().includes(normalizedQuery) ||
      item.title.toLowerCase().includes(normalizedQuery) ||
      item.description.toLowerCase().includes(normalizedQuery) ||
      item.campusZone.toLowerCase().includes(normalizedQuery) ||
      (item.locationDetail ?? '').toLowerCase().includes(normalizedQuery) ||
      item.reporter.toLowerCase().includes(normalizedQuery) ||
      item.assignedStaff.toLowerCase().includes(normalizedQuery) ||
      item.category.toLowerCase().includes(normalizedQuery);

    return matchesStatus && matchesPriority && matchesQuery;
  });

  const hasActiveFilters =
    statusFilter !== 'all' ||
    priorityFilter !== 'all' ||
    scopeFilter !== 'all' ||
    normalizedQuery.length > 0;

  const handleReset = () => {
    setStatusFilter('all');
    setPriorityFilter('all');
    setScopeFilter('all');
    onSearchChange('');
  };

  const myStudentCount = cases.filter(
    (c) => c.reporter === studentPersona
  ).length;
  const myWorkerCount = cases.filter(
    (c) => c.assignedStaff === workerPersona
  ).length;
  const needsAdminAttentionCount = cases.filter(
    (c) => c.status === 'reported' || c.status === 'verified'
  ).length;

  return (
    <div className="space-y-6">
      <PageHeader
        title="Campus Issue Management"
        description="Track every reported issue end-to-end across Reported, Verified, Assigned, In Progress, and Resolved stages."
        metadata={[
          `${cases.length} Total Issues`,
          `${cases.filter((c) => c.status !== 'resolved').length} Active`,
          `${cases.filter((c) => c.status === 'resolved').length} Resolved`,
        ]}
        actions={
          <Button
            type="button"
            size="sm"
            onClick={onOpenReportPage}
            className="h-9 gap-1.5 bg-teal-500 text-xs font-semibold text-slate-950 hover:bg-teal-400"
          >
            <Plus className="size-3.5" aria-hidden="true" />
            <span>Report Issue</span>
          </Button>
        }
      />

      {/* Role Switcher & Workflow Strip */}
      <section className="rounded-xl border border-border bg-card p-5">
        <div className="flex flex-col justify-between gap-4 lg:flex-row lg:items-center">
          <div className="space-y-1">
            <h2 className="font-heading text-sm font-semibold text-foreground">
              Role-Based Operations View
            </h2>
            <p className="text-xs text-muted-foreground">
              {activeRole === 'Administrator' &&
                'Administrator mode: Verify incoming reports, assign maintenance staff, and audit priority scores.'}
              {activeRole === 'Maintenance Worker' &&
                'Maintenance Worker mode: View assigned work orders, post progress notes, upload resolution photos, and close tickets.'}
              {activeRole === 'Student' &&
                'Student mode: Track your submitted reports across every workflow milestone and inspect resolution verification photos.'}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div
              role="group"
              aria-label="Workspace role selector"
              className="inline-flex flex-wrap items-center gap-1 rounded-lg border border-border bg-muted/50 p-1"
            >
              {(
                [
                  {
                    role: 'Administrator',
                    icon: ShieldCheck,
                    label: 'Administrator',
                  },
                  {
                    role: 'Maintenance Worker',
                    icon: Wrench,
                    label: 'Maintenance Worker',
                  },
                  {
                    role: 'Student',
                    icon: User,
                    label: 'Student',
                  },
                ] as const
              ).map(({ role, icon: Icon, label }) => {
                const active = activeRole === role;
                return (
                  <button
                    key={role}
                    type="button"
                    onClick={() => {
                      onChangeRole(role);
                      setScopeFilter('all');
                    }}
                    className={cn(
                      'inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium whitespace-nowrap transition-colors',
                      active
                        ? 'bg-teal-500/18 text-teal-700 dark:text-teal-300 ring-1 ring-teal-500/35'
                        : 'text-muted-foreground hover:text-foreground'
                    )}
                  >
                    <Icon className="size-3.5" aria-hidden="true" />
                    <span>{label}</span>
                  </button>
                );
              })}
            </div>

            <button
              type="button"
              onClick={() =>
                setScopeFilter((prev) => (prev === 'all' ? 'mine' : 'all'))
              }
              className={cn(
                'inline-flex h-9 items-center gap-1.5 rounded-lg border px-3 text-xs font-medium whitespace-nowrap transition-colors',
                scopeFilter === 'mine'
                  ? 'border-teal-500/40 bg-teal-500/15 text-teal-700 dark:text-teal-300'
                  : 'border-border bg-background/60 text-muted-foreground hover:border-teal-500/35 hover:text-foreground'
              )}
            >
              <span>
                {activeRole === 'Student' && `My Reports (${myStudentCount})`}
                {activeRole === 'Maintenance Worker' &&
                  `My Assigned (${myWorkerCount})`}
                {activeRole === 'Administrator' &&
                  `Needs Triage / Assign (${needsAdminAttentionCount})`}
              </span>
            </button>
          </div>
        </div>

        {/* Live 5-Stage Pipeline Summary */}
        <div className="mt-4 grid grid-cols-2 gap-2.5 border-t border-border pt-4 sm:grid-cols-5">
          {WORKFLOW_STEPS.map((step, index) => {
            const count = cases.filter((c) => c.status === step.status).length;
            const active = statusFilter === step.status;
            return (
              <button
                key={step.status}
                type="button"
                onClick={() =>
                  setStatusFilter((prev) =>
                    prev === step.status ? 'all' : step.status
                  )
                }
                className={cn(
                  'flex items-center justify-between rounded-lg border px-3 py-2 text-left transition-colors',
                  active
                    ? 'border-teal-500/45 bg-teal-500/12 text-foreground'
                    : 'border-border bg-background/45 text-muted-foreground hover:border-teal-500/30 hover:text-foreground'
                )}
              >
                <span className="truncate text-xs font-medium">
                  0{index + 1}. {step.label}
                </span>
                <span className="ml-2 font-mono text-xs font-semibold text-foreground tabular-nums">
                  {count}
                </span>
              </button>
            );
          })}
        </div>
      </section>

      <FilterToolbar
        searchQuery={searchQuery}
        onSearchChange={onSearchChange}
        searchPlaceholder="Search by ID, title, building, reporter, or assigned staff..."
        tabs={statusTabs}
        activeTab={statusFilter}
        onTabChange={setStatusFilter}
        priorityFilter={priorityFilter}
        onPriorityChange={setPriorityFilter}
        hasActiveFilters={hasActiveFilters}
        onReset={handleReset}
      />

      <DataCard
        title="Issue Registry & Workflow Ledger"
        subtitle={`Showing ${filteredCases.length} of ${cases.length} campus issues · Open any issue for full status timeline, progress notes, and resolution photos`}
        contentClassName="p-0"
      >
        {filteredCases.length === 0 ? (
          <div className="p-6">
            <EmptyState
              icon={FolderKanban}
              title="No issues match your current filters"
              description="Clear the active role scope, workflow status tab, or search query to view all logged campus issues."
              actionLabel="Reset filters"
              onAction={handleReset}
            />
          </div>
        ) : (
          <div className="overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow className="border-border hover:bg-transparent">
                  <TableHead className="w-[92px] pl-5 text-xs font-medium text-muted-foreground">
                    ID
                  </TableHead>
                  <TableHead className="min-w-[260px] text-xs font-medium text-muted-foreground">
                    Issue, Location &amp; Reporter
                  </TableHead>
                  <TableHead className="text-xs font-medium text-muted-foreground">
                    Priority
                  </TableHead>
                  <TableHead className="min-w-[190px] text-xs font-medium text-muted-foreground">
                    Assigned Staff
                  </TableHead>
                  <TableHead className="text-xs font-medium text-muted-foreground">
                    Workflow Status
                  </TableHead>
                  <TableHead className="text-xs font-medium text-muted-foreground">
                    Updated
                  </TableHead>
                  <TableHead className="pr-5 text-right text-xs font-medium text-muted-foreground">
                    Actions
                  </TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {filteredCases.map((item) => {
                  const breakdown = calculatePriorityScore(item, cases);
                  const effectivePriority =
                    item.priorityOverride?.priority ??
                    (breakdown.tier === 'Critical' ? 'urgent' : item.priority);
                  const photoCount =
                    (item.images?.length ?? 0) +
                    (item.resolutionImages?.length ?? 0);
                  const notesCount = item.progressNotes?.length ?? 0;

                  return (
                    <TableRow
                      key={item.id}
                      onClick={() => onOpenIssueDetail(item.id)}
                      className="cursor-pointer border-border transition-colors duration-150 hover:bg-teal-500/[0.06]"
                    >
                      <TableCell className="pl-5 font-mono text-xs font-medium text-teal-700 dark:text-teal-300 tabular-nums">
                        {item.id}
                      </TableCell>
                      <TableCell>
                        <div className="font-medium text-foreground">
                          {item.title}
                        </div>
                        <div className="mt-0.5 flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-xs text-muted-foreground">
                          <span>{item.category}</span>
                          <span aria-hidden="true">·</span>
                          <span>
                            {item.campusZone}
                            {item.locationDetail
                              ? ` (${item.locationDetail})`
                              : ''}
                          </span>
                        </div>
                        <div className="mt-0.5 flex flex-wrap items-center gap-x-2 text-[11px] text-muted-foreground">
                          <span>Reporter: {item.reporter}</span>
                          {photoCount > 0 && (
                            <span className="inline-flex items-center gap-1 text-teal-600 dark:text-teal-300">
                              <ImageIcon className="size-3" aria-hidden="true" />
                              <span className="tabular-nums">
                                {photoCount} photo{photoCount === 1 ? '' : 's'}
                              </span>
                            </span>
                          )}
                          {notesCount > 0 && (
                            <span className="inline-flex items-center gap-1">
                              <MessageSquareText
                                className="size-3"
                                aria-hidden="true"
                              />
                              <span className="tabular-nums">
                                {notesCount} note{notesCount === 1 ? '' : 's'}
                              </span>
                            </span>
                          )}
                        </div>
                      </TableCell>
                      <TableCell>
                        <div className="space-y-1">
                          <PriorityIndicator priority={effectivePriority} />
                          <div className="font-mono text-[11px] text-muted-foreground tabular-nums">
                            {breakdown.totalScore}/100 · {breakdown.tier}
                          </div>
                        </div>
                      </TableCell>
                      <TableCell onClick={(e) => e.stopPropagation()}>
                        {activeRole === 'Administrator' &&
                        item.status !== 'resolved' ? (
                          <Select
                            value={
                              item.assignedStaff === 'Unassigned'
                                ? ''
                                : item.assignedStaff
                            }
                            onValueChange={(val) => {
                              if (val) onAssignStaff(item.id, val);
                            }}
                          >
                            <SelectTrigger
                              aria-label={`Assign staff for ${item.id}`}
                              className="h-8 w-[195px] border-border bg-background/70 text-xs hover:border-teal-500/40"
                            >
                              <SelectValue placeholder="Assign staff..." />
                            </SelectTrigger>
                            <SelectContent className="border-border bg-popover">
                              {STAFF_ROSTER.map((staff) => (
                                <SelectItem key={staff.id} value={staff.name}>
                                  {staff.name}
                                </SelectItem>
                              ))}
                            </SelectContent>
                          </Select>
                        ) : (
                          <span
                            className={cn(
                              'text-xs',
                              item.assignedStaff === 'Unassigned'
                                ? 'text-amber-600 dark:text-amber-300'
                                : 'text-foreground'
                            )}
                          >
                            {item.assignedStaff}
                          </span>
                        )}
                      </TableCell>
                      <TableCell>
                        <StatusIndicator status={item.status} />
                      </TableCell>
                      <TableCell className="font-mono text-xs text-muted-foreground tabular-nums">
                        {item.timestamps?.updatedAt ?? item.submittedAt}
                      </TableCell>
                      <TableCell
                        className="pr-5 text-right"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <div className="inline-flex items-center justify-end gap-1.5">
                          {activeRole === 'Administrator' &&
                            item.status === 'reported' && (
                              <Button
                                type="button"
                                variant="outline"
                                size="xs"
                                onClick={() => onVerifyIssue(item.id)}
                                className="gap-1 border-sky-500/35 bg-sky-500/10 text-[11px] font-medium text-sky-700 dark:text-sky-300 hover:bg-sky-500/20"
                              >
                                <ClipboardCheck
                                  className="size-3"
                                  aria-hidden="true"
                                />
                                <span>Verify</span>
                              </Button>
                            )}

                          {activeRole === 'Maintenance Worker' &&
                            item.status === 'assigned' && (
                              <Button
                                type="button"
                                variant="outline"
                                size="xs"
                                onClick={() =>
                                  onTransitionStatus(
                                    item.id,
                                    'in-progress',
                                    'Technician dispatched on-site and started inspection.'
                                  )
                                }
                                className="gap-1 border-teal-500/35 bg-teal-500/10 text-[11px] font-medium text-teal-700 dark:text-teal-300 hover:bg-teal-500/20"
                              >
                                <Wrench className="size-3" aria-hidden="true" />
                                <span>Start</span>
                              </Button>
                            )}

                          {activeRole === 'Maintenance Worker' &&
                            item.status === 'in-progress' && (
                              <Button
                                type="button"
                                variant="outline"
                                size="xs"
                                onClick={() => onOpenIssueDetail(item.id)}
                                className="gap-1 border-emerald-500/35 bg-emerald-500/10 text-[11px] font-medium text-emerald-700 dark:text-emerald-300 hover:bg-emerald-500/20"
                              >
                                <CheckCircle2
                                  className="size-3"
                                  aria-hidden="true"
                                />
                                <span>Resolve</span>
                              </Button>
                            )}

                          <Button
                            type="button"
                            variant="ghost"
                            size="xs"
                            onClick={() => onOpenIssueDetail(item.id)}
                            className="gap-1 text-xs text-teal-600 dark:text-teal-300 hover:bg-teal-500/10"
                          >
                            <span>Details</span>
                            <ArrowRight
                              className="size-3"
                              aria-hidden="true"
                            />
                          </Button>
                        </div>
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
  );
}
