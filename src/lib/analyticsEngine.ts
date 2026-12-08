import { calculatePriorityScore } from '@/src/lib/priorityEngine';
import type { CareCase, SupportCategory } from '@/src/types/campuscare';

export interface SimulatedHistoricalRecord {
  id: string;
  building: string;
  locationDetail: string;
  category: SupportCategory;
  summary: string;
  resolutionMinutes: number;
  priorityScore: number;
  reportedWindow: string;
  isSimulatedBaseline: true;
}

export interface BuildingHotspotMetric {
  building: string;
  totalReports: number;
  liveReports: number;
  simulatedArchiveReports: number;
  activeBacklog: number;
  avgResolutionMinutes: number;
  avgPriorityScore: number;
  topCategory: SupportCategory;
  recurrenceDensity: 'High' | 'Elevated' | 'Moderate';
}

export interface RecurringLocationHotspot {
  key: string;
  building: string;
  location: string;
  category: SupportCategory;
  reportCount: number;
  evidenceCount: number;
  activeCount: number;
  avgResolutionMinutes: number;
  latestSummary: string;
  latestReportedAt: string;
  linkedLiveCaseId?: string;
  sourceLabel: 'Live + Simulated Archive' | 'Live Session Reports' | 'Simulated Archive';
}

export interface PreventiveRecommendation {
  id: string;
  building: string;
  location: string;
  category: SupportCategory;
  title: string;
  observedPattern: string;
  recommendedAction: string;
  suggestedCadence: string;
  recommendedOwner: string;
  historicalReportCount: number;
  corroborationCount: number;
  avgTurnaroundMinutes: number;
  linkedCaseIds: string[];
  urgencyLabel: 'High Focus' | 'Scheduled PM' | 'Routine Check';
}

/**
 * Clearly-labeled simulated 30-day historical maintenance archive representing
 * prior campus work orders so recurring facility hotspots can be identified
 * even on a fresh demo session.
 */
export const SIMULATED_HISTORICAL_ARCHIVE: SimulatedHistoricalRecord[] = [
  {
    id: 'HIST-2791',
    building: 'Turing Hall',
    locationDetail: 'Lab 302 · Wet Chemistry Prep',
    category: 'Facilities & HVAC',
    summary:
      'Simulated archive: Exhaust hood damper linkage slipped during evening purge cycle.',
    resolutionMinutes: 82,
    priorityScore: 74,
    reportedWindow: '11 days ago (Simulated)',
    isSimulatedBaseline: true,
  },
  {
    id: 'HIST-2764',
    building: 'Turing Hall',
    locationDetail: 'Lab 302 · Wet Chemistry Prep',
    category: 'Facilities & HVAC',
    summary:
      'Simulated archive: Differential pressure sensor fault triggered fume hood low-flow alert.',
    resolutionMinutes: 69,
    priorityScore: 71,
    reportedWindow: '24 days ago (Simulated)',
    isSimulatedBaseline: true,
  },
  {
    id: 'HIST-2782',
    building: 'Turing Hall',
    locationDetail: 'Lecture Hall 101 · Ceiling Grid',
    category: 'Facilities & HVAC',
    summary:
      'Simulated archive: Overhead LED dimming driver overheating in Lecture Hall 101 row 2.',
    resolutionMinutes: 64,
    priorityScore: 54,
    reportedWindow: '16 days ago (Simulated)',
    isSimulatedBaseline: true,
  },
  {
    id: 'HIST-2755',
    building: 'North Quad Residence',
    locationDetail: 'West Accessible Ramp & Bollards',
    category: 'Campus Lighting & Access',
    summary:
      'Simulated archive: Moisture intrusion tripped GFCI circuit feeding west ramp bollard fixtures.',
    resolutionMinutes: 76,
    priorityScore: 63,
    reportedWindow: '14 days ago (Simulated)',
    isSimulatedBaseline: true,
  },
  {
    id: 'HIST-2728',
    building: 'North Quad Residence',
    locationDetail: 'West Accessible Ramp & Bollards',
    category: 'Campus Lighting & Access',
    summary:
      'Simulated archive: Two exterior bollard lamps failed after heavy rain along North Quad ramp.',
    resolutionMinutes: 71,
    priorityScore: 60,
    reportedWindow: '27 days ago (Simulated)',
    isSimulatedBaseline: true,
  },
  {
    id: 'HIST-2770',
    building: 'Memorial Union',
    locationDetail: 'Elevator Core 2 · 2nd Floor Landing',
    category: 'Campus Lighting & Access',
    summary:
      'Simulated archive: Optical leveling sensor recalibrated on Core 2 passenger elevator.',
    resolutionMinutes: 94,
    priorityScore: 68,
    reportedWindow: '18 days ago (Simulated)',
    isSimulatedBaseline: true,
  },
  {
    id: 'HIST-2739',
    building: 'Memorial Union',
    locationDetail: 'Elevator Core 2 · 2nd Floor Landing',
    category: 'Campus Lighting & Access',
    summary:
      'Simulated archive: Door sill threshold alignment adjusted after 1.5-inch leveling drift.',
    resolutionMinutes: 88,
    priorityScore: 65,
    reportedWindow: '29 days ago (Simulated)',
    isSimulatedBaseline: true,
  },
  {
    id: 'HIST-2760',
    building: 'Engineering Library',
    locationDetail: 'Floor 4 · Quiet Reading Room',
    category: 'Facilities & HVAC',
    summary:
      'Simulated archive: Zone 4F VAV reheat valve stuck open causing warm afternoon airflow.',
    resolutionMinutes: 58,
    priorityScore: 44,
    reportedWindow: '19 days ago (Simulated)',
    isSimulatedBaseline: true,
  },
  {
    id: 'HIST-2719',
    building: 'West Hall Commons',
    locationDetail: '3rd Floor Residence Wing',
    category: 'Housing & Safety',
    summary:
      'Simulated archive: Acoustic door sweep & hallway quiet-hours lock latch adjusted on 3rd floor.',
    resolutionMinutes: 62,
    priorityScore: 48,
    reportedWindow: '22 days ago (Simulated)',
    isSimulatedBaseline: true,
  },
];

