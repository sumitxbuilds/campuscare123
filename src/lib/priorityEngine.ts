import type {
  CareCase,
  CasePriority,
  DuplicateCandidate,
  PriorityScoreBreakdown,
  ReportSeverityLabel,
  SupportCategory,
} from '../types/campuscare.ts';

const STOPWORDS = new Set([
  'the',
  'and',
  'for',
  'with',
  'that',
  'this',
  'from',
  'near',
  'into',
  'onto',
  'have',
  'has',
  'was',
  'are',
  'been',
  'being',
  'room',
  'hall',
  'campus',
  'reported',
  'issue',
]);

export function mapPriorityToSeverityTier(
  priority: CasePriority
): ReportSeverityLabel {
  if (priority === 'urgent') return 'Critical';
  if (priority === 'high') return 'High';
  if (priority === 'standard') return 'Medium';
  return 'Low';
}

export function mapTierToCasePriority(
  tier: ReportSeverityLabel
): CasePriority {
  if (tier === 'Critical') return 'urgent';
  if (tier === 'High') return 'high';
  if (tier === 'Medium') return 'standard';
  return 'low';
}

export function classifyScoreTier(score: number): ReportSeverityLabel {
  if (score >= 75) return 'Critical';
  if (score >= 55) return 'High';
  if (score >= 35) return 'Medium';
  return 'Low';
}

function assessSafetyRisk(careCase: CareCase): {
  points: number;
  reason: string;
} {
  const text = `${careCase.summary} ${careCase.studentAlias} ${
    careCase.locationDetail ?? ''
  }`.toLowerCase();

  if (
    /fire|smoke|spark|gas|fume|flood|collapse|alarm|emergency|crisis|suicide|self-harm/.test(
      text
    )
  ) {
    return {
      points: 29,
      reason: 'High-impact environmental or acute safety hazard detected',
    };
  }

  if (
    /dark|outage|elevator|leveling|ramp|stair|lock|sleep|overload|migraine|dehydration|severe/.test(
      text
    )
  ) {
    return {
      points: 22,
      reason: 'Physical accessibility, lighting safety, or urgent health signal',
    };
  }

  if (
    careCase.category === 'Mental Health' ||
    careCase.category === 'Medical Triage' ||
    careCase.category === 'Housing & Safety'
  ) {
    return {
      points: 18,
      reason: `${careCase.category} wellbeing sensitivity`,
    };
  }

  if (
    careCase.category === 'Facilities & HVAC' ||
    careCase.category === 'Campus Lighting & Access'
  ) {
    return {
      points: 14,
      reason: 'Standard building infrastructure impact',
    };
  }

  return {
    points: 8,
    reason: 'Low immediate physical safety risk',
  };
}

function tokenize(text: string): Set<string> {
  const words = text
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .split(/\s+/)
    .filter((w) => w.length >= 3 && !STOPWORDS.has(w));
  return new Set(words);
}

function jaccardSimilarity(a: Set<string>, b: Set<string>): number {
  if (a.size === 0 || b.size === 0) return 0;
  let intersection = 0;
  for (const token of a) {
    if (b.has(token)) intersection += 1;
  }
  const union = a.size + b.size - intersection;
  return union === 0 ? 0 : intersection / union;
}

