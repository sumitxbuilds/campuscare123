import type {
  AiSuggestedPriority,
  AiTriageAnalysis,
  CareCase,
  CasePriority,
} from '@/src/types/campuscare';

interface ScoreResponse {
  results: Array<{
    caseId: string;
    sentimentLabel: string;
    sentimentPolarity: 'Negative' | 'Neutral' | 'Positive';
    distressScore: number;
    suggestedPriority: AiSuggestedPriority;
    confidence: number;
    rationale: string;
  }>;
  model: string;
  analyzedAt: string;
}

export async function analyzeIntakeSentiment(
  cases: CareCase[]
): Promise<AiTriageAnalysis[]> {
  const response = await fetch('/api/triage/score', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      cases: cases.map((c) => ({
        id: c.id,
        studentAlias: c.studentAlias,
        campusZone: c.campusZone,
        category: c.category,
        priority: c.priority,
        summary: c.summary,
      })),
    }),
  });

  const payload = (await response.json().catch(() => null)) as
    | (ScoreResponse & { error?: string })
    | null;

  if (!response.ok) {
    throw new Error(
      payload?.error || `Triage scoring request failed (${response.status}).`
    );
  }

  if (!payload || !Array.isArray(payload.results)) {
    throw new Error('Unexpected response format from triage scoring service.');
  }

  return payload.results.map((item) => ({
    ...item,
    analyzedAt: payload.analyzedAt,
  }));
}

export function mapSuggestedPriorityToCasePriority(
  suggested: AiSuggestedPriority,
  distressScore?: number
): CasePriority {
  if (suggested === 'High') {
    return typeof distressScore === 'number' && distressScore >= 85
      ? 'urgent'
      : 'high';
  }
  if (suggested === 'Medium') {
    return 'standard';
  }
  return 'low';
}

export function isPriorityAligned(
  current: CasePriority,
  suggested: AiSuggestedPriority
): boolean {
  if (suggested === 'High') {
    return current === 'urgent' || current === 'high';
  }
  if (suggested === 'Medium') {
    return current === 'standard';
  }
  return current === 'low';
}
