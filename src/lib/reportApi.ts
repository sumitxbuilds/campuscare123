import { INITIAL_CARE_CASES } from '@/src/data/campusCareData';
import type {
  CareCase,
  CasePriority,
  CaseStatus,
  ReportAnalysisResult,
  ReportSeverityLabel,
  SupportCategory,
} from '@/src/types/campuscare';

const DEMO_STORAGE_KEY = 'campuscare_demo_reports_v1';

function normalizeLegacyStatus(raw: string | undefined): CaseStatus {
  if (raw === 'reported' || raw === 'triage') return 'reported';
  if (raw === 'verified' || raw === 'in-review') return 'verified';
  if (raw === 'assigned' || raw === 'scheduled') return 'assigned';
  if (raw === 'in-progress') return 'in-progress';
  if (raw === 'resolved') return 'resolved';
  return 'reported';
}

export function normalizeCareCase(raw: CareCase): CareCase {
  const status = normalizeLegacyStatus(raw.status);
  const title = raw.title || raw.studentAlias || `Issue ${raw.id}`;
  const description = raw.description || raw.summary || '';
  const reporter = raw.reporter || raw.studentAlias || 'Campus Reporter';
  const assignedStaff = raw.assignedStaff || raw.assignedSpecialist || 'Unassigned';
  const reportedAt = raw.timestamps?.reportedAt || raw.submittedAt || 'Just now';

  return {
    ...raw,
    title,
    description,
    studentAlias: title,
    summary: description,
    reporter,
    status,
    assignedStaff,
    assignedSpecialist: assignedStaff,
    images: raw.images ?? [],
    resolutionImages: raw.resolutionImages ?? [],
    progressNotes: raw.progressNotes ?? [],
    timestamps: raw.timestamps ?? {
      reportedAt,
      updatedAt: reportedAt,
    },
    statusTimeline:
      raw.statusTimeline && raw.statusTimeline.length > 0
        ? raw.statusTimeline.map((entry) => ({
            ...entry,
            status: normalizeLegacyStatus(entry.status),
          }))
        : [
            {
              status: 'reported',
              label: 'Reported',
              timestamp: reportedAt,
              actor: reporter,
              actorRole: 'Student',
            },
          ],
  };
}

export function loadDemoReports(): CareCase[] {
  try {
    const raw = window.localStorage.getItem(DEMO_STORAGE_KEY);
    if (!raw) return INITIAL_CARE_CASES;
    const parsed = JSON.parse(raw) as unknown;
    if (Array.isArray(parsed) && parsed.length > 0) {
      return (parsed as CareCase[]).map(normalizeCareCase);
    }
    return INITIAL_CARE_CASES;
  } catch {
    return INITIAL_CARE_CASES;
  }
}

export function saveDemoReports(cases: CareCase[]): void {
  try {
    window.localStorage.setItem(DEMO_STORAGE_KEY, JSON.stringify(cases));
  } catch {
    // Ignore storage quota errors in private browsing sandboxes
  }
}

export function resetDemoReports(): CareCase[] {
  try {
    window.localStorage.removeItem(DEMO_STORAGE_KEY);
  } catch {
    // Ignore
  }
  return INITIAL_CARE_CASES;
}

export function mapSeverityLabelToPriority(
  severity: ReportSeverityLabel
): CasePriority {
  if (severity === 'Critical') return 'urgent';
  if (severity === 'High') return 'high';
  if (severity === 'Medium') return 'standard';
  return 'low';
}

export function runClientRuleBasedFallback(input: {
  notes: string;
  fileName?: string;
  building: string;
  locationDetail: string;
  hasImage: boolean;
  reason: string;
}): ReportAnalysisResult {
  const combined = `${input.notes} ${input.fileName ?? ''} ${
    input.locationDetail
  }`.toLowerCase();

  let category: SupportCategory = 'Facilities & HVAC';
  if (
    /dark|light|lamp|bulb|elevator|ramp|door|lock|access|stair|outage/.test(
      combined
    )
  ) {
    category = 'Campus Lighting & Access';
  } else if (
    /anxious|panic|stress|depress|counsel|overwhelm|sleep|mental/.test(combined)
  ) {
    category = 'Mental Health';
  } else if (
    /injur|bleed|migraine|fever|faint|pain|medical|clinic|nausea/.test(
      combined
    )
  ) {
    category = 'Medical Triage';
  } else if (/dorm|housing|roommate|noise|safety|harass/.test(combined)) {
    category = 'Housing & Safety';
  } else if (/exam|thesis|deadline|advisor|course|academic/.test(combined)) {
    category = 'Academic Stress';
  }

  let suggestedSeverity: ReportSeverityLabel = 'Medium';
  if (
    /fire|smoke|spark|gas|flood|leak|collapse|stuck|emergency|urgent|danger|hazard|alarm|injured/.test(
      combined
    )
  ) {
    suggestedSeverity = 'Critical';
  } else if (
    /broken|outage|dark|no heat|no ac|elevator|lock|pain|severe|cannot/.test(
      combined
    )
  ) {
    suggestedSeverity = 'High';
  } else if (/minor|flicker|slow|noise|question|routine/.test(combined)) {
    suggestedSeverity = 'Low';
  }

  const locationText = input.locationDetail ? ` (${input.locationDetail})` : '';
  const generatedDescription = input.notes.trim()
    ? `${input.notes.trim()} Reported at ${input.building}${locationText}.`
    : `Photo-documented ${category.toLowerCase()} issue reported at ${input.building}${locationText}.`;

  const observations = ['Classified via deterministic keyword & location rules'];
  if (input.hasImage) {
    observations.push(
      `Photo (${input.fileName || 'image'}) attached for responder verification`
    );
  }

  return {
    source: 'fallback',
    fallbackReason: input.reason,
    category,
    suggestedSeverity,
    generatedTitle: `${category} Report — ${input.building}`,
    generatedDescription,
    recommendedTeam: 'Campus Operations Dispatch',
    confidence: 65,
    visualObservations: observations,
  };
}

export async function analyzeReportIntake(input: {
  imageBase64?: string;
  imageMimeType?: string;
  fileName?: string;
  building: string;
  locationDetail: string;
  notes: string;
}): Promise<ReportAnalysisResult> {
  try {
    const response = await fetch('/api/reports/analyze', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(input),
    });

    const payload = (await response.json().catch(() => null)) as
      | (ReportAnalysisResult & { error?: string })
      | null;

    if (!response.ok || !payload) {
      throw new Error(
        payload?.error || `Analysis request failed (${response.status}).`
      );
    }

    return payload;
  } catch (err) {
    const reason =
      err instanceof Error
        ? err.message
        : 'AI service unavailable in current environment.';

    return runClientRuleBasedFallback({
      notes: input.notes,
      fileName: input.fileName,
      building: input.building,
      locationDetail: input.locationDetail,
      hasImage: Boolean(input.imageBase64),
      reason,
    });
  }
}