export function calculatePriorityScore(
  careCase: CareCase,
  allCases: CareCase[]
): PriorityScoreBreakdown {
  // 1. Issue Severity (0-35 pts)
  const severityPoints =
    careCase.priority === 'urgent'
      ? 35
      : careCase.priority === 'high'
        ? 25
        : careCase.priority === 'standard'
          ? 15
          : 6;

  // 2. Safety Risk (0-30 pts)
  const safety = assessSafetyRisk(careCase);

  // 3. Similar Report Count (0-20 pts): attached supporting evidence + open peers in same building/category
  const attachedEvidenceCount = careCase.supportingEvidence?.length ?? 0;
  const peerSimilarCount = allCases.filter((other) => {
    if (other.id === careCase.id || other.status === 'resolved') return false;
    const sameBuilding =
      other.campusZone.split('·')[0].trim().toLowerCase() ===
      careCase.campusZone.split('·')[0].trim().toLowerCase();
    const sameCategory = other.category === careCase.category;
    return sameBuilding && sameCategory;
  }).length;

  const totalSimilarCount = attachedEvidenceCount + peerSimilarCount;
  const similarReportsPoints = Math.min(20, totalSimilarCount * 6);

  // 4. Issue Age (0-15 pts)
  const issueAgeHours = careCase.ageHours ?? 1;
  const issueAgePoints =
    careCase.status === 'resolved'
      ? 0
      : Math.min(15, Math.round(issueAgeHours * 0.6));

  const computedScore = Math.min(
    100,
    severityPoints +
      safety.points +
      similarReportsPoints +
      issueAgePoints
  );
  const computedTier = classifyScoreTier(computedScore);

  const isOverridden = Boolean(careCase.priorityOverride);
  const totalScore = careCase.priorityOverride
    ? careCase.priorityOverride.score
    : computedScore;
  const tier = careCase.priorityOverride
    ? careCase.priorityOverride.tier
    : computedTier;

  const ageSegment =
    careCase.status === 'resolved'
      ? '0 pts age penalty (resolved)'
      : `${issueAgePoints} pts from ${issueAgeHours}h open age`;

  const explanation = `Scored ${computedScore}/100 (${computedTier}): ${severityPoints}/35 severity, ${safety.points}/30 safety risk (${safety.reason.toLowerCase()}), ${similarReportsPoints}/20 from ${totalSimilarCount} corroborating report${totalSimilarCount === 1 ? '' : 's'}, and ${ageSegment}.`;

  return {
    totalScore,
    computedScore,
    tier,
    computedTier,
    factors: {
      severityPoints,
      safetyRiskPoints: safety.points,
      safetyRiskReason: safety.reason,
      similarReportsPoints,
      similarReportsCount: totalSimilarCount,
      issueAgePoints,
      issueAgeHours,
    },
    explanation,
    isOverridden,
    override: careCase.priorityOverride,
  };
}

export function findDuplicateCandidates(
  input: {
    building: string;
    locationDetail: string;
    category: SupportCategory;
    description: string;
  },
  allCases: CareCase[]
): DuplicateCandidate[] {
  const inputBuilding = input.building.split('·')[0].trim().toLowerCase();
  const inputLocationTokens = tokenize(input.locationDetail);
  const inputDescTokens = tokenize(
    `${input.description} ${input.locationDetail}`
  );

  const candidates: DuplicateCandidate[] = [];

  for (const existing of allCases) {
    if (existing.status === 'resolved') continue;

    const reasons: string[] = [];
    let score = 0;

    // 1. Location similarity (up to 35 pts)
    const existingBuilding = existing.campusZone
      .split('·')[0]
      .trim()
      .toLowerCase();
    if (existingBuilding === inputBuilding) {
      score += 28;
      reasons.push(`Same building (${existing.campusZone})`);

      const existingLocTokens = tokenize(
        `${existing.locationDetail ?? ''} ${existing.studentAlias} ${existing.studentYear}`
      );
      const locOverlap = jaccardSimilarity(inputLocationTokens, existingLocTokens);
      if (locOverlap > 0.15) {
        score += 7;
        reasons.push('Matching room / area');
      }
    }

    // 2. Category match (25 pts)
    if (existing.category === input.category) {
      score += 25;
      reasons.push(`Same category (${existing.category})`);
    }

    // 3. Description similarity (up to 25 pts)
    const existingDescTokens = tokenize(
      `${existing.summary} ${existing.studentAlias}`
    );
    const descSim = jaccardSimilarity(inputDescTokens, existingDescTokens);
    const descPoints = Math.round(Math.min(1, descSim * 2.1) * 25);
    if (descPoints >= 6) {
      score += descPoints;
      reasons.push(`${Math.round(descSim * 100)}% text overlap`);
    }

    // 4. Reporting time proximity (up to 15 pts)
    const ageHours = existing.ageHours ?? 2;
    if (ageHours <= 6) {
      score += 15;
      reasons.push(`Reported ${ageHours}h ago`);
    } else if (ageHours <= 24) {
      score += 10;
      reasons.push(`Reported ${ageHours}h ago`);
    } else if (ageHours <= 48) {
      score += 5;
      reasons.push(`Reported ${ageHours}h ago`);
    }

    const cappedScore = Math.min(98, score);
    if (cappedScore >= 48) {
      candidates.push({
        existingCase: existing,
        similarityScore: cappedScore,
        reasons,
      });
    }
  }

  return candidates.sort((a, b) => b.similarityScore - a.similarityScore).slice(0, 3);
}
