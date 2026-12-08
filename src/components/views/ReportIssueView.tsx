import { useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  CopyCheck,
  Cpu,
  Database,
  ImagePlus,
  Loader2,
  MapPin,
  Paperclip,
  RotateCcw,
  Trash2,
  Upload,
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
import { PageHeader } from '@/src/components/shared/PageHeader';
import { PriorityIndicator } from '@/src/components/shared/StatusIndicator';
import { DEMO_WALKTHROUGH_SAMPLE } from '@/src/data/campusCareData';
import { findDuplicateCandidates } from '@/src/lib/priorityEngine';
import {
  analyzeReportIntake,
  mapSeverityLabelToPriority,
} from '@/src/lib/reportApi';
import type {
  CareCase,
  ReportAnalysisResult,
  ReportSeverityLabel,
  SupportCategory,
  SupportingEvidence,
} from '@/src/types/campuscare';
import { cn } from 'cn';

interface ReportIssueViewProps {
  cases: CareCase[];
  isAuthenticated?: boolean;
  onSubmitReport: (newCase: CareCase) => Promise<CareCase | null> | void;
  onAttachEvidence: (
    caseId: string,
    evidence: SupportingEvidence,
    imageAttachment?: { imageBase64?: string; imageMimeType?: string }
  ) => Promise<boolean> | void;
  onResetDemoStorage: () => void;
  onViewDashboard: () => void;
}

const BUILDINGS = [
  'Turing Hall',
  'Memorial Union',
  'North Quad Residence',
  'Engineering Library',
  'West Hall Commons',
  'South Pavilion',
];

const CATEGORIES: SupportCategory[] = [
  'Facilities & HVAC',
  'Campus Lighting & Access',
  'Mental Health',
  'Medical Triage',
  'Housing & Safety',
  'Academic Stress',
  'Peer Support',
];

const SEVERITIES: ReportSeverityLabel[] = ['Critical', 'High', 'Medium', 'Low'];

const TEAM_BY_CATEGORY: Record<SupportCategory, string> = {
  'Facilities & HVAC': 'Facilities Dispatch · Crew B',
  'Campus Lighting & Access': 'Campus Safety & Access Team',
  'Mental Health': 'Dr. Maya Lin · Campus Wellness',
  'Medical Triage': 'Nurse Practitioner Patel',
  'Housing & Safety': 'Jordan Alvarez, MSW',
  'Academic Stress': 'Elena Rostova, LPC',
  'Peer Support': 'Samira Okafor',
};

export function ReportIssueView({
  cases,
  isAuthenticated = false,
  onSubmitReport,
  onAttachEvidence,
  onResetDemoStorage,
  onViewDashboard,
}: ReportIssueViewProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [building, setBuilding] = useState(BUILDINGS[0]);
  const [locationDetail, setLocationDetail] = useState('');
  const [initialNotes, setInitialNotes] = useState('');

  // Uploaded image state
  const [imagePreviewUrl, setImagePreviewUrl] = useState<string | null>(null);
  const [imageBase64, setImageBase64] = useState<string | undefined>(undefined);
  const [imageMimeType, setImageMimeType] = useState<string | undefined>(
    undefined
  );
  const [fileName, setFileName] = useState<string | undefined>(undefined);
  const [fileSizeKb, setFileSizeKb] = useState<number | null>(null);

  // Editable classification / AI suggestions
  const [title, setTitle] = useState('');
  const [category, setCategory] =
    useState<SupportCategory>('Facilities & HVAC');
  const [severity, setSeverity] = useState<ReportSeverityLabel>('Medium');
  const [finalDescription, setFinalDescription] = useState('');
  const [assignedTeam, setAssignedTeam] = useState(
    TEAM_BY_CATEGORY['Facilities & HVAC']
  );

  // Analysis & Validation state
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [attachingCaseId, setAttachingCaseId] = useState<string | null>(null);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [analysisResult, setAnalysisResult] =
    useState<ReportAnalysisResult | null>(null);
  const [analysisError, setAnalysisError] = useState<string | null>(null);
  const [formErrors, setFormErrors] = useState<Record<string, string>>({});
  const [submittedCase, setSubmittedCase] = useState<CareCase | null>(null);
  const [attachedToTarget, setAttachedToTarget] = useState<{
    caseId: string;
    title: string;
    note: string;
  } | null>(null);

  const activeDescriptionForMatching =
    finalDescription.trim() || initialNotes.trim();

  const duplicateCandidates = useMemo(
    () =>
      findDuplicateCandidates(
        {
          building,
          locationDetail,
          category,
          description: activeDescriptionForMatching,
        },
        cases
      ),
    [building, locationDetail, category, activeDescriptionForMatching, cases]
  );

  const handleFileChange = (file: File | null) => {
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      setAnalysisError('Please upload a PNG, JPEG, or WebP image file.');
      return;
    }
    if (file.size > 4 * 1024 * 1024) {
      setAnalysisError('Image must be under 4 MB for fast intake analysis.');
      return;
    }

    setAnalysisError(null);
    setFileName(file.name);
    setFileSizeKb(Math.round(file.size / 1024));

    const reader = new FileReader();
    reader.onload = () => {
      const dataUrl = String(reader.result ?? '');
      setImagePreviewUrl(dataUrl);
      const commaIdx = dataUrl.indexOf(',');
      if (commaIdx !== -1) {
        setImageBase64(dataUrl.slice(commaIdx + 1));
        setImageMimeType(file.type);
      }
    };
    reader.onerror = () => {
      setAnalysisError('Unable to read the selected image file. Please try another photo.');
      handleRemoveImage();
    };
    reader.readAsDataURL(file);
  };

  const handleRemoveImage = () => {
    setImagePreviewUrl(null);
    setImageBase64(undefined);
    setImageMimeType(undefined);
    setFileName(undefined);
    setFileSizeKb(null);
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
  };

  const applySuggestionToForm = (result: ReportAnalysisResult) => {
    setCategory(result.category);
    setSeverity(result.suggestedSeverity);
    setTitle(result.generatedTitle);
    setFinalDescription(result.generatedDescription);
    setAssignedTeam(result.recommendedTeam);
  };

  const handleRunAnalysis = async () => {
    const notesForAnalysis = finalDescription.trim() || initialNotes.trim();
    if (!imageBase64 && notesForAnalysis.length < 3) {
      setAnalysisError(
        'Upload an image or type a short problem description first so AI can classify it.'
      );
      return;
    }

    setAnalysisError(null);
    setIsAnalyzing(true);
    try {
      const result = await analyzeReportIntake({
        imageBase64,
        imageMimeType,
        fileName,
        building,
        locationDetail: locationDetail.trim(),
        notes: notesForAnalysis,
      });

      setAnalysisResult(result);
      applySuggestionToForm(result);
    } finally {
      setIsAnalyzing(false);
    }
  };

  const handleLoadSampleScenario = async () => {
    setAnalysisError(null);
    setFormErrors({});
    setBuilding(DEMO_WALKTHROUGH_SAMPLE.building);
    setLocationDetail(DEMO_WALKTHROUGH_SAMPLE.locationDetail);
    setInitialNotes(DEMO_WALKTHROUGH_SAMPLE.notes);

    let loadedBase64: string | undefined;
    let loadedMime: string | undefined;

    try {
      const resp = await fetch(DEMO_WALKTHROUGH_SAMPLE.imageUrl);
      const blob = await resp.blob();
      const dataUrl = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result || ''));
        reader.onerror = () => reject(new Error('Failed to read sample image'));
        reader.readAsDataURL(blob);
      });
      const commaIdx = dataUrl.indexOf(',');
      if (commaIdx !== -1) {
        loadedMime = blob.type || 'image/jpeg';
        loadedBase64 = dataUrl.slice(commaIdx + 1);
        setImagePreviewUrl(dataUrl);
        setImageMimeType(loadedMime);
        setImageBase64(loadedBase64);
        setFileName(DEMO_WALKTHROUGH_SAMPLE.fileName);
        setFileSizeKb(Math.max(1, Math.round(blob.size / 1024)));
      }
    } catch {
      setImagePreviewUrl(DEMO_WALKTHROUGH_SAMPLE.imageUrl);
      setFileName(DEMO_WALKTHROUGH_SAMPLE.fileName);
    }

    setIsAnalyzing(true);
    try {
      const result = await analyzeReportIntake({
        imageBase64: loadedBase64,
        imageMimeType: loadedMime,
        fileName: DEMO_WALKTHROUGH_SAMPLE.fileName,
        building: DEMO_WALKTHROUGH_SAMPLE.building,
        locationDetail: DEMO_WALKTHROUGH_SAMPLE.locationDetail,
        notes: DEMO_WALKTHROUGH_SAMPLE.notes,
      });
      setAnalysisResult(result);
      applySuggestionToForm(result);
    } finally {
      setIsAnalyzing(false);
    }
  };

  const validateForm = (): boolean => {
    const errors: Record<string, string> = {};
    if (!building.trim()) {
      errors.building = 'Select a campus building.';
    }
    if (locationDetail.trim().length < 2) {
      errors.locationDetail =
        'Specify a room, floor, stairwell, or landmark (at least 2 characters).';
    }
    const effectiveDescription =
      finalDescription.trim() || initialNotes.trim();
    if (effectiveDescription.length < 10) {
      errors.description =
        'Provide a clear problem description (at least 10 characters) or run AI description generation.';
    }
    if (title.trim().length > 0 && title.trim().length < 4) {
      errors.title = 'Title must be at least 4 characters.';
    }

    setFormErrors(errors);
    return Object.keys(errors).length === 0;
  };

  const handleAttachToExisting = async (targetCase: CareCase) => {
    setSubmitError(null);
    setAttachingCaseId(targetCase.id);
    const evidenceNote =
      finalDescription.trim() ||
      initialNotes.trim() ||
      `Corroborated ${targetCase.category.toLowerCase()} issue in ${building}${
        locationDetail.trim() ? ` (${locationDetail.trim()})` : ''
      }.`;

    const evidence: SupportingEvidence = {
      id: `EV-${Math.floor(200 + Math.random() * 799)}`,
      submittedAt: 'Just now',
      locationNote: locationDetail.trim() || building,
      note: evidenceNote,
      hasPhoto: Boolean(imageBase64),
      photoName: fileName,
    };

    try {
      const result = await onAttachEvidence(
        targetCase.id,
        evidence,
        imageBase64 && imageMimeType
          ? { imageBase64, imageMimeType }
          : undefined
      );
      if (result === false) {
        setSubmitError(
          'Unable to attach supporting evidence. Check your connection and try again.'
        );
        return;
      }
      setAttachedToTarget({
        caseId: targetCase.id,
        title: targetCase.studentAlias,
        note: evidenceNote,
      });
    } finally {
      setAttachingCaseId(null);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitError(null);
    if (!validateForm()) return;

    const effectiveDescription =
      finalDescription.trim() || initialNotes.trim();
    const effectiveTitle =
      title.trim() || `${category} · ${locationDetail.trim()}`;
    const priority = mapSeverityLabelToPriority(severity);

    const persistentImageUrl =
      imageBase64 && imageMimeType
        ? `data:${imageMimeType};base64,${imageBase64}`
        : imagePreviewUrl;
    const reporterName = 'Avery Chen · Student #4912';

    const createdCase: CareCase = {
      id: `CC-${Math.floor(2870 + Math.random() * 120)}`,
      title: effectiveTitle,
      description: effectiveDescription,
      studentAlias: effectiveTitle,
      studentYear: `Reported at ${locationDetail.trim()}`,
      reporter: reporterName,
      campusZone: building,
      locationDetail: locationDetail.trim(),
      category,
      priority,
      status: 'reported',
      assignedStaff: 'Unassigned',
      assignedSpecialist: assignedTeam || TEAM_BY_CATEGORY[category],
      summary: effectiveDescription,
      submittedAt: 'Just now',
      dayOfWeek: 'Sun',
      ageHours: 0,
      responseMinutes:
        severity === 'Critical' ? 4 : severity === 'High' ? 7 : 12,
      analysisSource: analysisResult ? analysisResult.source : 'manual',
      images: persistentImageUrl
        ? [
            {
              id: `IMG-${Date.now()}`,
              url: persistentImageUrl,
              caption: `${effectiveTitle} (${locationDetail.trim()})`,
              uploadedBy: reporterName,
              uploadedAt: 'Just now',
            },
          ]
        : [],
      resolutionImages: [],
      progressNotes: [],
      statusTimeline: [
        {
          status: 'reported',
          label: 'Reported',
          timestamp: 'Just now',
          actor: reporterName,
          actorRole: 'Student',
          note: persistentImageUrl
            ? 'Submitted with uploaded issue photo and AI-assisted classification.'
            : 'Submitted via intelligent issue reporting portal.',
        },
      ],
      timestamps: {
        reportedAt: 'Just now',
        updatedAt: 'Just now',
      },
    };

    setIsSubmitting(true);
    try {
      const saved = await onSubmitReport(createdCase);
      if (saved === null) {
        setSubmitError(
          'Unable to save the issue report right now. Please try again.'
        );
        return;
      }
      setSubmittedCase(saved ?? createdCase);
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleStartAnother = () => {
    handleRemoveImage();
    setLocationDetail('');
    setInitialNotes('');
    setTitle('');
    setFinalDescription('');
    setAnalysisResult(null);
    setAnalysisError(null);
    setSubmitError(null);
    setFormErrors({});
    setSubmittedCase(null);
    setAttachedToTarget(null);
  };

  if (attachedToTarget) {
    return (
      <div className="mx-auto max-w-2xl space-y-6 py-4">
        <DataCard
          title="Supporting Evidence Attached to Existing Issue"
          subtitle="Prevented duplicate ticket creation and boosted priority weight on the existing case."
        >
          <div className="space-y-5">
            <div className="flex items-start gap-3.5">
              <div className="flex size-11 shrink-0 items-center justify-center rounded-xl border border-teal-500/30 bg-teal-500/15 text-teal-400">
                <CopyCheck className="size-5.5" aria-hidden="true" />
              </div>
              <div className="space-y-1">
                <div className="font-mono text-xs font-medium text-teal-600 dark:text-teal-300">
                  Attached to {attachedToTarget.caseId} · Duplicate Prevented
                </div>
                <h2 className="font-heading text-lg font-semibold text-foreground">
                  {attachedToTarget.title}
                </h2>
                <p className="text-xs leading-relaxed text-muted-foreground">
                  {attachedToTarget.note}
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-end gap-3 border-t border-border pt-4">
              <Button
                type="button"
                variant="outline"
                onClick={handleStartAnother}
                className="border-border hover:border-teal-500/40"
              >
                Report Another Issue
              </Button>
              <Button
                type="button"
                onClick={onViewDashboard}
                className="gap-1.5 bg-teal-500 font-semibold text-slate-950 hover:bg-teal-400"
              >
                <span>Open Dashboard</span>
                <ArrowRight className="size-4" aria-hidden="true" />
              </Button>
            </div>
          </div>
        </DataCard>
      </div>
    );
  }

  if (submittedCase) {
    return (
      <div className="mx-auto max-w-2xl space-y-6 py-4">
        <DataCard
          title={
            isAuthenticated
              ? 'Issue Report Saved to Cloud SQL'
              : 'Issue Report Saved to Demo Storage'
          }
          subtitle="Your report is now active in the CampusCare AI Command Center and Priority Engine."
        >
          <div className="space-y-5">
            <div className="flex items-start gap-3.5">
              <div className="flex size-11 shrink-0 items-center justify-center rounded-xl border border-teal-500/30 bg-teal-500/15 text-teal-600 dark:text-teal-400">
                <CheckCircle2 className="size-5.5" aria-hidden="true" />
              </div>
              <div className="space-y-1">
                <div className="font-mono text-xs font-medium text-teal-600 dark:text-teal-300">
                  {submittedCase.id} ·{' '}
                  {isAuthenticated
                    ? 'Persisted in Cloud SQL'
                    : 'Saved in Demo Storage'}
                </div>
                <h2 className="font-heading text-lg font-semibold text-foreground">
                  {submittedCase.studentAlias}
                </h2>
                <p className="text-xs leading-relaxed text-muted-foreground">
                  {submittedCase.summary}
                </p>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-3 rounded-xl border border-border bg-background/60 p-4 text-xs sm:grid-cols-3">
              <div>
                <div className="text-muted-foreground">
                  Building &amp; Location
                </div>
                <div className="mt-0.5 font-medium text-foreground">
                  {submittedCase.campusZone} · {submittedCase.locationDetail}
                </div>
              </div>
              <div>
                <div className="text-muted-foreground">
                  Category &amp; Team
                </div>
                <div className="mt-0.5 font-medium text-foreground">
                  {submittedCase.category}
                </div>
              </div>
              <div>
                <div className="text-muted-foreground">
                  Priority &amp; Source
                </div>
                <div className="mt-1 flex items-center gap-2">
                  <PriorityIndicator priority={submittedCase.priority} />
                  <span className="text-[11px] text-muted-foreground">
                    {submittedCase.analysisSource === 'ai'
                      ? 'Gemini AI'
                      : submittedCase.analysisSource === 'fallback'
                        ? 'Rule-Based Fallback'
                        : 'Manual'}
                  </span>
                </div>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-end gap-3 border-t border-border pt-4">
              <Button
                type="button"
                variant="outline"
                onClick={handleStartAnother}
                className="border-border hover:border-teal-500/40"
              >
                Submit Another Report
              </Button>
              <Button
                type="button"
                onClick={onViewDashboard}
                className="gap-1.5 bg-teal-500 font-semibold text-slate-950 hover:bg-teal-400"
              >
                <span>Open Dashboard</span>
                <ArrowRight className="size-4" aria-hidden="true" />
              </Button>
            </div>
          </div>
        </DataCard>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Intelligent Issue Reporting"
        description="Upload a campus photo, describe the issue, and detect matching active reports before creating duplicate tickets."
        metadata={[
          'Multimodal AI + Rule-Based Fallback',
          'Duplicate Prevention Active',
          isAuthenticated
            ? `${cases.length} Reports in Cloud SQL`
            : `${cases.length} Reports in Demo Storage`,
        ]}
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={isAnalyzing}
              onClick={() => void handleLoadSampleScenario()}
              className="h-9 gap-1.5 border-teal-500/35 bg-teal-500/10 text-xs font-medium text-teal-600 hover:bg-teal-500/15 dark:text-teal-300"
            >
              <Cpu className="size-3.5" aria-hidden="true" />
              <span>Load Demo Sample Photo</span>
            </Button>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={onViewDashboard}
              className="h-9 border-border bg-card text-xs hover:border-teal-500/40"
            >
              View Dashboard
            </Button>
          </div>
        }
      />

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Left Column: Intake Form + Duplicate Banner + Editable AI Fields */}
        <form onSubmit={handleSubmit} className="space-y-6 lg:col-span-7">
          <DataCard
            title="01. Photo & Location Details"
            subtitle="Attach visual evidence and pinpoint the building location"
          >
            <div className="space-y-5">
              {/* Image Upload Dropzone */}
              <div className="space-y-2">
                <label className="text-xs font-medium text-foreground/85">
                  Photo Upload (Optional, max 4 MB)
                </label>

                {!imagePreviewUrl ? (
                  <div
                    onDragOver={(e) => e.preventDefault()}
                    onDrop={(e) => {
                      e.preventDefault();
                      handleFileChange(e.dataTransfer.files?.[0] ?? null);
                    }}
                    onClick={() => fileInputRef.current?.click()}
                    role="button"
                    tabIndex={0}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        fileInputRef.current?.click();
                      }
                    }}
                    className="flex cursor-pointer flex-col items-center justify-center rounded-xl border border-dashed border-border bg-background/50 px-6 py-8 text-center transition-colors duration-150 hover:border-teal-500/50 hover:bg-teal-500/[0.04] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-400"
                  >
                    <div className="mb-2.5 flex size-10 items-center justify-center rounded-lg border border-teal-500/25 bg-teal-500/10 text-teal-600 dark:text-teal-400">
                      <ImagePlus className="size-5" aria-hidden="true" />
                    </div>
                    <div className="text-sm font-medium text-foreground">
                      Drop an issue photo here or click to browse
                    </div>
                    <p className="mt-1 text-xs text-muted-foreground">
                      Supports PNG, JPG, or WebP for AI visual classification
                    </p>
                  </div>
                ) : (
                  <div className="overflow-hidden rounded-xl border border-border bg-background/60">
                    <div className="relative h-52 w-full bg-muted">
                      <img
                        src={imagePreviewUrl}
                        alt="Uploaded campus issue preview"
                        className="h-full w-full object-cover"
                      />
                    </div>
                    <div className="flex items-center justify-between gap-3 border-t border-border px-4 py-2.5 text-xs">
                      <div className="min-w-0 truncate text-muted-foreground">
                        <span className="font-medium text-foreground">
                          {fileName}
                        </span>
                        {fileSizeKb !== null && (
                          <span className="ml-2 font-mono tabular-nums">
                            ({fileSizeKb} KB)
                          </span>
                        )}
                      </div>
                      <Button
                        type="button"
                        variant="ghost"
                        size="xs"
                        onClick={handleRemoveImage}
                        className="gap-1 text-rose-500 hover:bg-rose-500/10 hover:text-rose-400 shrink-0"
                      >
                        <Trash2 className="size-3.5" aria-hidden="true" />
                        <span>Remove</span>
                      </Button>
                    </div>
                  </div>
                )}

                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/png,image/jpeg,image/webp"
                  onChange={(e) =>
                    handleFileChange(e.target.files?.[0] ?? null)
                  }
                  className="hidden"
                />
              </div>

              {/* Building & Location */}
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <span className="text-xs font-medium text-foreground/85">
                    Campus Building *
                  </span>
                  <Select
                    value={building}
                    onValueChange={(val) => {
                      setBuilding(val ?? BUILDINGS[0]);
                      if (formErrors.building) {
                        setFormErrors((prev) => ({ ...prev, building: '' }));
                      }
                    }}
                  >
                    <SelectTrigger className="h-9 w-full border-border bg-background/70 text-xs">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent className="border-border bg-popover">
                      {BUILDINGS.map((b) => (
                        <SelectItem key={b} value={b}>
                          {b}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  {formErrors.building && (
                    <p className="text-xs text-rose-400" role="alert">
                      {formErrors.building}
                    </p>
                  )}
                </div>

                <div className="space-y-1.5">
                  <label
                    htmlFor="report-location-detail"
                    className="text-xs font-medium text-foreground/85"
                  >
                    Specific Location / Room *
                  </label>
                  <div className="relative">
                    <MapPin
                      className="pointer-events-none absolute top-1/2 left-2.5 size-3.5 -translate-y-1/2 text-muted-foreground"
                      aria-hidden="true"
                    />
                    <Input
                      id="report-location-detail"
                      value={locationDetail}
                      onChange={(e) => {
                        setLocationDetail(e.target.value);
                        if (formErrors.locationDetail) {
                          setFormErrors((prev) => ({
                            ...prev,
                            locationDetail: '',
                          }));
                        }
                      }}
                      placeholder="e.g. Lab 302, West Stairwell, Ramp B"
                      className="h-9 border-border bg-background/70 pl-8 text-xs focus-visible:border-teal-400"
                    />
                  </div>
                  {formErrors.locationDetail && (
                    <p className="text-xs text-rose-400" role="alert">
                      {formErrors.locationDetail}
                    </p>
                  )}
                </div>
              </div>

              {/* Initial Notes + Analyze Button */}
              <div className="space-y-2">
                <label
                  htmlFor="initial-problem-notes"
                  className="text-xs font-medium text-foreground/85"
                >
                  Brief Notes for AI Analysis
                </label>
                <textarea
                  id="initial-problem-notes"
                  rows={2}
                  value={initialNotes}
                  onChange={(e) => setInitialNotes(e.target.value)}
                  placeholder="Describe what you noticed (e.g. fume hood airflow alarm, dark bollard lights, elevator leveling)..."
                  className="w-full rounded-lg border border-border bg-background/70 px-3 py-2 text-sm text-foreground placeholder:text-slate-500 focus:border-teal-400 focus:outline-none focus:ring-2 focus:ring-teal-400/25"
                />

                <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                  <span className="text-[11px] text-muted-foreground">
                    Generates category, severity, and a structured responder summary.
                  </span>
                  <Button
                    type="button"
                    size="sm"
                    disabled={isAnalyzing}
                    onClick={handleRunAnalysis}
                    className="h-9 gap-1.5 bg-teal-500 px-4 text-xs font-semibold text-slate-950 hover:bg-teal-400 disabled:opacity-60 whitespace-nowrap shrink-0"
                  >
                    {isAnalyzing ? (
                      <>
                        <Loader2
                          className="size-3.5 animate-spin"
                          aria-hidden="true"
                        />
                        <span>Analyzing Report...</span>
                      </>
                    ) : (
                      <>
                        <Cpu className="size-3.5" aria-hidden="true" />
                        <span>Analyze with AI</span>
                      </>
                    )}
                  </Button>
                </div>

                {analysisError && (
                  <p className="text-xs text-rose-400" role="alert">
                    {analysisError}
                  </p>
                )}
              </div>
            </div>
          </DataCard>

          {/* Live Duplicate Report Detector */}
          {duplicateCandidates.length > 0 && (
            <DataCard
              title="Possible Duplicate Reports Detected"
              subtitle="Matches on building, category, text similarity, and reporting window. Attach supporting evidence instead of opening a duplicate ticket."
            >
              <div className="space-y-3">
                {duplicateCandidates.map((candidate) => (
                  <div
                    key={candidate.existingCase.id}
                    className="flex flex-col justify-between gap-3 rounded-xl border border-amber-500/30 bg-amber-500/[0.06] p-4 sm:flex-row sm:items-center"
                  >
                    <div className="min-w-0 space-y-1">
                      <div className="flex flex-wrap items-center gap-2 text-xs">
                        <span className="font-mono font-semibold text-teal-600 dark:text-teal-300">
                          {candidate.existingCase.id}
                        </span>
                        <span className="font-medium text-foreground">
                          {candidate.existingCase.studentAlias}
                        </span>
                        <span className="font-mono text-[11px] text-amber-700 dark:text-amber-300 tabular-nums">
                          {candidate.similarityScore}% match
                        </span>
                      </div>
                      <p className="line-clamp-2 text-xs text-muted-foreground">
                        {candidate.existingCase.summary}
                      </p>
                      <div className="flex flex-wrap items-center gap-1.5 text-[11px] text-muted-foreground">
                        {candidate.reasons.map((reason, idx) => (
                          <span
                            key={reason}
                            className="inline-flex items-center gap-1.5"
                          >
                            {idx > 0 && (
                              <span aria-hidden="true" className="text-slate-600">
                                ·
                              </span>
                            )}
                            <span>{reason}</span>
                          </span>
                        ))}
                      </div>
                    </div>

                    <Button
                      type="button"
                      size="sm"
                      disabled={attachingCaseId === candidate.existingCase.id || isSubmitting}
                      onClick={() =>
                        void handleAttachToExisting(candidate.existingCase)
                      }
                      className="h-9 gap-1.5 bg-teal-500 px-3 text-xs font-semibold text-slate-950 hover:bg-teal-400 disabled:opacity-60 whitespace-nowrap shrink-0"
                    >
                      {attachingCaseId === candidate.existingCase.id ? (
                        <Loader2 className="size-3.5 animate-spin" aria-hidden="true" />
                      ) : (
                        <Paperclip className="size-3.5" aria-hidden="true" />
                      )}
                      <span>
                        {attachingCaseId === candidate.existingCase.id
                          ? 'Attaching...'
                          : 'Add Supporting Evidence'}
                      </span>
                    </Button>
                  </div>
                ))}
              </div>
            </DataCard>
          )}

          <DataCard
            title="02. Review & Edit Before Submitting"
            subtitle="All AI or fallback suggestions remain fully editable prior to saving"
            action={
              analysisResult ? (
                <Button
                  type="button"
                  variant="ghost"
                  size="xs"
                  onClick={() => applySuggestionToForm(analysisResult)}
                  className="gap-1 text-xs text-teal-600 dark:text-teal-400 hover:bg-teal-500/10"
                >
                  <RotateCcw className="size-3" aria-hidden="true" />
                  <span>Restore AI Draft</span>
                </Button>
              ) : undefined
            }
          >
            <div className="space-y-4">
              <div className="space-y-1.5">
                <label
                  htmlFor="editable-title"
                  className="text-xs font-medium text-foreground/85"
                >
                  Issue Title
                </label>
                <Input
                  id="editable-title"
                  value={title}
                  onChange={(e) => {
                    setTitle(e.target.value);
                    if (formErrors.title) {
                      setFormErrors((prev) => ({ ...prev, title: '' }));
                    }
                  }}
                  placeholder="Concise issue headline (auto-filled by AI or entered manually)"
                  className="h-9 border-border bg-background/70 text-sm focus-visible:border-teal-400"
                />
                {formErrors.title && (
                  <p className="text-xs text-rose-400" role="alert">
                    {formErrors.title}
                  </p>
                )}
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <span className="text-xs font-medium text-foreground/85">
                    Classification Category *
                  </span>
                  <Select
                    value={category}
                    onValueChange={(val) => {
                      const nextCat =
                        (val as SupportCategory) ?? 'Facilities & HVAC';
                      setCategory(nextCat);
                      setAssignedTeam(TEAM_BY_CATEGORY[nextCat]);
                    }}
                  >
                    <SelectTrigger className="h-9 w-full border-border bg-background/70 text-xs">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent className="border-border bg-popover">
                      {CATEGORIES.map((cat) => (
                        <SelectItem key={cat} value={cat}>
                          {cat}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>

                <div className="space-y-1.5">
                  <span className="text-xs font-medium text-foreground/85">
                    Severity Level *
                  </span>
                  <div className="grid grid-cols-4 gap-1 rounded-lg border border-border bg-muted/50 p-1">
                    {SEVERITIES.map((sev) => {
                      const active = severity === sev;
                      return (
                        <button
                          key={sev}
                          type="button"
                          onClick={() => setSeverity(sev)}
                          className={cn(
                            'rounded-md py-1.5 text-[11px] font-medium transition-colors whitespace-nowrap',
                            active
                              ? 'bg-teal-500/20 text-teal-700 dark:text-teal-300 ring-1 ring-teal-500/35'
                              : 'text-muted-foreground hover:text-foreground'
                          )}
                        >
                          {sev}
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>

              <div className="space-y-1.5">
                <label
                  htmlFor="editable-description"
                  className="text-xs font-medium text-foreground/85"
                >
                  Final Problem Description *
                </label>
                <textarea
                  id="editable-description"
                  rows={3}
                  value={finalDescription}
                  onChange={(e) => {
                    setFinalDescription(e.target.value);
                    if (formErrors.description) {
                      setFormErrors((prev) => ({ ...prev, description: '' }));
                    }
                  }}
                  placeholder="Edit the AI-generated description or write the full issue details here..."
                  className="w-full rounded-lg border border-border bg-background/70 px-3 py-2 text-sm text-foreground placeholder:text-slate-500 focus:border-teal-400 focus:outline-none focus:ring-2 focus:ring-teal-400/25"
                />
                {formErrors.description && (
                  <p className="text-xs text-rose-400" role="alert">
                    {formErrors.description}
                  </p>
                )}
              </div>

              {submitError && (
                <div
                  role="alert"
                  className="rounded-lg border border-rose-500/35 bg-rose-500/10 px-3 py-2 text-xs text-rose-700 dark:text-rose-300"
                >
                  {submitError}
                </div>
              )}

              <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border pt-4">
                <span className="text-xs text-muted-foreground">
                  Assigned Team:{' '}
                  <strong className="font-medium text-foreground">
                    {assignedTeam}
                  </strong>
                </span>
                <Button
                  type="submit"
                  disabled={isSubmitting}
                  className="h-10 gap-2 bg-teal-500 px-5 text-sm font-semibold text-slate-950 hover:bg-teal-400 disabled:opacity-60"
                >
                  {isSubmitting ? (
                    <Loader2 className="size-4 animate-spin" aria-hidden="true" />
                  ) : (
                    <Upload className="size-4" aria-hidden="true" />
                  )}
                  <span>{isSubmitting ? 'Submitting...' : 'Submit New Report'}</span>
                </Button>
              </div>
            </div>
          </DataCard>
        </form>

        {/* Right Column: AI / Fallback Classification Inspector & Demo Storage */}
        <div className="space-y-6 lg:col-span-5">
          <DataCard
            title="AI Classification & Triage Inspector"
            subtitle="Inspect model source, confidence, and visual observations"
          >
            {!analysisResult ? (
              <div className="flex flex-col items-center justify-center rounded-lg border border-dashed border-border bg-background/40 px-5 py-10 text-center">
                <Cpu
                  className="mb-3 size-8 text-teal-500/70"
                  aria-hidden="true"
                />
                <h3 className="font-heading text-sm font-semibold text-foreground">
                  Ready to Analyze Intake
                </h3>
                <p className="mt-1 max-w-xs text-xs leading-relaxed text-muted-foreground">
                  Upload a photo or write brief notes on the left, then click{' '}
                  <strong>Analyze with AI</strong> to populate editable category,
                  severity, and description suggestions.
                </p>
              </div>
            ) : (
              <div className="space-y-4">
                {analysisResult.source === 'fallback' ? (
                  <div className="rounded-lg border border-amber-500/35 bg-amber-500/10 p-3.5 text-xs">
                    <div className="flex items-center gap-2 font-semibold text-amber-700 dark:text-amber-300">
                      <AlertTriangle
                        className="size-4 shrink-0"
                        aria-hidden="true"
                      />
                      <span>Rule-Based Fallback Result (AI Unavailable)</span>
                    </div>
                    <p className="mt-1 leading-relaxed text-amber-800/90 dark:text-amber-200/85">
                      {analysisResult.fallbackReason ||
                        'AI endpoint unavailable; deterministic keyword and location rules were applied.'}
                    </p>
                  </div>
                ) : (
                  <div className="rounded-lg border border-teal-500/30 bg-teal-500/10 p-3.5 text-xs">
                    <div className="flex items-center justify-between gap-2 font-semibold text-teal-700 dark:text-teal-300">
                      <span className="inline-flex items-center gap-1.5">
                        <Cpu className="size-4 shrink-0" aria-hidden="true" />
                        <span>
                          AI Classification ({analysisResult.model ?? 'Gemini'})
                        </span>
                      </span>
                      <span className="font-mono tabular-nums">
                        {analysisResult.confidence}% conf.
                      </span>
                    </div>
                  </div>
                )}

                <div className="grid grid-cols-2 gap-3 rounded-lg border border-border bg-background/50 p-3.5 text-xs">
                  <div>
                    <div className="text-muted-foreground">
                      Suggested Category
                    </div>
                    <div className="mt-0.5 font-medium text-foreground">
                      {analysisResult.category}
                    </div>
                  </div>
                  <div>
                    <div className="text-muted-foreground">
                      Suggested Severity
                    </div>
                    <div className="mt-1">
                      <PriorityIndicator
                        priority={mapSeverityLabelToPriority(
                          analysisResult.suggestedSeverity
                        )}
                      />
                    </div>
                  </div>
                </div>

                {analysisResult.visualObservations.length > 0 && (
                  <div className="space-y-2">
                    <div className="text-xs font-medium text-muted-foreground">
                      Detected Observations
                    </div>
                    <ul className="space-y-1.5 text-xs text-foreground/85">
                      {analysisResult.visualObservations.map((obs) => (
                        <li
                          key={obs}
                          className="rounded-md border border-border bg-background/40 px-3 py-2"
                        >
                          {obs}
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
              </div>
            )}
          </DataCard>

          <DataCard
            title={isAuthenticated ? 'Cloud SQL Issue Ledger' : 'Demo Storage Ledger'}
            subtitle={
              isAuthenticated
                ? 'Reports persist directly to Cloud SQL PostgreSQL'
                : 'Reports persist locally across reloads in browser demo storage'
            }
            action={
              <Button
                type="button"
                variant="ghost"
                size="xs"
                onClick={onResetDemoStorage}
                className="gap-1 text-xs text-muted-foreground hover:text-foreground"
              >
                <RotateCcw className="size-3" aria-hidden="true" />
                <span>{isAuthenticated ? 'Refresh Data' : 'Reset Demo Data'}</span>
              </Button>
            }
          >
            <div className="space-y-2.5">
              <div className="flex items-center justify-between pb-1 text-xs text-muted-foreground">
                <span className="inline-flex items-center gap-1.5">
                  <Database
                    className="size-3.5 text-teal-400"
                    aria-hidden="true"
                  />
                  <span>Recent Saved Entries</span>
                </span>
                <span className="font-mono tabular-nums">
                  {cases.length} total
                </span>
              </div>
              {cases.slice(0, 4).map((item) => (
                <div
                  key={item.id}
                  className="flex items-center justify-between gap-3 rounded-lg border border-border bg-background/45 px-3 py-2.5 text-xs"
                >
                  <div className="min-w-0">
                    <div className="truncate font-medium text-foreground">
                      {item.studentAlias}
                    </div>
                    <div className="truncate text-[11px] text-muted-foreground">
                      {item.id} · {item.campusZone}
                    </div>
                  </div>
                  <PriorityIndicator priority={item.priority} />
                </div>
              ))}
            </div>
          </DataCard>
        </div>
      </div>
    </div>
  );
}