interface NormalizedAnalyticsEntry {
  id: string;
  building: string;
  location: string;
  category: SupportCategory;
  summary: string;
  isActive: boolean;
  resolutionMinutes: number;
  priorityScore: number;
  evidenceCount: number;
  reportedAt: string;
  isSimulated: boolean;
  liveCaseId?: string;
}

function buildCombinedEntries(
  cases: CareCase[],
  includeSimulatedArchive: boolean
): NormalizedAnalyticsEntry[] {
  const liveEntries: NormalizedAnalyticsEntry[] = cases.map((c) => {
    const breakdown = calculatePriorityScore(c, cases);
    return {
      id: c.id,
      building: c.campusZone.split('·')[0].trim(),
      location: c.locationDetail?.trim() || `${c.campusZone} · General Zone`,
      category: c.category,
      summary: c.description || c.summary,
      isActive: c.status !== 'resolved',
      resolutionMinutes: c.resolutionMinutes ?? c.responseMinutes * 4 + 24,
      priorityScore: breakdown.totalScore,
      evidenceCount: c.supportingEvidence?.length ?? 0,
      reportedAt: c.timestamps?.reportedAt ?? c.submittedAt,
      isSimulated: false,
      liveCaseId: c.id,
    };
  });

  if (!includeSimulatedArchive) return liveEntries;

  const archiveEntries: NormalizedAnalyticsEntry[] =
    SIMULATED_HISTORICAL_ARCHIVE.map((item) => ({
      id: item.id,
      building: item.building,
      location: item.locationDetail,
      category: item.category,
      summary: item.summary,
      isActive: false,
      resolutionMinutes: item.resolutionMinutes,
      priorityScore: item.priorityScore,
      evidenceCount: 0,
      reportedAt: item.reportedWindow,
      isSimulated: true,
    }));

  return [...liveEntries, ...archiveEntries];
}

