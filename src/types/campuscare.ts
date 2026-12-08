export type NavSectionId =
  | 'overview'
  | 'issues'
  | 'report'
  | 'triage'
  | 'hubs'
  | 'analytics'
  | 'demo'
  | 'design-system'
  | 'issue-detail';

export type WorkspaceRole = 'Administrator' | 'Maintenance Worker' | 'Student';

export type CasePriority = 'urgent' | 'high' | 'standard' | 'low';

export type CaseStatus =
  | 'reported'
  | 'verified'
  | 'assigned'
  | 'in-progress'
  | 'resolved';

export type SupportCategory =
  | 'Mental Health'
  | 'Medical Triage'
  | 'Academic Stress'
  | 'Housing & Safety'
  | 'Peer Support'
  | 'Facilities & HVAC'
  | 'Campus Lighting & Access';

export type AiSuggestedPriority = 'High' | 'Medium' | 'Low';

export type ReportSeverityLabel = 'Critical' | 'High' | 'Medium' | 'Low';

export interface ReportAnalysisResult {
  source: 'ai' | 'fallback';
  model?: string;
  fallbackReason?: string;
  category: SupportCategory;
  suggestedSeverity: ReportSeverityLabel;
  generatedTitle: string;
  generatedDescription: string;
  recommendedTeam: string;
  confidence: number;
  visualObservations: string[];
}

export interface AiTriageAnalysis {
  caseId: string;
  sentimentLabel: string;
  sentimentPolarity: 'Negative' | 'Neutral' | 'Positive';
  distressScore: number;
  suggestedPriority: AiSuggestedPriority;
  confidence: number;
  rationale: string;
  analyzedAt: string;
}

export interface SupportingEvidence {
  id: string;
  submittedAt: string;
  locationNote: string;
  note: string;
  hasPhoto: boolean;
  photoName?: string;
}

export interface PriorityOverride {
  priority: CasePriority;
  tier: ReportSeverityLabel;
  score: number;
  reason: string;
  overriddenBy: string;
  overriddenAt: string;
}

export interface PriorityScoreBreakdown {
  totalScore: number;
  computedScore: number;
  tier: ReportSeverityLabel;
  computedTier: ReportSeverityLabel;
  factors: {
    severityPoints: number;
    safetyRiskPoints: number;
    safetyRiskReason: string;
    similarReportsPoints: number;
    similarReportsCount: number;
    issueAgePoints: number;
    issueAgeHours: number;
  };
  explanation: string;
  isOverridden: boolean;
  override?: PriorityOverride;
}

export interface DuplicateCandidate {
  existingCase: CareCase;
  similarityScore: number;
  reasons: string[];
}

export interface IssueImage {
  id: string;
  url: string;
  caption: string;
  uploadedBy: string;
  uploadedAt: string;
}

export interface ProgressNote {
  id: string;
  author: string;
  authorRole: WorkspaceRole;
  note: string;
  timestamp: string;
  statusAtTime: CaseStatus;
}

export interface StatusTimelineEntry {
  status: CaseStatus;
  label: string;
  timestamp: string;
  actor: string;
  actorRole: WorkspaceRole | 'System';
  note?: string;
}

export interface IssueTimestamps {
  reportedAt: string;
  verifiedAt?: string;
  assignedAt?: string;
  inProgressAt?: string;
  resolvedAt?: string;
  updatedAt: string;
}

export interface StaffMember {
  id: string;
  name: string;
  roleTitle: string;
  specialty: SupportCategory[];
  zone: string;
  activeLoad: number;
}

export interface CareCase {
  id: string;
  title: string;
  description: string;
  studentAlias: string;
  studentYear: string;
  reporter: string;
  campusZone: string;
  locationDetail?: string;
  category: SupportCategory;
  priority: CasePriority;
  status: CaseStatus;
  assignedStaff: string;
  assignedSpecialist: string;
  summary: string;
  submittedAt: string;
  dayOfWeek?: 'Mon' | 'Tue' | 'Wed' | 'Thu' | 'Fri' | 'Sat' | 'Sun';
  ageHours?: number;
  responseMinutes: number;
  resolutionMinutes?: number;
  analysisSource?: 'ai' | 'fallback' | 'manual';
  supportingEvidence?: SupportingEvidence[];
  priorityOverride?: PriorityOverride;
  images?: IssueImage[];
  resolutionImages?: IssueImage[];
  progressNotes?: ProgressNote[];
  statusTimeline?: StatusTimelineEntry[];
  timestamps?: IssueTimestamps;
}

export interface CampusHub {
  id: string;
  name: string;
  building: string;
  zone: string;
  leadCoordinator: string;
  activeSpecialists: number;
  openSlots: number;
  totalSlots: number;
  hours: string;
  focusAreas: string[];
  operationalState: 'open' | 'high-demand' | 'after-hours';
}

export interface NavItem {
  id: NavSectionId;
  label: string;
  description: string;
  group: 'operations' | 'resources' | 'system';
  shortcut: string;
}

export interface CategoryDistribution {
  category: SupportCategory;
  casesCount: number;
  avgResponseMinutes: number;
  sharePercent: number;
}

export interface WeeklyVolumePoint {
  day: string;
  intakes: number;
  resolved: number;
  avgMinutes: number;
}
