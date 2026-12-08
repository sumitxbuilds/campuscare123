import { useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  CalendarClock,
  Camera,
  Check,
  CheckCircle2,
  ClipboardCheck,
  Clock3,
  Gauge,
  Image as ImageIcon,
  Loader2,
  MapPin,
  MessageSquarePlus,
  Paperclip,
  RotateCcw,
  ShieldCheck,
  Trash2,
  User,
  UserCheck,
  Wrench,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { DataCard } from '@/src/components/shared/DataCard';
import {
  PriorityIndicator,
  StatusIndicator,
} from '@/src/components/shared/StatusIndicator';
import {
  STAFF_ROSTER,
  WORKSPACE_PERSONAS,
} from '@/src/data/campusCareData';
import {
  calculatePriorityScore,
  mapTierToCasePriority,
} from '@/src/lib/priorityEngine';
import type {
  CareCase,
  CaseStatus,
  IssueImage,
  PriorityOverride,
  ReportSeverityLabel,
  WorkspaceRole,
} from '@/src/types/campuscare';
import { cn } from 'cn';

interface IssueDetailViewProps {
  issue: CareCase;
  allCases: CareCase[];
  activeRole: WorkspaceRole;
  onChangeRole: (role: WorkspaceRole) => void;
  onBack: () => void;
  onVerifyIssue: (caseId: string, note?: string) => Promise<boolean> | void;
  onAssignStaff: (
    caseId: string,
    staffName: string,
    note?: string
  ) => Promise<boolean> | void;
  onTransitionStatus: (
    caseId: string,
    nextStatus: CaseStatus,
    note?: string
  ) => Promise<boolean> | void;
  onAddProgressNote: (
    caseId: string,
    noteText: string
  ) => Promise<boolean> | void;
  onAddResolutionPhoto: (
    caseId: string,
    photo: IssueImage
  ) => Promise<boolean> | void;
  onApplyAdminOverride: (
    caseId: string,
    override: PriorityOverride
  ) => Promise<boolean> | void;
  onClearAdminOverride: (caseId: string) => Promise<boolean> | void;
}

const WORKFLOW_STAGES: Array<{
  status: CaseStatus;
  label: string;
  description: string;
}> = [
  {
    status: 'reported',
    label: 'Reported',
    description: 'Issue logged by student or campus sensor',
  },
  {
    status: 'verified',
    label: 'Verified',
    description: 'Reviewed and confirmed by administrator',
  },
  {
    status: 'assigned',
    label: 'Assigned',
    description: 'Routed to maintenance or support staff',
  },
  {
    status: 'in-progress',
    label: 'In Progress',
    description: 'Active on-site repair or triage underway',
  },
  {
    status: 'resolved',
    label: 'Resolved',
    description: 'Completed with verification & closure notes',
  },
];

const OVERRIDE_TIERS: Array<{
  tier: ReportSeverityLabel;
  defaultScore: number;
}> = [
  { tier: 'Critical', defaultScore: 88 },
  { tier: 'High', defaultScore: 68 },
  { tier: 'Medium', defaultScore: 45 },
  { tier: 'Low', defaultScore: 22 },
];

function ResilientIssuePhoto({
  image,
  tone = 'issue',
}: {
  image: IssueImage;
  tone?: 'issue' | 'resolution';
}) {
  const [failed, setFailed] = useState(false);

  return (
    <figure className="overflow-hidden rounded-xl border border-border bg-background/50">
      <div className="relative aspect-[4/3] w-full overflow-hidden bg-muted">
        {!failed ? (
          <img
            src={image.url}
            alt={image.caption}
            referrerPolicy="no-referrer"
            onError={() => setFailed(true)}
            className="h-full w-full object-cover"
          />
        ) : (
          <div className="flex h-full w-full flex-col items-center justify-center gap-2 bg-gradient-to-br from-[#161618] via-[#18201e] to-[#0e211e] p-4 text-center">
            <ImageIcon
              className="size-8 text-teal-400/70"
              aria-hidden="true"
            />
            <span className="text-xs font-medium text-slate-200">
              {image.caption}
            </span>
          </div>
        )}
      </div>
      <figcaption className="space-y-1 p-3 text-xs">
        <div className="font-medium text-foreground">{image.caption}</div>
        <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-muted-foreground">
          <span>
            {tone === 'resolution' ? 'Verified by ' : 'Uploaded by '}
            {image.uploadedBy}
          </span>
          <span className="font-mono tabular-nums">{image.uploadedAt}</span>
        </div>
      </figcaption>
    </figure>
  );
}

export function IssueDetailView({
  issue,
  allCases,
  activeRole,
  onChangeRole,
  onBack,
  onVerifyIssue,
  onAssignStaff,
  onTransitionStatus,
  onAddProgressNote,
  onAddResolutionPhoto,
  onApplyAdminOverride,
  onClearAdminOverride,
}: IssueDetailViewProps) {
  const breakdown = calculatePriorityScore(issue, allCases);
  const effectivePriority =
    issue.priorityOverride?.priority ??
    (breakdown.tier === 'Critical' ? 'urgent' : issue.priority);

  const [selectedStaff, setSelectedStaff] = useState(
    issue.assignedStaff !== 'Unassigned'
      ? issue.assignedStaff
      : STAFF_ROSTER[0].name
  );
  const [assignmentNote, setAssignmentNote] = useState('');
  const [progressNoteInput, setProgressNoteInput] = useState('');
  const [noteError, setNoteError] = useState('');

  // Resolution photo upload state
  const photoInputRef = useRef<HTMLInputElement | null>(null);
  const [resolutionCaption, setResolutionCaption] = useState('');
  const [pendingPhotoDataUrl, setPendingPhotoDataUrl] = useState<string | null>(
    null
  );
  const [pendingPhotoName, setPendingPhotoName] = useState('');
  const [photoError, setPhotoError] = useState('');
  const [resolveNote, setResolveNote] = useState('');

  // Admin Override state
  const [overrideTier, setOverrideTier] = useState<ReportSeverityLabel>(
    breakdown.tier
  );
  const [overrideScore, setOverrideScore] = useState<number>(
    breakdown.totalScore
  );
  const [overrideReason, setOverrideReason] = useState(
    issue.priorityOverride?.reason ?? ''
  );
  const [overrideError, setOverrideError] = useState('');
  const [isActionBusy, setIsActionBusy] = useState(false);

  useEffect(() => {
    setSelectedStaff(
      issue.assignedStaff !== 'Unassigned'
        ? issue.assignedStaff
        : STAFF_ROSTER[0].name
    );
    setAssignmentNote('');
    setProgressNoteInput('');
    setNoteError('');
    setPendingPhotoDataUrl(null);
    setPendingPhotoName('');
    setResolutionCaption('');
    setPhotoError('');
    setResolveNote('');
    setOverrideTier(breakdown.tier);
    setOverrideScore(breakdown.totalScore);
    setOverrideReason(issue.priorityOverride?.reason ?? '');
    setOverrideError('');
  }, [issue.id]);

  const currentStageIndex = WORKFLOW_STAGES.findIndex(
    (stage) => stage.status === issue.status
  );

  const stageTimestamp = (status: CaseStatus): string | undefined => {
    const fromTimeline = issue.statusTimeline?.find(
      (entry) => entry.status === status
    )?.timestamp;
    if (fromTimeline) return fromTimeline;
    if (status === 'reported') return issue.timestamps?.reportedAt;
    if (status === 'verified') return issue.timestamps?.verifiedAt;
    if (status === 'assigned') return issue.timestamps?.assignedAt;
    if (status === 'in-progress') return issue.timestamps?.inProgressAt;
    if (status === 'resolved') return issue.timestamps?.resolvedAt;
    return undefined;
  };

  const handleSelectResolutionPhoto = (file: File | null) => {
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      setPhotoError('Select a PNG, JPEG, or WebP photo file.');
      return;
    }
    if (file.size > 4 * 1024 * 1024) {
      setPhotoError('Photo size must be under 4 MB.');
      return;
    }
    setPhotoError('');
    setPendingPhotoName(file.name);
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setPendingPhotoDataUrl(reader.result);
      }
    };
    reader.onerror = () => {
      setPhotoError('Unable to read the selected image file. Please try another photo.');
      setPendingPhotoDataUrl(null);
      setPendingPhotoName('');
    };
    reader.readAsDataURL(file);
  };

  const handleClearPendingPhoto = () => {
    setPendingPhotoDataUrl(null);
    setPendingPhotoName('');
    setResolutionCaption('');
    setPhotoError('');
    if (photoInputRef.current) {
      photoInputRef.current.value = '';
    }
  };

  const handleUploadResolutionPhoto = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!pendingPhotoDataUrl) {
      setPhotoError('Choose a resolution verification photo first.');
      return;
    }

    const newImage: IssueImage = {
      id: `RES-${Date.now()}`,
      url: pendingPhotoDataUrl,
      caption:
        resolutionCaption.trim() ||
        `Post-repair verification photo (${pendingPhotoName || 'image'})`,
      uploadedBy: WORKSPACE_PERSONAS[activeRole],
      uploadedAt: 'Just now',
    };

    setIsActionBusy(true);
    try {
      const ok = await onAddResolutionPhoto(issue.id, newImage);
      if (ok !== false) {
        handleClearPendingPhoto();
      }
    } finally {
      setIsActionBusy(false);
    }
  };

  const handleSubmitNote = async (e: React.FormEvent) => {
    e.preventDefault();
    if (progressNoteInput.trim().length < 4) {
      setNoteError('Enter at least 4 characters for the progress note.');
      return;
    }
    setIsActionBusy(true);
    try {
      const ok = await onAddProgressNote(issue.id, progressNoteInput.trim());
      if (ok !== false) {
        setProgressNoteInput('');
        setNoteError('');
      }
    } finally {
      setIsActionBusy(false);
    }
  };

  const handleSaveOverride = async (e: React.FormEvent) => {
    e.preventDefault();
    if (overrideReason.trim().length < 5) {
      setOverrideError(
        'Provide an administrative rationale (at least 5 characters) for audit transparency.'
      );
      return;
    }
    const clampedScore = Math.max(0, Math.min(100, Math.round(overrideScore)));
    setIsActionBusy(true);
    try {
      const ok = await onApplyAdminOverride(issue.id, {
        priority: mapTierToCasePriority(overrideTier),
        tier: overrideTier,
        score: clampedScore,
        reason: overrideReason.trim(),
        overriddenBy: WORKSPACE_PERSONAS[activeRole],
        overriddenAt: 'Just now',
      });
      if (ok !== false) {
        setOverrideError('');
      }
    } finally {
      setIsActionBusy(false);
    }
  };

  const handleResolveIssue = async () => {
    setIsActionBusy(true);
    try {
      if (pendingPhotoDataUrl) {
        const photoOk = await onAddResolutionPhoto(issue.id, {
          id: `RES-${Date.now()}`,
          url: pendingPhotoDataUrl,
          caption:
            resolutionCaption.trim() ||
            `Final resolution verification (${pendingPhotoName || 'photo'})`,
          uploadedBy: WORKSPACE_PERSONAS[activeRole],
          uploadedAt: 'Just now',
        });
        if (photoOk !== false) {
          handleClearPendingPhoto();
        }
      }
      const statusOk = await onTransitionStatus(
        issue.id,
        'resolved',
        resolveNote.trim() ||
          'Work verified complete and issue marked Resolved.'
      );
      if (statusOk !== false) {
        setResolveNote('');
      }
    } finally {
      setIsActionBusy(false);
    }
  };

  const issueImages = issue.images ?? [];
  const resolutionImages = issue.resolutionImages ?? [];
  const progressNotes = issue.progressNotes ?? [];
  const timeline = issue.statusTimeline ?? [];
  const canEditProgress =
    activeRole === 'Administrator' || activeRole === 'Maintenance Worker';

  return (
    <div className="space-y-6">
      {/* Top Bar: Back Navigation + Role Switcher */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={onBack}
          className="h-9 gap-1.5 border-border bg-card text-xs hover:border-teal-500/40"
        >
          <ArrowLeft className="size-3.5" aria-hidden="true" />
          <span>Back to Issue Tracker</span>
        </Button>

        <div
          role="group"
          aria-label="Switch active role on issue details"
          className="inline-flex flex-wrap items-center gap-1 rounded-lg border border-border bg-muted/50 p-1"
        >
          {(
            [
              { role: 'Administrator', icon: ShieldCheck },
              { role: 'Maintenance Worker', icon: Wrench },
              { role: 'Student', icon: User },
            ] as const
          ).map(({ role, icon: Icon }) => {
            const active = activeRole === role;
            return (
              <button
                key={role}
                type="button"
                onClick={() => onChangeRole(role)}
                className={cn(
                  'inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium whitespace-nowrap transition-colors',
                  active
                    ? 'bg-teal-500/18 text-teal-700 dark:text-teal-300 ring-1 ring-teal-500/35'
                    : 'text-muted-foreground hover:text-foreground'
                )}
              >
                <Icon className="size-3.5" aria-hidden="true" />
                <span>{role}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Issue Header Summary Card */}
      <section className="rounded-xl border border-border bg-card p-6">
        <div className="flex flex-col justify-between gap-5 lg:flex-row lg:items-start">
          <div className="space-y-2.5">
            <div className="flex flex-wrap items-center gap-2.5 text-xs">
              <span className="font-mono font-semibold text-teal-600 dark:text-teal-300">
                {issue.id}
              </span>
              <span aria-hidden="true" className="text-slate-600">
                ·
              </span>
              <span className="text-muted-foreground">{issue.category}</span>
              <span aria-hidden="true" className="text-slate-600">
                ·
              </span>
              <span className="text-muted-foreground">
                Reported {issue.timestamps?.reportedAt ?? issue.submittedAt}
              </span>
            </div>

            <h1 className="font-heading text-2xl font-semibold tracking-tight text-foreground">
              {issue.title}
            </h1>

            <p className="max-w-3xl text-sm leading-relaxed text-muted-foreground">
              {issue.description}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3 shrink-0 lg:flex-col lg:items-end">
            <StatusIndicator status={issue.status} />
            <div className="flex items-center gap-2">
              <span className="font-mono text-sm font-semibold text-foreground tabular-nums">
                {breakdown.totalScore}/100
              </span>
              <PriorityIndicator priority={effectivePriority} />
            </div>
          </div>
        </div>

        {/* Key Metadata Strip */}
        <div className="mt-5 grid grid-cols-1 gap-4 border-t border-border pt-4 text-xs sm:grid-cols-2 lg:grid-cols-4">
          <div className="space-y-1">
            <span className="inline-flex items-center gap-1.5 text-muted-foreground">
              <MapPin className="size-3.5 text-teal-400" aria-hidden="true" />
              <span>Location</span>
            </span>
            <div className="font-medium text-foreground">
              {issue.campusZone}
              {issue.locationDetail ? ` · ${issue.locationDetail}` : ''}
            </div>
          </div>

          <div className="space-y-1">
            <span className="inline-flex items-center gap-1.5 text-muted-foreground">
              <User className="size-3.5 text-teal-400" aria-hidden="true" />
              <span>Reporter</span>
            </span>
            <div className="font-medium text-foreground">{issue.reporter}</div>
          </div>

          <div className="space-y-1">
            <span className="inline-flex items-center gap-1.5 text-muted-foreground">
              <UserCheck
                className="size-3.5 text-teal-400"
                aria-hidden="true"
              />
              <span>Assigned Staff</span>
            </span>
            <div
              className={cn(
                'font-medium',
                issue.assignedStaff === 'Unassigned'
                  ? 'text-amber-600 dark:text-amber-300'
                  : 'text-foreground'
              )}
            >
              {issue.assignedStaff}
            </div>
          </div>

          <div className="space-y-1">
            <span className="inline-flex items-center gap-1.5 text-muted-foreground">
              <CalendarClock
                className="size-3.5 text-teal-400"
                aria-hidden="true"
              />
              <span>Last Updated</span>
            </span>
            <div className="font-mono font-medium text-foreground tabular-nums">
              {issue.timestamps?.updatedAt ?? issue.submittedAt}
            </div>
          </div>
        </div>
      </section>

      {/* 5-Stage Workflow Progress & Status Timeline */}
      <DataCard
        title="Workflow Status Timeline"
        subtitle="Reported → Verified → Assigned → In Progress → Resolved"
      >
        <div className="space-y-6">
          {/* 5-Step Horizontal Stepper */}
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-5">
            {WORKFLOW_STAGES.map((stage, idx) => {
              const isCompleted = idx < currentStageIndex;
              const isCurrent = idx === currentStageIndex;
              const ts = stageTimestamp(stage.status);

              return (
                <div
                  key={stage.status}
                  className={cn(
                    'rounded-xl border p-3.5 transition-colors',
                    isCurrent
                      ? 'border-teal-500/45 bg-teal-500/12'
                      : isCompleted
                        ? 'border-emerald-500/30 bg-emerald-500/[0.06]'
                        : 'border-border bg-background/40 opacity-75'
                  )}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono text-[11px] font-semibold text-muted-foreground tabular-nums">
                      0{idx + 1}
                    </span>
                    {isCompleted || (isCurrent && stage.status === 'resolved') ? (
                      <CheckCircle2
                        className="size-4 text-emerald-500"
                        aria-hidden="true"
                      />
                    ) : isCurrent ? (
                      <Clock3
                        className="size-4 text-teal-400"
                        aria-hidden="true"
                      />
                    ) : (
                      <span className="text-[11px] text-muted-foreground">
                        Pending
                      </span>
                    )}
                  </div>
                  <div className="mt-1.5 font-heading text-sm font-semibold text-foreground">
                    {stage.label}
                  </div>
                  <p className="mt-0.5 text-[11px] leading-snug text-muted-foreground">
                    {stage.description}
                  </p>
                  <div className="mt-2 font-mono text-[11px] text-teal-600 dark:text-teal-300 tabular-nums">
                    {ts ?? '—'}
                  </div>
                </div>
              );
            })}
          </div>

          {/* Chronological Timeline Audit Feed */}
          <div className="space-y-2.5 border-t border-border pt-4">
            <h3 className="text-xs font-medium text-muted-foreground">
              Status Transition Audit Log ({timeline.length})
            </h3>
            <div className="space-y-2">
              {timeline.map((entry, idx) => (
                <div
                  key={`${entry.status}-${idx}`}
                  className="flex flex-col justify-between gap-2 rounded-lg border border-border bg-background/45 px-3.5 py-2.5 text-xs sm:flex-row sm:items-center"
                >
                  <div className="space-y-0.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-semibold text-foreground">
                        {entry.label}
                      </span>
                      <span aria-hidden="true" className="text-slate-600">
                        ·
                      </span>
                      <span className="text-muted-foreground">
                        {entry.actor} ({entry.actorRole})
                      </span>
                    </div>
                    {entry.note && (
                      <p className="text-muted-foreground">{entry.note}</p>
                    )}
                  </div>
                  <span className="font-mono text-[11px] text-muted-foreground tabular-nums whitespace-nowrap shrink-0">
                    {entry.timestamp}
                  </span>
                </div>
              ))}
            </div>
          </div>
        </div>
      </DataCard>

      {/* Main 2-Column Details Workspace */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Left Column: Issue Photos, Resolution Photos, Progress Notes, Supporting Evidence */}
        <div className="space-y-6 lg:col-span-7">
          {/* Reported Issue Photos */}
          <DataCard
            title="Reported Issue Photos"
            subtitle="Images uploaded with the original campus report"
          >
            {issueImages.length === 0 ? (
              <div className="flex flex-col items-center justify-center rounded-lg border border-dashed border-border bg-background/40 px-4 py-8 text-center">
                <ImageIcon
                  className="mb-2 size-7 text-muted-foreground/60"
                  aria-hidden="true"
                />
                <div className="text-xs font-medium text-foreground">
                  No photo attached to initial report
                </div>
                <p className="mt-1 text-[11px] text-muted-foreground">
                  Students can attach photos when filing an issue or adding supporting evidence.
                </p>
              </div>
            ) : (
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                {issueImages.map((img) => (
                  <ResilientIssuePhoto key={img.id} image={img} tone="issue" />
                ))}
              </div>
            )}
          </DataCard>

          {/* Resolution Photos */}
          <DataCard
            title="Resolution Photos"
            subtitle="Post-repair visual proof uploaded by maintenance staff or administrators"
          >
            <div className="space-y-4">
              {resolutionImages.length === 0 ? (
                <div className="flex flex-col items-center justify-center rounded-lg border border-dashed border-border bg-background/40 px-4 py-8 text-center">
                  <Camera
                    className="mb-2 size-7 text-teal-500/65"
                    aria-hidden="true"
                  />
                  <div className="text-xs font-medium text-foreground">
                    {issue.status === 'resolved'
                      ? 'Resolved without attached verification photo'
                      : 'Awaiting resolution verification photo'}
                  </div>
                  <p className="mt-1 max-w-sm text-[11px] text-muted-foreground">
                    Maintenance workers can upload a completed repair photo below before or when marking this issue Resolved.
                  </p>
                </div>
              ) : (
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  {resolutionImages.map((img) => (
                    <ResilientIssuePhoto
                      key={img.id}
                      image={img}
                      tone="resolution"
                    />
                  ))}
                </div>
              )}

              {canEditProgress && (
                <form
                  onSubmit={handleUploadResolutionPhoto}
                  className="space-y-3 rounded-xl border border-border bg-muted/25 p-4"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-foreground">
                      Upload Resolution Photo
                    </span>
                    <span className="text-[11px] text-muted-foreground">
                      {activeRole}
                    </span>
                  </div>

                  <input
                    ref={photoInputRef}
                    type="file"
                    accept="image/png,image/jpeg,image/webp"
                    onChange={(e) =>
                      handleSelectResolutionPhoto(e.target.files?.[0] ?? null)
                    }
                    className="sr-only"
                    aria-label="Upload resolution verification photo"
                  />

                  <div className="flex flex-wrap items-center gap-2.5">
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => photoInputRef.current?.click()}
                      className="h-8 gap-1.5 border-border bg-background/70 text-xs hover:border-teal-500/40"
                    >
                      <Camera className="size-3.5" aria-hidden="true" />
                      <span>
                        {pendingPhotoName
                          ? `Selected: ${pendingPhotoName}`
                          : 'Choose Repair Photo'}
                      </span>
                    </Button>

                    {pendingPhotoDataUrl && (
                      <>
                        <Button
                          type="submit"
                          size="sm"
                          disabled={isActionBusy}
                          className="h-8 gap-1.5 bg-teal-500 text-xs font-semibold text-slate-950 hover:bg-teal-400 disabled:opacity-60"
                        >
                          {isActionBusy ? (
                            <Loader2 className="size-3.5 animate-spin" aria-hidden="true" />
                          ) : (
                            <Check className="size-3.5" aria-hidden="true" />
                          )}
                          <span>Save Photo to Issue</span>
                        </Button>
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          disabled={isActionBusy}
                          onClick={handleClearPendingPhoto}
                          className="h-8 gap-1 text-xs text-rose-600 hover:bg-rose-500/10 dark:text-rose-400"
                        >
                          <Trash2 className="size-3.5" aria-hidden="true" />
                          <span>Remove</span>
                        </Button>
                      </>
                    )}
                  </div>

                  {pendingPhotoDataUrl && (
                    <div className="space-y-2">
                      <img
                        src={pendingPhotoDataUrl}
                        alt="Pending resolution photo preview"
                        className="max-h-40 w-full rounded-lg border border-border object-cover"
                      />
                      <Input
                        value={resolutionCaption}
                        onChange={(e) => setResolutionCaption(e.target.value)}
                        placeholder="Caption (e.g., Replaced damaged ballast and verified walkway lighting)"
                        className="h-8 border-border bg-background/70 text-xs"
                      />
                    </div>
                  )}

                  {photoError && (
                    <p className="text-xs text-rose-400" role="alert">
                      {photoError}
                    </p>
                  )}
                </form>
              )}
            </div>
          </DataCard>

          {/* Progress Notes Thread */}
          <DataCard
            title="Progress Notes & Field Updates"
            subtitle="Chronological maintenance logs, diagnostics, and coordination notes"
          >
            <div className="space-y-4">
              {progressNotes.length === 0 ? (
                <div className="rounded-lg border border-border bg-background/40 px-4 py-5 text-xs text-muted-foreground">
                  No progress notes logged yet. Updates from administrators and assigned maintenance staff will appear here.
                </div>
              ) : (
                <div className="space-y-2.5">
                  {progressNotes.map((note) => (
                    <div
                      key={note.id}
                      className="rounded-lg border border-border bg-background/45 p-3.5 text-xs"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-semibold text-foreground">
                            {note.author}
                          </span>
                          <span aria-hidden="true" className="text-slate-600">
                            ·
                          </span>
                          <span className="text-muted-foreground">
                            {note.authorRole}
                          </span>
                        </div>
                        <span className="font-mono text-[11px] text-muted-foreground tabular-nums">
                          {note.timestamp}
                        </span>
                      </div>
                      <p className="mt-1.5 leading-relaxed text-foreground/90">
                        {note.note}
                      </p>
                    </div>
                  ))}
                </div>
              )}

              {canEditProgress && (
                <form
                  onSubmit={handleSubmitNote}
                  className="space-y-2.5 border-t border-border pt-4"
                >
                  <label
                    htmlFor="add-progress-note"
                    className="inline-flex items-center gap-1.5 text-xs font-medium text-foreground"
                  >
                    <MessageSquarePlus
                      className="size-3.5 text-teal-400"
                      aria-hidden="true"
                    />
                    <span>Post Progress Note ({activeRole})</span>
                  </label>
                  <textarea
                    id="add-progress-note"
                    rows={2}
                    value={progressNoteInput}
                    onChange={(e) => {
                      setProgressNoteInput(e.target.value);
                      if (noteError) setNoteError('');
                    }}
                    placeholder="Log inspection findings, parts ordered, or student coordination update..."
                    className="w-full rounded-lg border border-border bg-background/70 px-3 py-2 text-xs text-foreground placeholder:text-slate-500 focus:border-teal-400 focus:outline-none focus:ring-2 focus:ring-teal-400/25"
                  />
                  {noteError && (
                    <p className="text-xs text-rose-400" role="alert">
                      {noteError}
                    </p>
                  )}
                  <Button
                    type="submit"
                    size="sm"
                    variant="outline"
                    disabled={isActionBusy}
                    className="h-8 gap-1.5 border-teal-500/35 bg-teal-500/10 text-xs font-medium text-teal-700 dark:text-teal-300 hover:bg-teal-500/20 disabled:opacity-60"
                  >
                    {isActionBusy ? (
                      <Loader2 className="size-3.5 animate-spin" aria-hidden="true" />
                    ) : (
                      <MessageSquarePlus
                        className="size-3.5"
                        aria-hidden="true"
                      />
                    )}
                    <span>Add Progress Note</span>
                  </Button>
                </form>
              )}
            </div>
          </DataCard>

          {/* Corroborating Student Evidence */}
          {issue.supportingEvidence && issue.supportingEvidence.length > 0 && (
            <DataCard
              title={`Supporting Evidence (${issue.supportingEvidence.length})`}
              subtitle="Additional student reports merged to prevent duplicates"
            >
              <div className="space-y-2.5">
                {issue.supportingEvidence.map((ev) => (
                  <div
                    key={ev.id}
                    className="rounded-lg border border-border bg-background/45 p-3 text-xs"
                  >
                    <div className="flex items-center justify-between gap-2 text-[11px] text-muted-foreground">
                      <span className="inline-flex items-center gap-1.5 font-medium text-foreground">
                        <Paperclip
                          className="size-3 text-teal-400"
                          aria-hidden="true"
                        />
                        <span>{ev.locationNote}</span>
                      </span>
                      <span className="font-mono tabular-nums">
                        {ev.submittedAt}
                      </span>
                    </div>
                    <p className="mt-1 text-muted-foreground">{ev.note}</p>
                  </div>
                ))}
              </div>
            </DataCard>
          )}
        </div>

        {/* Right Column: Role Actions & Transparent Priority Engine */}
        <div className="space-y-6 lg:col-span-5">
          {/* Role-Specific Actions */}
          <DataCard
            title="Workflow & Role Actions"
            subtitle={`Active persona: ${WORKSPACE_PERSONAS[activeRole]}`}
          >
            {activeRole === 'Administrator' && (
              <div className="space-y-4">
                {issue.status === 'reported' && (
                  <div className="space-y-2 rounded-lg border border-sky-500/30 bg-sky-500/10 p-3.5">
                    <div className="text-xs font-semibold text-sky-700 dark:text-sky-300">
                      Step 1: Verify Incoming Report
                    </div>
                    <p className="text-xs text-muted-foreground">
                      Confirm validity, building location, and safety impact before staff dispatch.
                    </p>
                    <Button
                      type="button"
                      size="sm"
                      disabled={isActionBusy}
                      onClick={() => {
                        setIsActionBusy(true);
                        void Promise.resolve(
                          onVerifyIssue(
                            issue.id,
                            'Report verified by campus administrator.'
                          )
                        ).finally(() => setIsActionBusy(false));
                      }}
                      className="h-8 w-full gap-1.5 bg-teal-500 text-xs font-semibold text-slate-950 hover:bg-teal-400 disabled:opacity-60"
                    >
                      <ClipboardCheck
                        className="size-3.5"
                        aria-hidden="true"
                      />
                      <span>Verify Issue (Reported → Verified)</span>
                    </Button>
                  </div>
                )}

                <div className="space-y-2.5 rounded-lg border border-border bg-background/50 p-3.5">
                  <div className="text-xs font-semibold text-foreground">
                    Assign Maintenance / Support Staff
                  </div>
                  <Select
                    value={selectedStaff}
                    onValueChange={(val) => {
                      if (val) setSelectedStaff(val);
                    }}
                  >
                    <SelectTrigger className="h-9 w-full border-border bg-background/70 text-xs">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent className="border-border bg-popover">
                      {STAFF_ROSTER.map((staff) => (
                        <SelectItem key={staff.id} value={staff.name}>
                          {staff.name}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  <Input
                    value={assignmentNote}
                    onChange={(e) => setAssignmentNote(e.target.value)}
                    placeholder="Dispatch instruction (optional)..."
                    className="h-8 border-border bg-background/70 text-xs"
                  />
                  <Button
                    type="button"
                    size="sm"
                    disabled={isActionBusy}
                    onClick={() => {
                      setIsActionBusy(true);
                      void Promise.resolve(
                        onAssignStaff(
                          issue.id,
                          selectedStaff,
                          assignmentNote.trim() || undefined
                        )
                      )
                        .then((ok) => {
                          if (ok !== false) setAssignmentNote('');
                        })
                        .finally(() => setIsActionBusy(false));
                    }}
                    className="h-8 w-full gap-1.5 bg-teal-500 text-xs font-semibold text-slate-950 hover:bg-teal-400 disabled:opacity-60"
                  >
                    <UserCheck className="size-3.5" aria-hidden="true" />
                    <span>
                      {issue.assignedStaff === 'Unassigned'
                        ? 'Assign Staff & Move to Assigned'
                        : 'Reassign Staff'}
                    </span>
                  </Button>
                </div>

                <div className="space-y-2 border-t border-border pt-3">
                  <div className="text-xs font-medium text-muted-foreground">
                    Transition Workflow Stage
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    {WORKFLOW_STAGES.map((stage) => {
                      const isCurrent = issue.status === stage.status;
                      return (
                        <Button
                          key={stage.status}
                          type="button"
                          size="xs"
                          variant={isCurrent ? 'default' : 'outline'}
                          disabled={isCurrent || isActionBusy}
                          onClick={() => {
                            setIsActionBusy(true);
                            void Promise.resolve(
                              onTransitionStatus(issue.id, stage.status)
                            ).finally(() => setIsActionBusy(false));
                          }}
                          className={
                            isCurrent
                              ? 'h-8 bg-teal-500 font-semibold text-slate-950 opacity-100'
                              : 'h-8 border-border bg-background/60 text-xs hover:border-teal-500/40 hover:bg-teal-500/10'
                          }
                        >
                          {stage.label}
                        </Button>
                      );
                    })}
                  </div>
                </div>
              </div>
            )}

            {activeRole === 'Maintenance Worker' && (
              <div className="space-y-4">
                {issue.status === 'assigned' && (
                  <Button
                    type="button"
                    size="sm"
                    disabled={isActionBusy}
                    onClick={() => {
                      setIsActionBusy(true);
                      void Promise.resolve(
                        onTransitionStatus(
                          issue.id,
                          'in-progress',
                          'Maintenance technician arrived on-site and began diagnostics.'
                        )
                      ).finally(() => setIsActionBusy(false));
                    }}
                    className="h-9 w-full gap-1.5 bg-teal-500 text-xs font-semibold text-slate-950 hover:bg-teal-400 disabled:opacity-60"
                  >
                    <Wrench className="size-3.5" aria-hidden="true" />
                    <span>Start Repair (Assigned → In Progress)</span>
                  </Button>
                )}

                {issue.status !== 'resolved' && (
                  <div className="space-y-2.5 rounded-lg border border-emerald-500/30 bg-emerald-500/[0.06] p-3.5">
                    <div className="text-xs font-semibold text-emerald-700 dark:text-emerald-300">
                      Complete &amp; Resolve Work Order
                    </div>
                    <textarea
                      rows={2}
                      value={resolveNote}
                      onChange={(e) => setResolveNote(e.target.value)}
                      placeholder="Summarize completed repair & verification checks..."
                      className="w-full rounded-lg border border-border bg-background/70 px-3 py-2 text-xs text-foreground placeholder:text-slate-500 focus:border-teal-400 focus:outline-none"
                    />
                    <Button
                      type="button"
                      size="sm"
                      disabled={isActionBusy}
                      onClick={() => void handleResolveIssue()}
                      className="h-9 w-full gap-1.5 bg-emerald-500 text-xs font-semibold text-slate-950 hover:bg-emerald-400 disabled:opacity-60"
                    >
                      {isActionBusy ? (
                        <Loader2 className="size-3.5 animate-spin" aria-hidden="true" />
                      ) : (
                        <CheckCircle2 className="size-3.5" aria-hidden="true" />
                      )}
                      <span>Mark Issue Resolved</span>
                    </Button>
                  </div>
                )}

                {issue.status === 'resolved' && (
                  <div className="rounded-lg border border-emerald-500/30 bg-emerald-500/10 p-3.5 text-xs text-emerald-700 dark:text-emerald-300">
                    Work order resolved on{' '}
                    <span className="font-mono">
                      {issue.timestamps?.resolvedAt ?? issue.timestamps?.updatedAt}
                    </span>
                    . Upload additional verification photos on the left if needed.
                  </div>
                )}
              </div>
            )}

            {activeRole === 'Student' && (
              <div className="space-y-3 text-xs">
                <div className="rounded-lg border border-teal-500/30 bg-teal-500/[0.07] p-3.5">
                  <div className="font-semibold text-teal-700 dark:text-teal-300">
                    Live Student Report Tracking
                  </div>
                  <p className="mt-1 leading-relaxed text-muted-foreground">
                    {issue.status === 'reported' &&
                      'Your report has been received and is awaiting administrator verification.'}
                    {issue.status === 'verified' &&
                      'Your report is verified and queued for staff assignment.'}
                    {issue.status === 'assigned' &&
                      `Assigned to ${issue.assignedStaff}. Dispatch is scheduled.`}
                    {issue.status === 'in-progress' &&
                      `${issue.assignedStaff} is actively working on this issue. Check Progress Notes for live updates.`}
                    {issue.status === 'resolved' &&
                      'This issue has been marked Resolved. Inspect the Resolution Photos and field notes for verification.'}
                  </p>
                </div>

                <div className="flex items-center justify-between border-t border-border pt-2.5 text-muted-foreground">
                  <span>Corroborating Reports</span>
                  <span className="font-mono font-medium text-foreground tabular-nums">
                    {breakdown.factors.similarReportsCount} linked
                  </span>
                </div>
              </div>
            )}
          </DataCard>

          {/* Transparent Priority Engine (0-100) + Admin Override */}
          <DataCard
            title="Transparent Priority Engine"
            subtitle="Explainable 0–100 score across severity, safety, corroboration, and age"
            action={
              <span className="inline-flex items-center gap-1 font-mono text-sm font-semibold text-teal-600 dark:text-teal-300 tabular-nums">
                <Gauge className="size-4" aria-hidden="true" />
                <span>{breakdown.totalScore}/100</span>
              </span>
            }
          >
            <div className="space-y-4">
              <div className="space-y-2.5 text-xs">
                {[
                  {
                    label: 'Issue Severity',
                    pts: breakdown.factors.severityPoints,
                    max: 35,
                    detail: `${issue.priority.toUpperCase()} base tier`,
                  },
                  {
                    label: 'Safety Risk',
                    pts: breakdown.factors.safetyRiskPoints,
                    max: 30,
                    detail: breakdown.factors.safetyRiskReason,
                  },
                  {
                    label: 'Similar Reports',
                    pts: breakdown.factors.similarReportsPoints,
                    max: 20,
                    detail: `${breakdown.factors.similarReportsCount} corroborating report${breakdown.factors.similarReportsCount === 1 ? '' : 's'}`,
                  },
                  {
                    label: 'Issue Age',
                    pts: breakdown.factors.issueAgePoints,
                    max: 15,
                    detail:
                      issue.status === 'resolved'
                        ? 'Resolved (0 escalation)'
                        : `${breakdown.factors.issueAgeHours}h open`,
                  },
                ].map((factor) => (
                  <div key={factor.label} className="space-y-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-medium text-foreground">
                        {factor.label}
                      </span>
                      <span className="font-mono text-muted-foreground tabular-nums">
                        {factor.pts} / {factor.max} pts
                      </span>
                    </div>
                    <div className="h-1.5 w-full overflow-hidden rounded-full bg-secondary">
                      <div
                        className="h-full rounded-full bg-teal-400 transition-all duration-300"
                        style={{
                          width: `${Math.round((factor.pts / factor.max) * 100)}%`,
                        }}
                      />
                    </div>
                    <p className="text-[11px] text-muted-foreground">
                      {factor.detail}
                    </p>
                  </div>
                ))}
              </div>

              <p className="border-t border-border pt-3 text-xs leading-relaxed text-muted-foreground">
                {breakdown.explanation}
              </p>

              {breakdown.isOverridden && breakdown.override && (
                <div className="rounded-lg border border-amber-500/30 bg-amber-500/10 p-3 text-xs">
                  <div className="flex items-center justify-between gap-2 font-medium text-amber-700 dark:text-amber-300">
                    <span>
                      Admin Override: {breakdown.override.tier} (
                      {breakdown.override.score}/100)
                    </span>
                    {activeRole === 'Administrator' && (
                      <Button
                        type="button"
                        variant="ghost"
                        size="xs"
                        onClick={() => onClearAdminOverride(issue.id)}
                        className="h-6 gap-1 px-2 text-[11px] text-amber-700 dark:text-amber-300 hover:bg-amber-500/15"
                      >
                        <RotateCcw className="size-3" aria-hidden="true" />
                        <span>Clear</span>
                      </Button>
                    )}
                  </div>
                  <p className="mt-1 text-amber-800/90 dark:text-amber-200/85">
                    {breakdown.override.reason}
                  </p>
                </div>
              )}

              {activeRole === 'Administrator' && (
                <form
                  onSubmit={handleSaveOverride}
                  className="space-y-3 border-t border-border pt-3"
                >
                  <div className="text-xs font-semibold text-foreground">
                    Administrator Score Override
                  </div>
                  <div className="grid grid-cols-4 gap-1 rounded-lg border border-border bg-background/60 p-1">
                    {OVERRIDE_TIERS.map((item) => {
                      const active = overrideTier === item.tier;
                      return (
                        <button
                          key={item.tier}
                          type="button"
                          onClick={() => {
                            setOverrideTier(item.tier);
                            setOverrideScore(item.defaultScore);
                          }}
                          className={cn(
                            'rounded-md py-1 text-[11px] font-medium transition-colors',
                            active
                              ? 'bg-teal-500/20 text-teal-700 dark:text-teal-300 ring-1 ring-teal-500/35'
                              : 'text-muted-foreground hover:text-foreground'
                          )}
                        >
                          {item.tier}
                        </button>
                      );
                    })}
                  </div>
                  <div className="grid grid-cols-3 gap-2">
                    <Input
                      type="number"
                      min={0}
                      max={100}
                      value={overrideScore}
                      onChange={(e) =>
                        setOverrideScore(Number(e.target.value) || 0)
                      }
                      aria-label="Override priority score"
                      className="col-span-1 h-8 border-border bg-background/70 font-mono text-xs tabular-nums"
                    />
                    <Input
                      value={overrideReason}
                      onChange={(e) => {
                        setOverrideReason(e.target.value);
                        if (overrideError) setOverrideError('');
                      }}
                      placeholder="Override rationale *"
                      aria-label="Override rationale"
                      className="col-span-2 h-8 border-border bg-background/70 text-xs"
                    />
                  </div>
                  {overrideError && (
                    <p className="text-xs text-rose-400" role="alert">
                      {overrideError}
                    </p>
                  )}
                  <Button
                    type="submit"
                    variant="outline"
                    size="sm"
                    className="h-8 w-full border-teal-500/35 bg-teal-500/10 text-xs font-medium text-teal-700 dark:text-teal-300 hover:bg-teal-500/20"
                  >
                    Apply Score Override
                  </Button>
                </form>
              )}
            </div>
          </DataCard>
        </div>
      </div>
    </div>
  );
}