export function computeProblematicBuildings(
  cases: CareCase[],
  includeSimulatedArchive = true
): BuildingHotspotMetric[] {
  const entries = buildCombinedEntries(cases, includeSimulatedArchive);
  const byBuilding = new Map<string, NormalizedAnalyticsEntry[]>();

  for (const entry of entries) {
    const list = byBuilding.get(entry.building) ?? [];
    list.push(entry);
    byBuilding.set(entry.building, list);
  }

  return Array.from(byBuilding.entries())
    .map(([building, items]) => {
      const catCounts = new Map<SupportCategory, number>();
      for (const item of items) {
        catCounts.set(item.category, (catCounts.get(item.category) ?? 0) + 1);
      }
      const topCategory =
        Array.from(catCounts.entries()).sort((a, b) => b[1] - a[1])[0]?.[0] ??
        'Facilities & HVAC';

      const avgResolutionMinutes = Math.round(
        items.reduce((sum, i) => sum + i.resolutionMinutes, 0) / items.length
      );
      const avgPriorityScore = Math.round(
        items.reduce((sum, i) => sum + i.priorityScore, 0) / items.length
      );
      const activeBacklog = items.filter((i) => i.isActive).length;
      const liveReports = items.filter((i) => !i.isSimulated).length;
      const simulatedArchiveReports = items.filter((i) => i.isSimulated).length;

      const recurrenceDensity: BuildingHotspotMetric['recurrenceDensity'] =
        items.length >= 4 || activeBacklog >= 2
          ? 'High'
          : items.length >= 3
            ? 'Elevated'
            : 'Moderate';

      return {
        building,
        totalReports: items.length,
        liveReports,
        simulatedArchiveReports,
        activeBacklog,
        avgResolutionMinutes,
        avgPriorityScore,
        topCategory,
        recurrenceDensity,
      };
    })
    .sort((a, b) => b.totalReports - a.totalReports || b.avgPriorityScore - a.avgPriorityScore);
}

export function computeRecurringLocations(
  cases: CareCase[],
  includeSimulatedArchive = true
): RecurringLocationHotspot[] {
  const entries = buildCombinedEntries(cases, includeSimulatedArchive);
  const groups = new Map<string, NormalizedAnalyticsEntry[]>();

  for (const entry of entries) {
    const normalizedLoc = entry.location.toLowerCase();
    const key = `${entry.building.toLowerCase()}::${normalizedLoc}`;
    const list = groups.get(key) ?? [];
    list.push(entry);
    groups.set(key, list);
  }

  return Array.from(groups.entries())
    .map(([key, items]) => {
      const first = items[0];
      const liveItem = items.find((i) => Boolean(i.liveCaseId));
      const hasLive = items.some((i) => !i.isSimulated);
      const hasSim = items.some((i) => i.isSimulated);
      const sourceLabel: RecurringLocationHotspot['sourceLabel'] =
        hasLive && hasSim
          ? 'Live + Simulated Archive'
          : hasLive
            ? 'Live Session Reports'
            : 'Simulated Archive';

      return {
        key,
        building: first.building,
        location: first.location,
        category: first.category,
        reportCount: items.length,
        evidenceCount: items.reduce((s, i) => s + i.evidenceCount, 0),
        activeCount: items.filter((i) => i.isActive).length,
        avgResolutionMinutes: Math.round(
          items.reduce((s, i) => s + i.resolutionMinutes, 0) / items.length
        ),
        latestSummary: liveItem?.summary ?? first.summary,
        latestReportedAt: liveItem?.reportedAt ?? first.reportedAt,
        linkedLiveCaseId: liveItem?.liveCaseId,
        sourceLabel,
      };
    })
    .filter((spot) => spot.reportCount >= 2 || spot.evidenceCount > 0)
    .sort(
      (a, b) =>
        b.reportCount + b.evidenceCount - (a.reportCount + a.evidenceCount)
    );
}

const PM_PLAYBOOK: Record<
  string,
  {
    titlePrefix: string;
    action: string;
    cadence: string;
    owner: string;
  }
> = {
  'Facilities & HVAC::fume': {
    titlePrefix: 'Fume Hood Airflow & Damper Calibration',
    action:
      'Perform preventive inspection of exhaust belt tension, differential pressure sensors, and VAV damper linkages prior to peak lab schedule.',
    cadence: 'Every 60 days',
    owner: 'Marcus Vance · Lead Facilities Tech',
  },
  'Facilities & HVAC::thermostat': {
    titlePrefix: 'Zone HVAC Thermistor & VAV Reheat Check',
    action:
      'Inspect zone thermistor drift, flush reheat actuator valves, and balance supply airflow across reading room diffusers.',
    cadence: 'Quarterly (pre-semester)',
    owner: 'Marcus Vance · Lead Facilities Tech',
  },
  'Facilities & HVAC::led': {
    titlePrefix: 'Lecture Hall LED Driver & Ballast Inspection',
    action:
      'Audit 0-10V dimming drivers and thermal dissipation in ceiling fixture rows during scheduled low-occupancy maintenance windows.',
    cadence: 'Semi-annual',
    owner: 'Priya Nair · Electrical & Lighting',
  },
  'Campus Lighting & Access::bollard': {
    titlePrefix: 'Exterior Bollard Conduit & GFCI Weatherproofing',
    action:
      'Reseal junction box gaskets, test GFCI trip thresholds, and upgrade moisture-exposed pathway bollard drivers along accessible ramps.',
    cadence: 'Before rainy season & quarterly',
    owner: 'Priya Nair · Electrical & Lighting',
  },
  'Campus Lighting & Access::elevator': {
    titlePrefix: 'Elevator Optical Leveling & Sill Alignment Service',
    action:
      'Clean optical floor-leveling vanes, inspect threshold clearances, and verify load-compensation firmware calibration on Core 2.',
    cadence: 'Monthly PM inspection',
    owner: 'Devon Brooks · Access Technicians',
  },
};

