import { useState } from 'react';
import {
  AlertCircle,
  Check,
  ClipboardList,
  Cpu,
  Gauge,
  Loader2,
  Paperclip,
  Plus,
  ShieldCheck,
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
import { calculatePriorityScore } from '@/src/lib/priorityEngine';
import {
  isPriorityAligned,
  mapSuggestedPriorityToCasePriority,
} from '@/src/lib/triageApi';
import type {
  AiSuggestedPriority,
  AiTriageAnalysis,
  CareCase,
  CasePriority,
  CaseStatus,
} from '@/src/types/campuscare';
import { cn } from 'cn';

interface TriageQueueViewProps {
  cases: CareCase[];
  searchQuery: string;
  onSearchChange: (value: string) => void;
  onSelectCase: (careCase: CareCase) => void;
  onOpenNewIntake: () => void;
  aiAnalysisByCaseId: Record<string, AiTriageAnalysis>;
  onAnalyzeCases: (targetCases: CareCase[]) => Promise<void>;
  onUpdatePriority: (caseId: string, nextPriority: CasePriority) => void;
  onApplyAllSuggestions: (caseIds: string[]) => void;
  isScoringBatch: boolean;
  scoringCaseIds: string[];
  aiError: string | null;
  onClearAiError: () => void;
}

type StatusFilter = 'all' | CaseStatus;

const SUGGESTED_PRIORITY_STYLES: Record<AiSuggestedPriority, string> = {
  High: 'text-rose-600 dark:text-rose-300 bg-rose-500/10 border-rose-500/30',
  Medium:
    'text-amber-700 dark:text-amber-300 bg-amber-500/10 border-amber-500/30',
  Low: 'text-teal-700 dark:text-teal-300 bg-teal-500/10 border-teal-500/30',
};

export function TriageQueueView({
  cases,
  searchQuery,
  onSearchChange,
  onSelectCase,
  onOpenNewIntake,
  aiAnalysisByCaseId,
  onAnalyzeCases,
  onUpdatePriority,
  onApplyAllSuggestions,
  isScoringBatch,
  scoringCaseIds,
  aiError,
  onClearAiError,
}: TriageQueueViewProps) {
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all');
  const [priorityFilter, setPriorityFilter] = useState<string>('all');

  const statusTabs: FilterTabOption<StatusFilter>[] = [
    { value: 'all', label: 'All Intakes', count: cases.length },
    {
      value: 'reported',
      label: 'Reported',
      count: cases.filter((c) => c.status === 'reported').length,
    },
    {
      value: 'verified',
      label: 'Verified',
      count: cases.filter((c) => c.status === 'verified').length,
    },
    {
      value: 'assigned',
      label: 'Assigned',
      count: cases.filter((c) => c.status === 'assigned').length,
    },
    {
      value: 'in-progress',
      label: 'In Progress',
      count: cases.filter((c) => c.status === 'in-progress').length,
    },
    {
      value: 'resolved',
      label: 'Resolved',
      count: cases.filter((c) => c.status === 'resolved').length,
    },
  ];

  const normalizedQuery = searchQuery.trim().toLowerCase();
  const filteredCases = cases.filter((item) => {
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
      item.studentAlias.toLowerCase().includes(normalizedQuery) ||
      item.campusZone.toLowerCase().includes(normalizedQuery) ||
      item.assignedSpecialist.toLowerCase().includes(normalizedQuery) ||
      item.category.toLowerCase().includes(normalizedQuery) ||
      item.summary.toLowerCase().includes(normalizedQuery);

    return matchesStatus && matchesPriority && matchesQuery;
  });

  const hasActiveFilters =
    statusFilter !== 'all' ||
    priorityFilter !== 'all' ||
    normalizedQuery.length > 0;

  const handleReset = () => {
    setStatusFilter('all');
    setPriorityFilter('all');
    onSearchChange('');
  };

  const scoredFilteredCases = filteredCases.filter(
    (c) => Boolean(aiAnalysisByCaseId[c.id])
  );
  const unalignedCaseIds = scoredFilteredCases
    .filter((c) => {
      const analysis = aiAnalysisByCaseId[c.id];
      return analysis && !isPriorityAligned(c.priority, analysis.suggestedPriority);
    })
    .map((c) => c.id);

  const highCount = scoredFilteredCases.filter(
    (c) => aiAnalysisByCaseId[c.id]?.suggestedPriority === 'High'
  ).length;
  const mediumCount = scoredFilteredCases.filter(
    (c) => aiAnalysisByCaseId[c.id]?.suggestedPriority === 'Medium'
  ).length;
  const lowCount = scoredFilteredCases.filter(
    (c) => aiAnalysisByCaseId[c.id]?.suggestedPriority === 'Low'
  ).length;
  const avgDistressScore =
    scoredFilteredCases.length > 0
      ? Math.round(
          scoredFilteredCases.reduce(
            (sum, c) => sum + (aiAnalysisByCaseId[c.id]?.distressScore ?? 0),
            0
          ) / scoredFilteredCases.length
        )
      : null;

  return (
    <div className="space-y-6">
      <PageHeader
        title="Care Triage Queue"
        description="Analyze intake report sentiment with AI triage scoring, review suggested High/Medium/Low priorities, and coordinate specialist routing."
        metadata={[
          `${cases.length} Total Records`,
          `${cases.filter((c) => c.status === 'reported' || c.status === 'verified').length} Awaiting Dispatch`,
          `${Object.keys(aiAnalysisByCaseId).length} Sentiment Scored`,
        ]}
        actions={
          <Button
            type="button"
            size="sm"
            onClick={onOpenNewIntake}
            className="h-9 gap-1.5 bg-teal-500 text-xs font-semibold text-slate-950 hover:bg-teal-400"
          >
            <Plus className="size-3.5" aria-hidden="true" />
            <span>New Intake</span>
          </Button>
        }
      />

      {/* Automated AI Sentiment Triage Bar */}
      <section className="rounded-xl border border-teal-500/25 bg-card p-5">
        <div className="flex flex-col justify-between gap-4 lg:flex-row lg:items-center">
          <div className="flex items-start gap-3.5">
            <div className="flex size-10 shrink-0 items-center justify-center rounded-lg border border-teal-500/30 bg-teal-500/10 text-teal-600 dark:text-teal-400">
              <Gauge className="size-5" aria-hidden="true" />
            </div>
            <div className="space-y-1">
              <h2 className="font-heading text-sm font-semibold text-foreground sm:text-base">
                AI Sentiment Triage Scoring
              </h2>
              <p className="max-w-2xl text-xs leading-relaxed text-muted-foreground">
                Evaluates emotional tone, distress signals, and safety risk in
                intake summaries to recommend High, Medium, or Low priority
                levels.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            {unalignedCaseIds.length > 0 && (
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => onApplyAllSuggestions(unalignedCaseIds)}
                className="h-9 gap-1.5 border-teal-500/35 bg-teal-500/10 text-xs font-medium text-teal-700 dark:text-teal-300 hover:bg-teal-500/20 whitespace-nowrap shrink-0"
              >
                <Check className="size-3.5" aria-hidden="true" />
                <span>Apply {unalignedCaseIds.length} Suggested</span>
              </Button>
            )}

            <Button
              type="button"
              size="sm"
              disabled={isScoringBatch || filteredCases.length === 0}
              onClick={() => onAnalyzeCases(filteredCases)}
              className="h-9 gap-2 bg-teal-500 px-3.5 text-xs font-semibold text-slate-950 hover:bg-teal-400 disabled:opacity-60 whitespace-nowrap shrink-0"
            >
              {isScoringBatch ? (
                <>
                  <Loader2
                    className="size-3.5 animate-spin"
                    aria-hidden="true"
                  />
                  <span>Scoring Reports...</span>
                </>
              ) : (
                <>
                  <Cpu className="size-3.5" aria-hidden="true" />
                  <span>
                    Score{' '}
                    {filteredCases.length === cases.length
                      ? 'All Intakes'
                      : `${filteredCases.length} Visible`}
                  </span>
                </>
              )}
            </Button>
          </div>
        </div>

        {aiError && (
          <div
            role="alert"
            className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-lg border border-rose-500/30 bg-rose-500/10 px-4 py-2.5 text-xs text-rose-700 dark:text-rose-300"
          >
            <div className="flex items-center gap-2">
              <AlertCircle className="size-4 shrink-0" aria-hidden="true" />
              <span>{aiError}</span>
            </div>
            <Button
              type="button"
              variant="ghost"
              size="xs"
              onClick={onClearAiError}
              className="text-rose-700 dark:text-rose-300 hover:bg-rose-500/15"
            >
              Dismiss
            </Button>
          </div>
        )}

        {scoredFilteredCases.length > 0 && (
          <div className="mt-4 flex flex-wrap items-center gap-x-6 gap-y-2 border-t border-border pt-3.5 text-xs text-muted-foreground tabular-nums">
            <span>
              Analyzed:{' '}
              <strong className="font-medium text-foreground">
                {scoredFilteredCases.length} / {filteredCases.length}
              </strong>
            </span>
            <span>
              Suggested Tiers:{' '}
              <span className="font-medium text-rose-600 dark:text-rose-300">
                {highCount} High
              </span>{' '}
              ·{' '}
              <span className="font-medium text-amber-700 dark:text-amber-300">
                {mediumCount} Medium
              </span>{' '}
              ·{' '}
              <span className="font-medium text-teal-700 dark:text-teal-300">
                {lowCount} Low
              </span>
            </span>
            {avgDistressScore !== null && (
              <span>
                Mean Distress Index:{' '}
                <strong className="font-mono font-medium text-foreground">
                  {avgDistressScore}/100
                </strong>
              </span>
            )}
          </div>
        )}
      </section>

      <FilterToolbar
        searchQuery={searchQuery}
        onSearchChange={onSearchChange}
        tabs={statusTabs}
        activeTab={statusFilter}
        onTabChange={setStatusFilter}
        priorityFilter={priorityFilter}
        onPriorityChange={setPriorityFilter}
        hasActiveFilters={hasActiveFilters}
        onReset={handleReset}
      />

      <DataCard
        title="Triage Coordination Ledger"
        subtitle={`Showing ${filteredCases.length} of ${cases.length} care records`}
        contentClassName="p-0"
      >
        {filteredCases.length === 0 ? (
          <div className="p-6">
            <EmptyState
              icon={ClipboardList}
              title="No care cases match these filters"
              description="Adjust your status tab, priority filter, or search terms to view matching student intakes."
              actionLabel="Reset all filters"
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
                  <TableHead className="text-xs font-medium text-muted-foreground">
                    Student &amp; Zone
                  </TableHead>
                  <TableHead className="text-xs font-medium text-muted-foreground">
                    Current Priority
                  </TableHead>
                  <TableHead className="text-xs font-medium text-muted-foreground">
                    Priority Engine
                  </TableHead>
                  <TableHead className="min-w-[260px] text-xs font-medium text-muted-foreground">
                    AI Sentiment &amp; Suggestion
                  </TableHead>
                  <TableHead className="text-xs font-medium text-muted-foreground">
                    Status
                  </TableHead>
                  <TableHead className="pr-5 text-right text-xs font-medium text-muted-foreground">
                    Submitted
                  </TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {filteredCases.map((item) => {
                  const analysis = aiAnalysisByCaseId[item.id];
                  const breakdown = calculatePriorityScore(item, cases);
                  const effectivePriority =
                    item.priorityOverride?.priority ??
                    (breakdown.tier === 'Critical' ? 'urgent' : item.priority);
                  const evidenceCount = item.supportingEvidence?.length ?? 0;
                  const isRowScoring =
                    isScoringBatch || scoringCaseIds.includes(item.id);
                  const aligned = analysis
                    ? isPriorityAligned(
                        effectivePriority,
                        analysis.suggestedPriority
                      )
                    : false;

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
                          {item.category} · {item.campusZone}
                        </div>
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
                      <TableCell
                        onClick={(e) => e.stopPropagation()}
                        className="py-3"
                      >
                        {isRowScoring && !analysis ? (
                          <span className="inline-flex items-center gap-1.5 text-xs text-muted-foreground">
                            <Loader2
                              className="size-3.5 animate-spin text-teal-400"
                              aria-hidden="true"
                            />
                            <span>Analyzing sentiment...</span>
                          </span>
                        ) : analysis ? (
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <div className="min-w-0 space-y-0.5">
                              <div className="flex items-center gap-1.5 text-xs">
                                <span
                                  className={cn(
                                    'inline-flex items-center rounded border px-1.5 py-0.5 text-[11px] font-medium whitespace-nowrap shrink-0',
                                    SUGGESTED_PRIORITY_STYLES[
                                      analysis.suggestedPriority
                                    ]
                                  )}
                                >
                                  {analysis.suggestedPriority}
                                </span>
                                <span className="truncate font-medium text-foreground">
                                  {analysis.sentimentLabel}
                                </span>
                                <span className="font-mono text-[11px] text-muted-foreground tabular-nums">
                                  {analysis.distressScore}/100
                                </span>
                              </div>
                              <p className="max-w-[260px] truncate text-[11px] text-muted-foreground">
                                {analysis.rationale}
                              </p>
                            </div>

                            {aligned ? (
                              <span className="inline-flex items-center gap-1 text-[11px] font-medium text-teal-600 dark:text-teal-400 whitespace-nowrap shrink-0">
                                <Check className="size-3" aria-hidden="true" />
                                <span>Aligned</span>
                              </span>
                            ) : (
                              <Button
                                type="button"
                                variant="outline"
                                size="xs"
                                onClick={() =>
                                  onUpdatePriority(
                                    item.id,
                                    mapSuggestedPriorityToCasePriority(
                                      analysis.suggestedPriority,
                                      analysis.distressScore
                                    )
                                  )
                                }
                                className="border-teal-500/35 bg-teal-500/10 text-[11px] font-medium text-teal-700 dark:text-teal-300 hover:bg-teal-500/20 whitespace-nowrap shrink-0"
                              >
                                Apply {analysis.suggestedPriority}
                              </Button>
                            )}
                          </div>
                        ) : (
                          <Button
                            type="button"
                            variant="ghost"
                            size="xs"
                            disabled={isRowScoring}
                            onClick={() => onAnalyzeCases([item])}
                            className="gap-1.5 border border-border bg-background/50 text-xs text-muted-foreground hover:border-teal-500/40 hover:bg-teal-500/10 hover:text-teal-600 dark:hover:text-teal-300"
                          >
                            <Cpu className="size-3" aria-hidden="true" />
                            <span>Score Sentiment</span>
                          </Button>
                        )}
                      </TableCell>
                      <TableCell>
                        <StatusIndicator status={item.status} />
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
  );
}
