import { useMemo, useState } from 'react';
import {
  ArrowRight,
  BarChart3,
  Bell,
  Camera,
  CheckCircle2,
  CopyCheck,
  Cpu,
  Gauge,
  Loader2,
  Play,
  RotateCcw,
  ShieldCheck,
  Sparkles,
  User,
  UserCheck,
  Wrench,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { DataCard } from '@/src/components/shared/DataCard';
import { PageHeader } from '@/src/components/shared/PageHeader';
import {
  PriorityIndicator,
  StatusIndicator,
} from '@/src/components/shared/StatusIndicator';
import {
  DEMO_ACCOUNTS,
  DEMO_WALKTHROUGH_SAMPLE,
} from '@/src/data/campusCareData';
import { computeProblematicBuildings } from '@/src/lib/analyticsEngine';
import type { NotificationItem } from '@/src/lib/campusCareApi';
import { computeDashboardSummary } from '@/src/lib/dashboardMetrics';
import {
  calculatePriorityScore,
  findDuplicateCandidates,
} from '@/src/lib/priorityEngine';
import {
  analyzeReportIntake,
  mapSeverityLabelToPriority,
} from '@/src/lib/reportApi';
import type {
  CareCase,
  CaseStatus,
  IssueImage,
  NavSectionId,
  ReportAnalysisResult,
  SupportingEvidence,
  WorkspaceRole,
} from '@/src/types/campuscare';
import { cn } from 'cn';

interface HackathonDemoViewProps {
  cases: CareCase[];
  notifications: NotificationItem[];
  activeRole: WorkspaceRole;
  onChangeRole: (role: WorkspaceRole) => void;
  onSubmitDemoReport: (created: CareCase) => Promise<CareCase | null> | void;
  onAttachEvidence: (
    caseId: string,
    evidence: SupportingEvidence
  ) => Promise<boolean> | void;
  onVerifyIssue: (
    caseId: string,
    note?: string,
    roleOverride?: WorkspaceRole
  ) => Promise<boolean> | void;
  onAssignStaff: (
    caseId: string,
    staffName: string,
    note?: string,
    roleOverride?: WorkspaceRole
  ) => Promise<boolean> | void;
  onTransitionStatus: (
    caseId: string,
    nextStatus: CaseStatus,
    note?: string,
    roleOverride?: WorkspaceRole
  ) => Promise<boolean> | void;
  onAddResolutionPhoto: (
    caseId: string,
    photo: IssueImage,
    roleOverride?: WorkspaceRole
  ) => Promise<boolean> | void;
  onOpenIssueDetail: (caseId: string) => void;
  onNavigate: (section: NavSectionId) => void;
  onResetDemo: () => void;
}

const ROLE_ICON: Record<WorkspaceRole, typeof User> = {
  Student: User,
  Administrator: ShieldCheck,
  'Maintenance Worker': Wrench,
};

export function HackathonDemoView({
  cases,
  notifications,
  activeRole,
  onChangeRole,
  onSubmitDemoReport,
  onAttachEvidence,
  onVerifyIssue,
  onAssignStaff,
  onTransitionStatus,
  onAddResolutionPhoto,
  onOpenIssueDetail,
  onNavigate,
  onResetDemo,
}: HackathonDemoViewProps) {
  const [photoAttached, setPhotoAttached] = useState(false);
  const [sampleImageDataUrl, setSampleImageDataUrl] = useState<string>(
    DEMO_WALKTHROUGH_SAMPLE.imageUrl
  );
  const [aiResult, setAiResult] = useState<ReportAnalysisResult | null>(null);
  const [demoIssueId, setDemoIssueId] = useState<string | null>(() => {
    return cases.find((c) => c.id.startsWith('CC-DEMO'))?.id ?? null;
  });
  const [duplicateTargetId, setDuplicateTargetId] = useState<string | null>(
    null
  );
  const [priorityInspected, setPriorityInspected] = useState(false);
  const [isRunning, setIsRunning] = useState(false);
  const [isAutoPlaying, setIsAutoPlaying] = useState(false);

  const activeDemoIssue = useMemo(() => {
    if (demoIssueId) {
      const match = cases.find((c) => c.id === demoIssueId);
      if (match) return match;
    }
    return cases.find((c) => c.id.startsWith('CC-DEMO')) ?? null;
  }, [cases, demoIssueId]);

  const effectiveIssue = activeDemoIssue;

  const duplicateMatches = useMemo(() => {
    return findDuplicateCandidates(
      {
        building: DEMO_WALKTHROUGH_SAMPLE.building,
        locationDetail: DEMO_WALKTHROUGH_SAMPLE.locationDetail,
        category: aiResult?.category ?? 'Facilities & HVAC',
        description:
          aiResult?.generatedDescription ?? DEMO_WALKTHROUGH_SAMPLE.notes,
      },
      cases.filter((c) => c.id !== demoIssueId)
    );
  }, [cases, aiResult, demoIssueId]);

  const priorityBreakdown = useMemo(() => {
    if (effectiveIssue) {
      return calculatePriorityScore(effectiveIssue, cases);
    }
    const draft: CareCase = {
      id: 'CC-DEMO-PREVIEW',
      title:
        aiResult?.generatedTitle ??
        'Fume Hood Pressure Drop in Lab 302',
      description:
        aiResult?.generatedDescription ?? DEMO_WALKTHROUGH_SAMPLE.notes,
      studentAlias:
        aiResult?.generatedTitle ??
        'Fume Hood Pressure Drop in Lab 302',
      studentYear: DEMO_WALKTHROUGH_SAMPLE.locationDetail,
      reporter: 'Avery Chen · Student #4912',
      campusZone: DEMO_WALKTHROUGH_SAMPLE.building,
      locationDetail: DEMO_WALKTHROUGH_SAMPLE.locationDetail,
      category: aiResult?.category ?? 'Facilities & HVAC',
      priority: mapSeverityLabelToPriority(
        aiResult?.suggestedSeverity ?? 'Critical'
      ),
      status: 'reported',
      assignedStaff: 'Unassigned',
      assignedSpecialist: 'Unassigned',
      summary:
        aiResult?.generatedDescription ?? DEMO_WALKTHROUGH_SAMPLE.notes,
      submittedAt: 'Just now',
      ageHours: 0,
      responseMinutes: 4,
      analysisSource: aiResult?.source ?? 'fallback',
    };
    return calculatePriorityScore(draft, cases);
  }, [effectiveIssue, cases, aiResult]);

  const summary = useMemo(() => computeDashboardSummary(cases), [cases]);
  const buildingMetrics = useMemo(
    () => computeProblematicBuildings(cases, true),
    [cases]
  );
  const turingMetrics = buildingMetrics.find(
    (b) => b.building === 'Turing Hall'
  );

  const relevantNotifications = useMemo(() => {
    const targetCode = effectiveIssue?.id ?? duplicateTargetId;
    if (!targetCode) return notifications.slice(0, 4);
    const matched = notifications.filter((n) => n.issueCode === targetCode);
    return matched.length > 0 ? matched : notifications.slice(0, 4);
  }, [notifications, effectiveIssue, duplicateTargetId]);

  // Live step states
  const step1Done = photoAttached || Boolean(effectiveIssue);
  const step2Done = Boolean(aiResult) || Boolean(effectiveIssue);
  const step3Done =
    Boolean(effectiveIssue) || Boolean(duplicateTargetId);
  const step4Done = priorityInspected || Boolean(effectiveIssue);
  const step5Done = Boolean(
    effectiveIssue &&
      (effectiveIssue.status === 'assigned' ||
        effectiveIssue.status === 'in-progress' ||
        effectiveIssue.status === 'resolved')
  );
  const step6Done = Boolean(
    effectiveIssue && effectiveIssue.status === 'resolved'
  );
  const step7Done =
    step6Done &&
    relevantNotifications.some(
      (n) =>
        n.eventType === 'resolved' ||
        n.eventType === 'assigned' ||
        n.eventType === 'report_submitted'
    );
  const step8Done = step6Done && step7Done;

  const completedStepsCount = [
    step1Done,
    step2Done,
    step3Done,
    step4Done,
    step5Done,
    step6Done,
    step7Done,
    step8Done,
  ].filter(Boolean).length;

  const runStep1AttachPhoto = async () => {
    onChangeRole('Student');
    try {
      const resp = await fetch(DEMO_WALKTHROUGH_SAMPLE.imageUrl);
      const blob = await resp.blob();
      const dataUrl = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result || ''));
        reader.onerror = () => reject(new Error('Image read error'));
        reader.readAsDataURL(blob);
      });
      if (dataUrl.startsWith('data:')) {
        setSampleImageDataUrl(dataUrl);
      }
    } catch {
      setSampleImageDataUrl(DEMO_WALKTHROUGH_SAMPLE.imageUrl);
    }
    setPhotoAttached(true);
  };

  const runStep2AiClassify = async (): Promise<ReportAnalysisResult> => {
    const commaIdx = sampleImageDataUrl.indexOf(',');
    const hasBase64 = sampleImageDataUrl.startsWith('data:') && commaIdx !== -1;
    const base64 = hasBase64
      ? sampleImageDataUrl.slice(commaIdx + 1)
      : undefined;
    const mimeType = hasBase64
      ? sampleImageDataUrl.slice(5, commaIdx).split(';')[0]
      : undefined;

    const result = await analyzeReportIntake({
      imageBase64: base64,
      imageMimeType: mimeType,
      fileName: DEMO_WALKTHROUGH_SAMPLE.fileName,
      building: DEMO_WALKTHROUGH_SAMPLE.building,
      locationDetail: DEMO_WALKTHROUGH_SAMPLE.locationDetail,
      notes: DEMO_WALKTHROUGH_SAMPLE.notes,
    });
    setAiResult(result);
    return result;
  };

  const runStep3SubmitWithDuplicateDetection = async (
    analysisOverride?: ReportAnalysisResult
  ): Promise<string | null> => {
    onChangeRole('Student');
    if (effectiveIssue) return effectiveIssue.id;

    const usedAnalysis = analysisOverride ?? aiResult;
    const newId = `CC-DEMO-${String(Date.now()).slice(-3)}`;
    const title =
      usedAnalysis?.generatedTitle ??
      'Lab 302 Fume Hood Pressure Drop & Alarm';
    const description =
      usedAnalysis?.generatedDescription ?? DEMO_WALKTHROUGH_SAMPLE.notes;
    const category = usedAnalysis?.category ?? 'Facilities & HVAC';
    const severity = usedAnalysis?.suggestedSeverity ?? 'Critical';

    const newCase: CareCase = {
      id: newId,
      title,
      description,
      studentAlias: title,
      studentYear: DEMO_WALKTHROUGH_SAMPLE.locationDetail,
      reporter: 'Avery Chen · Student #4912',
      campusZone: DEMO_WALKTHROUGH_SAMPLE.building,
      locationDetail: DEMO_WALKTHROUGH_SAMPLE.locationDetail,
      category,
      priority: mapSeverityLabelToPriority(severity),
      status: 'reported',
      assignedStaff: 'Unassigned',
      assignedSpecialist:
        usedAnalysis?.recommendedTeam ?? 'Facilities Dispatch · Crew B',
      summary: description,
      submittedAt: 'Just now',
      dayOfWeek: 'Sun',
      ageHours: 0,
      responseMinutes: 4,
      analysisSource: usedAnalysis?.source ?? 'fallback',
      images: [
        {
          id: `IMG-${Date.now()}`,
          url: sampleImageDataUrl,
          caption: `${title} (${DEMO_WALKTHROUGH_SAMPLE.locationDetail})`,
          uploadedBy: 'Avery Chen · Student #4912',
          uploadedAt: 'Just now',
        },
      ],
      resolutionImages: [],
      progressNotes: [],
      statusTimeline: [
        {
          status: 'reported',
          label: 'Reported',
          timestamp: 'Just now',
          actor: 'Avery Chen · Student #4912',
          actorRole: 'Student',
          note: 'Submitted in Hackathon Demo with photo and AI-assisted classification.',
        },
      ],
      timestamps: {
        reportedAt: 'Just now',
        updatedAt: 'Just now',
      },
    };

    const saved = await onSubmitDemoReport(newCase);
    if (saved === null) return null;
    const finalId = saved?.id ?? newId;
    setDemoIssueId(finalId);
    return finalId;
  };

  const runStep3CorroborateExisting = async () => {
    const target = duplicateMatches[0]?.existingCase;
    if (!target) return;
    onChangeRole('Student');
    const ok = await onAttachEvidence(target.id, {
      id: `EV-${Date.now()}`,
      submittedAt: 'Just now',
      locationNote: DEMO_WALKTHROUGH_SAMPLE.locationDetail,
      note: DEMO_WALKTHROUGH_SAMPLE.notes,
      hasPhoto: true,
      photoName: DEMO_WALKTHROUGH_SAMPLE.fileName,
    });
    if (ok !== false) {
      setDuplicateTargetId(target.id);
    }
  };

  const runStep4Priority = () => {
    setPriorityInspected(true);
  };

  const runStep5AdminAssign = async (targetId?: string) => {
    const id = targetId ?? effectiveIssue?.id;
    if (!id) return;
    onChangeRole('Administrator');
    await onVerifyIssue(
      id,
      'Verified lab fume hood alarm and duplicate cluster in Turing Hall Lab 302.',
      'Administrator'
    );
    await onAssignStaff(
      id,
      DEMO_WALKTHROUGH_SAMPLE.assignedStaff,
      `Dispatched ${DEMO_WALKTHROUGH_SAMPLE.assignedStaff} to inspect Lab 302 exhaust damper.`,
      'Administrator'
    );
  };

  const runStep6StaffResolve = async (targetId?: string) => {
    const id = targetId ?? effectiveIssue?.id;
    if (!id) return;
    onChangeRole('Maintenance Worker');
    await onTransitionStatus(
      id,
      'in-progress',
      'On-site in Turing Hall Lab 302 calibrating exhaust damper linkage and pressure sensor.',
      'Maintenance Worker'
    );
    await onAddResolutionPhoto(
      id,
      {
        id: `IMG-RES-${Date.now()}`,
        url: DEMO_WALKTHROUGH_SAMPLE.resolutionImageUrl,
        caption: 'Post-repair airflow balance & sensor verification completed',
        uploadedBy: DEMO_WALKTHROUGH_SAMPLE.assignedStaff,
        uploadedAt: 'Just now',
      },
      'Maintenance Worker'
    );
    await onTransitionStatus(
      id,
      'resolved',
      'Exhaust airflow restored to 105 FPM target; Lab 302 cleared for normal instruction.',
      'Maintenance Worker'
    );
  };

  const runStep7StudentCheck = () => {
    onChangeRole('Student');
  };

  const handleRunNextStep = async () => {
    setIsRunning(true);
    try {
      if (!step1Done) {
        await runStep1AttachPhoto();
      } else if (!step2Done) {
        await runStep2AiClassify();
      } else if (!step3Done) {
        await runStep3SubmitWithDuplicateDetection();
      } else if (!step4Done) {
        runStep4Priority();
      } else if (!step5Done) {
        await runStep5AdminAssign();
      } else if (!step6Done) {
        await runStep6StaffResolve();
      } else if (!step7Done) {
        runStep7StudentCheck();
      } else {
        onNavigate('analytics');
      }
    } finally {
      setIsRunning(false);
    }
  };

  const handleAutoPlayAll = async () => {
    setIsAutoPlaying(true);
    try {
      await runStep1AttachPhoto();
      const analyzed = await runStep2AiClassify();
      const createdId = await runStep3SubmitWithDuplicateDetection(analyzed);
      if (!createdId) return;
      runStep4Priority();
      await new Promise((r) => setTimeout(r, 200));
      await runStep5AdminAssign(createdId);
      await new Promise((r) => setTimeout(r, 200));
      await runStep6StaffResolve(createdId);
      await new Promise((r) => setTimeout(r, 150));
      runStep7StudentCheck();
    } finally {
      setIsAutoPlaying(false);
    }
  };

  const handleResetAll = () => {
    setPhotoAttached(false);
    setSampleImageDataUrl(DEMO_WALKTHROUGH_SAMPLE.imageUrl);
    setAiResult(null);
    setDemoIssueId(null);
    setDuplicateTargetId(null);
    setPriorityInspected(false);
    onChangeRole('Student');
    onResetDemo();
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Interactive Hackathon Demo Walkthrough"
        description="Run the complete 8-step CampusCare AI workflow end-to-end with realistic simulated campus data and 3 instant demo accounts — zero external credentials required."
        metadata={[
          `${completedStepsCount} of 8 Workflow Steps Completed`,
          'Simulated Sample Campus Data',
          'No External Credentials Required',
        ]}
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={handleResetAll}
              className="h-9 gap-1.5 text-xs"
            >
              <RotateCcw className="size-3.5" aria-hidden="true" />
              <span>Reset Demo</span>
            </Button>
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={isRunning || isAutoPlaying}
              onClick={() => void handleRunNextStep()}
              className="h-9 gap-1.5 border-teal-500/40 text-xs text-teal-600 hover:bg-teal-500/10 dark:text-teal-300"
            >
              {isRunning ? (
                <Loader2 className="size-3.5 animate-spin" aria-hidden="true" />
              ) : (
                <ArrowRight className="size-3.5" aria-hidden="true" />
              )}
              <span>Run Next Step</span>
            </Button>
            <Button
              type="button"
              size="sm"
              disabled={isRunning || isAutoPlaying}
              onClick={() => void handleAutoPlayAll()}
              className="h-9 gap-1.5 bg-teal-500 text-xs font-semibold text-slate-950 hover:bg-teal-400"
            >
              {isAutoPlaying ? (
                <Loader2 className="size-3.5 animate-spin" aria-hidden="true" />
              ) : (
                <Play className="size-3.5" aria-hidden="true" />
              )}
              <span>Run Full 8-Step Demo</span>
            </Button>
          </div>
        }
      />

      {/* 3 Working Demo Accounts */}
      <DataCard
        title="Working Demo Accounts (All 3 Roles)"
        subtitle="Click any demo profile to switch permissions instantaneously without login credentials"
        action={
          <span className="font-mono text-xs text-teal-600 dark:text-teal-300">
            Active:{' '}
            {activeRole === 'Maintenance Worker'
              ? 'Maintenance Staff'
              : activeRole}
          </span>
        }
      >
        <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
          {DEMO_ACCOUNTS.map((acct) => {
            const Icon = ROLE_ICON[acct.role];
            const isSelected = activeRole === acct.role;

            return (
              <div
                key={acct.role}
                className={cn(
                  'flex flex-col justify-between gap-3 rounded-xl border p-4 transition-colors',
                  isSelected
                    ? 'border-teal-500/50 bg-teal-500/[0.08]'
                    : 'border-border bg-background/50'
                )}
              >
                <div className="space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-teal-600 dark:text-teal-300">
                      <Icon className="size-3.5" aria-hidden="true" />
                      {acct.label}
                    </span>
                    <span className="rounded border border-border px-1.5 py-0.5 font-mono text-[10px] text-muted-foreground">
                      Demo
                    </span>
                  </div>
                  <div>
                    <div className="font-heading text-sm font-semibold text-foreground">
                      {acct.name}
                    </div>
                    <div className="font-mono text-[11px] text-muted-foreground">
                      {acct.email} · {acct.department}
                    </div>
                  </div>
                  <p className="text-xs leading-relaxed text-muted-foreground">
                    {acct.permissionsSummary}
                  </p>
                </div>

                <Button
                  type="button"
                  size="sm"
                  variant={isSelected ? 'default' : 'outline'}
                  onClick={() => onChangeRole(acct.role)}
                  className={cn(
                    'h-8 w-full text-xs',
                    isSelected &&
                      'bg-teal-500 font-semibold text-slate-950 hover:bg-teal-400'
                  )}
                >
                  {isSelected ? 'Active Demo Account' : `Switch to ${acct.role === 'Maintenance Worker' ? 'Staff' : acct.role}`}
                </Button>
              </div>
            );
          })}
        </div>
      </DataCard>

      {/* 8-Step Interactive Workflow */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        {/* Step 1 */}
        <DataCard
          title="01. Student Reports an Issue with a Photo"
          subtitle="Role: Student Demo Account (Avery Chen)"
          action={
            <StepStatusBadge done={step1Done} />
          }
        >
          <div className="space-y-3">
            <div className="flex items-start gap-3 rounded-lg border border-border bg-background/60 p-3">
              <img
                src={sampleImageDataUrl}
                alt="Turing Hall Lab 302 sample facility issue"
                className="size-16 shrink-0 rounded-md border border-border object-cover"
              />
              <div className="min-w-0 space-y-1 text-xs">
                <div className="font-medium text-foreground">
                  {DEMO_WALKTHROUGH_SAMPLE.building} ·{' '}
                  {DEMO_WALKTHROUGH_SAMPLE.locationDetail}
                </div>
                <p className="line-clamp-2 text-muted-foreground">
                  {DEMO_WALKTHROUGH_SAMPLE.notes}
                </p>
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <Button
                type="button"
                size="sm"
                onClick={() => void runStep1AttachPhoto()}
                className="h-8 gap-1.5 bg-teal-600 text-xs text-white hover:bg-teal-500 dark:bg-teal-500 dark:text-slate-950"
              >
                <Camera className="size-3.5" aria-hidden="true" />
                <span>{step1Done ? 'Photo Attached' : 'Load Student Photo'}</span>
              </Button>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => onNavigate('report')}
                className="h-8 text-xs"
              >
                Open Report Form
              </Button>
            </div>
          </div>
        </DataCard>

        {/* Step 2 */}
        <DataCard
          title="02. AI Suggests Category & Severity"
          subtitle="Multimodal Gemini classification with transparent rule-based fallback"
          action={<StepStatusBadge done={step2Done} />}
        >
          <div className="space-y-3">
            {aiResult ? (
              <div className="space-y-1.5 rounded-lg border border-border bg-background/60 p-3 text-xs">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-semibold text-foreground">
                    {aiResult.category} · {aiResult.suggestedSeverity}
                  </span>
                  <span className="rounded border border-teal-500/35 bg-teal-500/10 px-1.5 py-0.5 font-mono text-[10px] text-teal-600 dark:text-teal-300">
                    {aiResult.source === 'ai'
                      ? 'Gemini AI'
                      : 'Rule-Based Fallback'}{' '}
                    ({aiResult.confidence}%)
                  </span>
                </div>
                <p className="text-muted-foreground">
                  {aiResult.generatedTitle}
                </p>
              </div>
            ) : (
              <p className="text-xs text-muted-foreground">
                Run classification to suggest category, severity tier, and
                responder team from the uploaded photo and student notes.
              </p>
            )}
            <Button
              type="button"
              size="sm"
              disabled={isRunning}
              onClick={() => void runStep2AiClassify()}
              className="h-8 gap-1.5 bg-teal-600 text-xs text-white hover:bg-teal-500 dark:bg-teal-500 dark:text-slate-950"
            >
              <Cpu className="size-3.5" aria-hidden="true" />
              <span>
                {step2Done ? 'Re-Run AI Classification' : 'Suggest Category & Severity'}
              </span>
            </Button>
          </div>
        </DataCard>

        {/* Step 3 */}
        <DataCard
          title="03. Duplicate Detection Finds Similar Report"
          subtitle="Matches building, location, category, and keywords before ticket bloat"
          action={<StepStatusBadge done={step3Done} />}
        >
          <div className="space-y-3">
            {duplicateMatches.length > 0 ? (
              <div className="space-y-1 rounded-lg border border-amber-500/35 bg-amber-500/[0.06] p-3 text-xs">
                <div className="flex items-center justify-between gap-2 font-medium text-foreground">
                  <span className="inline-flex items-center gap-1.5">
                    <CopyCheck
                      className="size-3.5 text-amber-500"
                      aria-hidden="true"
                    />
                    Match: {duplicateMatches[0].existingCase.id}
                  </span>
                  <span className="font-mono text-amber-600 dark:text-amber-300 tabular-nums">
                    {duplicateMatches[0].similarityScore}% match
                  </span>
                </div>
                <p className="text-muted-foreground">
                  {duplicateMatches[0].existingCase.title} —{' '}
                  {duplicateMatches[0].reasons.join(', ')}
                </p>
              </div>
            ) : (
              <p className="text-xs text-muted-foreground">
                Evaluates active tickets in Turing Hall for potential overlap.
              </p>
            )}
            <div className="flex flex-wrap items-center gap-2">
              <Button
                type="button"
                size="sm"
                disabled={isRunning || isAutoPlaying}
                onClick={() => void runStep3SubmitWithDuplicateDetection()}
                className="h-8 gap-1.5 bg-teal-600 text-xs text-white hover:bg-teal-500 dark:bg-teal-500 dark:text-slate-950"
              >
                <span>
                  {effectiveIssue
                    ? `Created ${effectiveIssue.id}`
                    : 'Submit Report & Log Duplicate Alert'}
                </span>
              </Button>
              {duplicateMatches[0] && !effectiveIssue && (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={isRunning || isAutoPlaying}
                  onClick={() => void runStep3CorroborateExisting()}
                  className="h-8 text-xs"
                >
                  Attach Evidence to {duplicateMatches[0].existingCase.id}
                </Button>
              )}
            </div>
          </div>
        </DataCard>

        {/* Step 4 */}
        <DataCard
          title="04. Priority Engine Calculates Urgency (0–100)"
          subtitle="Transparent scoring: severity + safety risk + corroborations + age"
          action={<StepStatusBadge done={step4Done} />}
        >
          <div className="space-y-3">
            <div className="rounded-lg border border-border bg-background/60 p-3 text-xs">
              <div className="flex items-center justify-between gap-2">
                <span className="font-heading text-lg font-bold text-foreground tabular-nums">
                  {priorityBreakdown.totalScore}
                  <span className="text-xs font-normal text-muted-foreground">
                    /100
                  </span>
                </span>
                <span className="rounded border border-rose-500/35 bg-rose-500/10 px-2 py-0.5 font-medium text-rose-600 dark:text-rose-300">
                  {priorityBreakdown.tier} Priority
                </span>
              </div>
              <div className="mt-2 grid grid-cols-2 gap-1.5 font-mono text-[11px] text-muted-foreground tabular-nums sm:grid-cols-4">
                <span>Sev: +{priorityBreakdown.factors.severityPoints}</span>
                <span>Risk: +{priorityBreakdown.factors.safetyRiskPoints}</span>
                <span>
                  Similar: +{priorityBreakdown.factors.similarReportsPoints}
                </span>
                <span>Age: +{priorityBreakdown.factors.issueAgePoints}</span>
              </div>
            </div>
            <Button
              type="button"
              size="sm"
              onClick={runStep4Priority}
              className="h-8 gap-1.5 bg-teal-600 text-xs text-white hover:bg-teal-500 dark:bg-teal-500 dark:text-slate-950"
            >
              <Gauge className="size-3.5" aria-hidden="true" />
              <span>
                {step4Done ? 'Urgency Score Verified' : 'Compute Priority Breakdown'}
              </span>
            </Button>
          </div>
        </DataCard>

        {/* Step 5 */}
        <DataCard
          title="05. Administrator Assigns Maintenance Staff"
          subtitle="Role: Administrator Demo Account (Dr. Maya Lin)"
          action={<StepStatusBadge done={step5Done} />}
        >
          <div className="space-y-3">
            <div className="flex items-center justify-between rounded-lg border border-border bg-background/60 px-3 py-2.5 text-xs">
              <span className="text-muted-foreground">
                Assignee:{' '}
                <strong className="text-foreground">
                  {effectiveIssue?.assignedStaff ??
                    'Awaiting ticket creation (Step 3)'}
                </strong>
              </span>
              {effectiveIssue && (
                <StatusIndicator status={effectiveIssue.status} />
              )}
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <Button
                type="button"
                size="sm"
                disabled={!effectiveIssue || isRunning || isAutoPlaying}
                onClick={() => void runStep5AdminAssign()}
                className="h-8 gap-1.5 bg-teal-600 text-xs text-white hover:bg-teal-500 dark:bg-teal-500 dark:text-slate-950"
              >
                <UserCheck className="size-3.5" aria-hidden="true" />
                <span>Verify &amp; Assign Marcus Vance</span>
              </Button>
              {effectiveIssue && (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => onOpenIssueDetail(effectiveIssue.id)}
                  className="h-8 text-xs"
                >
                  Open Issue Details
                </Button>
              )}
            </div>
          </div>
        </DataCard>

        {/* Step 6 */}
        <DataCard
          title="06. Staff Updates Status & Resolution Photo"
          subtitle="Role: Maintenance Staff Demo Account (Marcus Vance)"
          action={<StepStatusBadge done={step6Done} />}
        >
          <div className="space-y-3">
            <div className="flex items-center justify-between rounded-lg border border-border bg-background/60 px-3 py-2.5 text-xs">
              <span className="text-muted-foreground">
                Resolution Photos:{' '}
                <strong className="font-mono text-foreground tabular-nums">
                  {effectiveIssue?.resolutionImages?.length ?? 0}
                </strong>{' '}
                · Progress Notes:{' '}
                <strong className="font-mono text-foreground tabular-nums">
                  {effectiveIssue?.progressNotes?.length ?? 0}
                </strong>
              </span>
              {effectiveIssue && (
                <PriorityIndicator priority={effectiveIssue.priority} />
              )}
            </div>
            <Button
              type="button"
              size="sm"
              disabled={!effectiveIssue || isRunning || isAutoPlaying}
              onClick={() => void runStep6StaffResolve()}
              className="h-8 gap-1.5 bg-teal-600 text-xs text-white hover:bg-teal-500 dark:bg-teal-500 dark:text-slate-950"
            >
              <Wrench className="size-3.5" aria-hidden="true" />
              <span>
                {step6Done
                  ? 'Marked Resolved with Photo'
                  : 'Update In Progress → Resolved'}
              </span>
            </Button>
          </div>
        </DataCard>

        {/* Step 7 */}
        <DataCard
          title="07. Student Receives In-App Notification"
          subtitle="Role: Student Demo Account (Avery Chen) · Check top bell icon too"
          action={<StepStatusBadge done={step7Done} />}
        >
          <div className="space-y-2.5">
            <div className="max-h-32 space-y-2 overflow-y-auto rounded-lg border border-border bg-background/60 p-3">
              {relevantNotifications.slice(0, 3).map((n) => (
                <div
                  key={String(n.id)}
                  className="flex items-start justify-between gap-2 text-xs"
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5 font-medium text-foreground">
                      <Bell
                        className="size-3 shrink-0 text-teal-500"
                        aria-hidden="true"
                      />
                      <span className="truncate">{n.title}</span>
                    </div>
                    <p className="line-clamp-1 text-muted-foreground">
                      {n.message}
                    </p>
                  </div>
                  <span className="shrink-0 font-mono text-[10px] text-muted-foreground">
                    {n.eventType}
                  </span>
                </div>
              ))}
            </div>
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={runStep7StudentCheck}
              className="h-8 gap-1.5 text-xs"
            >
              <Sparkles className="size-3.5 text-teal-500" aria-hidden="true" />
              <span>Switch to Student View</span>
            </Button>
          </div>
        </DataCard>

        {/* Step 8 */}
        <DataCard
          title="08. Dashboard & Analytics Update Automatically"
          subtitle="KPI counters, Recharts trends, and Turing Hall hotspot metrics update live"
          action={<StepStatusBadge done={step8Done} />}
        >
          <div className="space-y-3">
            <div className="grid grid-cols-3 gap-2 rounded-lg border border-border bg-background/60 p-3 text-xs tabular-nums">
              <div>
                <div className="text-muted-foreground">Total Issues</div>
                <div className="font-heading text-base font-semibold text-foreground">
                  {summary.totalIssues}
                </div>
              </div>
              <div>
                <div className="text-muted-foreground">Resolved</div>
                <div className="font-heading text-base font-semibold text-teal-600 dark:text-teal-300">
                  {summary.resolvedIssues} ({summary.resolutionRatePercent}%)
                </div>
              </div>
              <div>
                <div className="text-muted-foreground">Turing Hall</div>
                <div className="font-heading text-base font-semibold text-foreground">
                  {turingMetrics?.totalReports ?? 0} reports
                </div>
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <Button
                type="button"
                size="sm"
                onClick={() => onNavigate('overview')}
                className="h-8 gap-1.5 bg-teal-600 text-xs text-white hover:bg-teal-500 dark:bg-teal-500 dark:text-slate-950"
              >
                <span>Open Dashboard</span>
              </Button>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => onNavigate('analytics')}
                className="h-8 gap-1.5 text-xs"
              >
                <BarChart3 className="size-3.5" aria-hidden="true" />
                <span>Open Analytics</span>
              </Button>
            </div>
          </div>
        </DataCard>
      </div>
    </div>
  );
}

function StepStatusBadge({ done }: { done: boolean }) {
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-[11px] font-medium',
        done
          ? 'border-teal-500/35 bg-teal-500/12 text-teal-600 dark:text-teal-300'
          : 'border-border bg-muted/40 text-muted-foreground'
      )}
    >
      {done && <CheckCircle2 className="size-3" aria-hidden="true" />}
      <span>{done ? 'Completed' : 'Pending'}</span>
    </span>
  );
}