function matchPlaybook(category: SupportCategory, combinedText: string) {
  const lower = combinedText.toLowerCase();
  if (
    category === 'Facilities & HVAC' &&
    /fume|hood|exhaust|airflow|lab/.test(lower)
  ) {
    return PM_PLAYBOOK['Facilities & HVAC::fume'];
  }
  if (
    category === 'Facilities & HVAC' &&
    /thermostat|hvac|warm|heat|cool|reading/.test(lower)
  ) {
    return PM_PLAYBOOK['Facilities & HVAC::thermostat'];
  }
  if (/led|ballast|flicker|lecture/.test(lower)) {
    return PM_PLAYBOOK['Facilities & HVAC::led'];
  }
  if (/bollard|ramp|walkway|light|gfci|dark/.test(lower)) {
    return PM_PLAYBOOK['Campus Lighting & Access::bollard'];
  }
  if (/elevator|leveling|threshold|core 2/.test(lower)) {
    return PM_PLAYBOOK['Campus Lighting & Access::elevator'];
  }

  return {
    titlePrefix: `${category} Preventive Audit`,
    action: `Conduct scheduled inspection and root-cause verification of recurring ${category.toLowerCase()} reports in this zone.`,
    cadence: 'Quarterly review',
    owner: 'Marcus Vance · Lead Facilities Tech',
  };
}

export function generatePreventiveRecommendations(
  cases: CareCase[],
  includeSimulatedArchive = true
): PreventiveRecommendation[] {
  const entries = buildCombinedEntries(cases, includeSimulatedArchive);
  const groups = new Map<string, NormalizedAnalyticsEntry[]>();

  for (const entry of entries) {
    const key = `${entry.building}::${entry.location}::${entry.category}`;
    const list = groups.get(key) ?? [];
    list.push(entry);
    groups.set(key, list);
  }

  const recommendations: PreventiveRecommendation[] = [];

  for (const [key, items] of groups.entries()) {
    const totalCount = items.length;
    const corroborationCount = items.reduce(
      (sum, i) => sum + i.evidenceCount,
      0
    );
    if (totalCount < 2 && corroborationCount === 0) continue;

    const first = items[0];
    const combinedSummary = items.map((i) => i.summary).join(' ');
    const playbook = matchPlaybook(first.category, combinedSummary);
    const avgTurnaroundMinutes = Math.round(
      items.reduce((sum, i) => sum + i.resolutionMinutes, 0) / items.length
    );
    const avgScore = Math.round(
      items.reduce((sum, i) => sum + i.priorityScore, 0) / items.length
    );
    const hasActive = items.some((i) => i.isActive);

    const urgencyLabel: PreventiveRecommendation['urgencyLabel'] =
      hasActive && avgScore >= 60
        ? 'High Focus'
        : totalCount >= 3 || avgTurnaroundMinutes > 75
          ? 'Scheduled PM'
          : 'Routine Check';

    recommendations.push({
      id: `PM-${key.replace(/[^a-zA-Z0-9]/g, '').slice(0, 10).toUpperCase()}`,
      building: first.building,
      location: first.location,
      category: first.category,
      title: `${playbook.titlePrefix} — ${first.building}`,
      observedPattern: `Observed ${totalCount} historical report${totalCount === 1 ? '' : 's'}${corroborationCount > 0 ? ` (+${corroborationCount} corroborating submission${corroborationCount === 1 ? '' : 's'})` : ''} at ${first.location} averaging ${avgTurnaroundMinutes}m resolution time.`,
      recommendedAction: playbook.action,
      suggestedCadence: playbook.cadence,
      recommendedOwner: playbook.owner,
      historicalReportCount: totalCount,
      corroborationCount,
      avgTurnaroundMinutes,
      linkedCaseIds: items.map((i) => i.id),
      urgencyLabel,
    });
  }

  return recommendations.sort(
    (a, b) =>
      b.historicalReportCount +
      b.corroborationCount -
      (a.historicalReportCount + a.corroborationCount)
  );
}
