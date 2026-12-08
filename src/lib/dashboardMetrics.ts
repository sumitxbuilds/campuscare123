import { WEEKLY_BASELINE } from '@/src/data/campusCareData';
import { calculatePriorityScore } from '@/src/lib/priorityEngine';
import type { CareCase } from '@/src/types/campuscare';

export interface DashboardSummary {
  totalIssues: number;
  pendingIssues: number;
  inProgressIssues: number;
  resolvedIssues: number;
  avgResolutionMinutes: number;
  avgResolutionFormatted: string;
  criticalIssues: number;
  activeCriticalIssues: number;
  resolutionRatePercent: number;
}

export interface CategoryMetric {
  category: string;
  shortLabel: string;
  total: number;
  active: number;
  resolved: number;
  avgResolutionMin: number;
}

export interface BuildingMetric {
  building: string;
  shortBuilding: string;
  pending: number;
  inProgress: number;
  resolved: number;
  total: number;
}

export interface WeeklyTrendPoint {
  day: string;
  reported: number;
  resolved: number;
}

export interface ResolutionPerformancePoint {
  day: string;
  avgMinutes: number;
  slaTargetMin: number;
  slaCompliance: number;
}

const SHORT_CATEGORY_LABELS: Record<string, string> = {
  'Facilities & HVAC': 'Facilities',
  'Campus Lighting & Access': 'Lighting/Access',
  'Mental Health': 'Mental Health',
  'Medical Triage': 'Medical',
  'Housing & Safety': 'Housing',
  'Academic Stress': 'Academic',
  'Peer Support': 'Peer Support',
};

function shortenBuildingName(zone: string): string {
  return zone
    .replace(' Residence', '')
    .replace(' Commons', '')
    .replace(' Library', ' Lib.')
    .replace(' Clinic', '');
}

export function computeDashboardSummary(cases: CareCase[]): DashboardSummary {
  const totalIssues = cases.length;
  const pendingIssues = cases.filter(
    (c) => c.status === 'reported' || c.status === 'verified'
  ).length;
  const inProgressIssues = cases.filter(
    (c) => c.status === 'assigned' || c.status === 'in-progress'
  ).length;
  const resolvedList = cases.filter((c) => c.status === 'resolved');
  const resolvedIssues = resolvedList.length;

  const avgResolutionMinutes =
    resolvedList.length > 0
      ? Math.round(
          resolvedList.reduce(
            (sum, c) =>
              sum + (c.resolutionMinutes ?? c.responseMinutes * 4 + 24),
            0
          ) / resolvedList.length
        )
      : 0;

  const avgResolutionFormatted =
    avgResolutionMinutes === 0
      ? '—'
      : avgResolutionMinutes >= 60
        ? `${(avgResolutionMinutes / 60).toFixed(1)} hrs`
        : `${avgResolutionMinutes} min`;

  const isCriticalCase = (c: CareCase) => {
    const breakdown = calculatePriorityScore(c, cases);
    if (breakdown.isOverridden) {
      return breakdown.tier === 'Critical';
    }
    return c.priority === 'urgent' || breakdown.tier === 'Critical';
  };

  const criticalIssues = cases.filter(isCriticalCase).length;
  const activeCriticalIssues = cases.filter(
    (c) => isCriticalCase(c) && c.status !== 'resolved'
  ).length;

  const resolutionRatePercent =
    totalIssues > 0 ? Math.round((resolvedIssues / totalIssues) * 100) : 0;

  return {
    totalIssues,
    pendingIssues,
    inProgressIssues,
    resolvedIssues,
    avgResolutionMinutes,
    avgResolutionFormatted,
    criticalIssues,
    activeCriticalIssues,
    resolutionRatePercent,
  };
}

export function computeCategoryMetrics(cases: CareCase[]): CategoryMetric[] {
  const map = new Map<string, CareCase[]>();
  for (const item of cases) {
    const existing = map.get(item.category) ?? [];
    existing.push(item);
    map.set(item.category, existing);
  }

  return Array.from(map.entries())
    .map(([category, items]) => {
      const resolvedItems = items.filter((i) => i.status === 'resolved');
      const avgResolutionMin =
        resolvedItems.length > 0
          ? Math.round(
              resolvedItems.reduce(
                (s, i) =>
                  s + (i.resolutionMinutes ?? i.responseMinutes * 4 + 24),
                0
              ) / resolvedItems.length
            )
          : Math.round(
              items.reduce((s, i) => s + i.responseMinutes * 4 + 18, 0) /
                items.length
            );

      return {
        category,
        shortLabel: SHORT_CATEGORY_LABELS[category] ?? category,
        total: items.length,
        active: items.length - resolvedItems.length,
        resolved: resolvedItems.length,
        avgResolutionMin,
      };
    })
    .sort((a, b) => b.total - a.total);
}

export function computeBuildingMetrics(cases: CareCase[]): BuildingMetric[] {
  const map = new Map<string, CareCase[]>();
  for (const item of cases) {
    const normalizedZone = item.campusZone.split('·')[0].trim();
    const existing = map.get(normalizedZone) ?? [];
    existing.push(item);
    map.set(normalizedZone, existing);
  }

  return Array.from(map.entries())
    .map(([building, items]) => ({
      building,
      shortBuilding: shortenBuildingName(building),
      pending: items.filter(
        (i) => i.status === 'reported' || i.status === 'verified'
      ).length,
      inProgress: items.filter(
        (i) => i.status === 'assigned' || i.status === 'in-progress'
      ).length,
      resolved: items.filter((i) => i.status === 'resolved').length,
      total: items.length,
    }))
    .sort((a, b) => b.total - a.total);
}

export function computeWeeklyTrends(cases: CareCase[]): WeeklyTrendPoint[] {
  return WEEKLY_BASELINE.map((base) => {
    const dayCases = cases.filter(
      (c) => (c.dayOfWeek ?? 'Sun') === base.day
    );
    const dayResolved = dayCases.filter((c) => c.status === 'resolved').length;

    return {
      day: base.day,
      reported: base.baseReported + dayCases.length,
      resolved: base.baseResolved + dayResolved,
    };
  });
}

export function computeResolutionPerformance(
  cases: CareCase[]
): ResolutionPerformancePoint[] {
  return WEEKLY_BASELINE.map((base) => {
    const dayResolved = cases.filter(
      (c) => (c.dayOfWeek ?? 'Sun') === base.day && c.status === 'resolved'
    );

    const liveAvg =
      dayResolved.length > 0
        ? Math.round(
            (base.baseAvgResolutionMin * 2 +
              dayResolved.reduce(
                (s, c) =>
                  s + (c.resolutionMinutes ?? c.responseMinutes * 4 + 24),
                0
              )) /
              (2 + dayResolved.length)
          )
        : base.baseAvgResolutionMin;

    const slaTargetMin = 75;
    const compliance = Math.max(
      76,
      Math.min(99, Math.round(100 - Math.max(0, liveAvg - 45) * 0.45))
    );

    return {
      day: base.day,
      avgMinutes: liveAvg,
      slaTargetMin,
      slaCompliance: compliance,
    };
  });
}
