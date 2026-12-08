import { useCallback, useEffect, useState } from 'react';
import { LandingPage } from '@/src/components/landing/LandingPage';
import { AppShell } from '@/src/components/layout/AppShell';
import { DemoModeBanner } from '@/src/components/layout/DemoModeBanner';
import { AnalyticsView } from '@/src/components/views/AnalyticsView';
import { CampusHubsView } from '@/src/components/views/CampusHubsView';
import { DesignSystemView } from '@/src/components/views/DesignSystemView';
import { HackathonDemoView } from '@/src/components/views/HackathonDemoView';
import { IssueDetailView } from '@/src/components/views/IssueDetailView';
import { IssueManagementView } from '@/src/components/views/IssueManagementView';
import { OverviewView } from '@/src/components/views/OverviewView';
import { ReportIssueView } from '@/src/components/views/ReportIssueView';
import { TriageQueueView } from '@/src/components/views/TriageQueueView';
import { useAuth } from '@/src/context/AuthContext';
import { WORKSPACE_PERSONAS } from '@/src/data/campusCareData';
import {
  addProgressNoteOnServer,
  addResolutionPhotoOnServer,
  assignStaffOnServer,
  attachEvidenceOnServer,
  createIssueOnServer,
  extractBase64FromDataUrl,
  fetchIssuesFromServer,
  fetchNotificationsFromServer,
  markAllNotificationsReadOnServer,
  markNotificationReadOnServer,
  transitionStatusOnServer,
  updatePriorityOverrideOnServer,
  verifyIssueOnServer,
  type NotificationItem,
} from '@/src/lib/campusCareApi';
import { findDuplicateCandidates } from '@/src/lib/priorityEngine';
import {
  loadDemoReports,
  resetDemoReports,
  saveDemoReports,
} from '@/src/lib/reportApi';
import {
  analyzeIntakeSentiment,
  mapSuggestedPriorityToCasePriority,
} from '@/src/lib/triageApi';
import type {
  AiTriageAnalysis,
  CareCase,
  CasePriority,
  CaseStatus,
  IssueImage,
  NavSectionId,
  PriorityOverride,
  ProgressNote,
  StatusTimelineEntry,
  SupportingEvidence,
  WorkspaceRole,
} from '@/src/types/campuscare';

const STATUS_LABELS: Record<CaseStatus, string> = {
  reported: 'Reported',
  verified: 'Verified',
  assigned: 'Assigned',
  'in-progress': 'In Progress',
  resolved: 'Resolved',
};

const DEMO_NOTIFICATIONS_KEY = 'campuscare_demo_notifications_v1';

const INITIAL_DEMO_NOTIFICATIONS: NotificationItem[] = [
  {
    id: 'N-101',
    recipientRole: 'Administrator',
    issueCode: 'CC-2846',
    eventType: 'report_submitted',
    title: 'Urgent Airflow Report Logged (CC-2846)',
    message:
      'Fume Hood Exhaust Airflow Alarm in Lab 302 was verified and awaits HVAC crew assignment.',
    actorName: 'Dr. Maya Lin · Campus Administrator',
    isRead: false,
    createdAt: new Date(Date.now() - 1000 * 60 * 14).toISOString(),
  },
  {
    id: 'N-102',
    recipientRole: 'Maintenance Staff',
    issueCode: 'CC-2844',
    eventType: 'assigned',
    title: 'Active Lighting Dispatch (CC-2844)',
    message:
      'Priya Nair · Electrical & Lighting is assigned to North Quad West Accessible Ramp bollards.',
    actorName: 'Dr. Maya Lin · Campus Administrator',
    isRead: false,
    createdAt: new Date(Date.now() - 1000 * 60 * 32).toISOString(),
  },
  {
    id: 'N-103',
    recipientRole: 'Student',
    issueCode: 'CC-2841',
    eventType: 'resolved',
    title: 'Issue Resolved (CC-2841)',
    message:
      'Reading room thermostat replacement in Engineering Library Floor 4 has been verified and closed.',
    actorName: 'Marcus Vance · Lead Facilities Tech',
    isRead: true,
    createdAt: new Date(Date.now() - 1000 * 60 * 95).toISOString(),
  },
];

function loadDemoNotifications(): NotificationItem[] {
  try {
    const raw = window.localStorage.getItem(DEMO_NOTIFICATIONS_KEY);
    if (!raw) return INITIAL_DEMO_NOTIFICATIONS;
    const parsed = JSON.parse(raw) as unknown;
    return Array.isArray(parsed) && parsed.length > 0
      ? (parsed as NotificationItem[])
      : INITIAL_DEMO_NOTIFICATIONS;
  } catch {
    return INITIAL_DEMO_NOTIFICATIONS;
  }
}

function formatNowLabel(): string {
  const formattedTime = new Date().toLocaleTimeString([], {
    hour: 'numeric',
    minute: '2-digit',
  });
  return `Today · ${formattedTime}`;
}

function mapDbRoleToWorkspace(
  role: 'Student' | 'Maintenance Staff' | 'Administrator'
): WorkspaceRole {
  if (role === 'Administrator') return 'Administrator';
  if (role === 'Maintenance Staff') return 'Maintenance Worker';
  return 'Student';
}

export default function App() {
  const {
    isAuthenticated,
    isAdmin,
    profile,
    effectiveRole,
    getFreshToken,
    syncSessionWithRole,
    authError,
  } = useAuth();

  const [surfaceMode, setSurfaceMode] = useState<'landing' | 'dashboard'>(
    'landing'
  );
  const [activeSection, setActiveSection] = useState<NavSectionId>('overview');
  const [returnSection, setReturnSection] = useState<NavSectionId>('issues');
  const [detailIssueId, setDetailIssueId] = useState<string | null>(null);
  const [cases, setCases] = useState<CareCase[]>(() => loadDemoReports());
  const [notifications, setNotifications] = useState<NotificationItem[]>(() =>
    loadDemoNotifications()
  );
  const [globalSearch, setGlobalSearch] = useState('');
  const [isDark, setIsDark] = useState(true);
  const [activeRole, setActiveRole] = useState<WorkspaceRole>('Administrator');
  const [syncError, setSyncError] = useState<string | null>(null);

  const [aiAnalysisByCaseId, setAiAnalysisByCaseId] = useState<
    Record<string, AiTriageAnalysis>
  >({});
  const [isScoringBatch, setIsScoringBatch] = useState(false);
  const [scoringCaseIds, setScoringCaseIds] = useState<string[]>([]);
  const [aiError, setAiError] = useState<string | null>(null);

  useEffect(() => {
    if (!isAuthenticated) {
      saveDemoReports(cases);
    }
  }, [cases, isAuthenticated]);

  useEffect(() => {
    if (!isAuthenticated) {
      try {
        window.localStorage.setItem(
          DEMO_NOTIFICATIONS_KEY,
          JSON.stringify(notifications.slice(0, 40))
        );
      } catch {
        // Ignore storage quota errors
      }
    }
  }, [notifications, isAuthenticated]);

  useEffect(() => {
    const root = document.documentElement;
    if (isDark) {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
  }, [isDark]);

  useEffect(() => {
    if (isAuthenticated) {
      setActiveRole(mapDbRoleToWorkspace(effectiveRole));
    }
  }, [isAuthenticated, effectiveRole]);

  const refreshFromBackend = useCallback(
    async (roleOverride?: WorkspaceRole) => {
      if (!isAuthenticated) return;
      try {
        const token = await getFreshToken();
        if (!token) return;
        const roleToUse = roleOverride ?? activeRole;
        const [serverIssues, serverNotifications] = await Promise.all([
          fetchIssuesFromServer(token, roleToUse),
          fetchNotificationsFromServer(token, roleToUse),
        ]);
        setCases(serverIssues);
        setNotifications(serverNotifications);
        setSyncError(null);
      } catch (err) {
        setSyncError(
          err instanceof Error
            ? err.message
            : 'Unable to synchronize workspace data.'
        );
      }
    },
    [isAuthenticated, getFreshToken, activeRole]
  );

  useEffect(() => {
    if (isAuthenticated) {
      void refreshFromBackend(mapDbRoleToWorkspace(effectiveRole));
    } else {
      setCases(loadDemoReports());
      setNotifications(loadDemoNotifications());
    }
  }, [isAuthenticated, effectiveRole, refreshFromBackend]);

  const appendLocalNotifications = useCallback(
    (items: Omit<NotificationItem, 'id' | 'createdAt' | 'isRead'>[]) => {
      const nowIso = new Date().toISOString();
      setNotifications((prev) => [
        ...items.map((item, idx) => ({
          ...item,
          id: `N-${Date.now()}-${idx}`,
          isRead: false,
          createdAt: nowIso,
        })),
        ...prev,
      ]);
    },
    []
  );

  const detailIssue =
    cases.find((item) => item.id === detailIssueId) ?? cases[0] ?? null;

  const openIntakeCount = cases.filter(
    (item) => item.status !== 'resolved'
  ).length;

  const handleChangeRole = (nextRole: WorkspaceRole) => {
    if (isAuthenticated && !isAdmin) {
      return;
    }
    setActiveRole(nextRole);
    if (isAuthenticated && isAdmin) {
      void (async () => {
        try {
          await syncSessionWithRole(nextRole);
          await refreshFromBackend(nextRole);
        } catch (err) {
          setSyncError(
            err instanceof Error ? err.message : 'Unable to switch role.'
          );
        }
      })();
    }
  };

  const handleSelectSection = (section: NavSectionId) => {
    if (section !== 'issue-detail') {
      setReturnSection(section);
    }
    setActiveSection(section);
  };

  const handleOpenIssueDetail = (caseId: string) => {
    if (activeSection !== 'issue-detail') {
      setReturnSection(activeSection);
    }
    setDetailIssueId(caseId);
    setActiveSection('issue-detail');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleAnalyzeCases = async (targetCases: CareCase[]) => {
    if (targetCases.length === 0) return;

    const isBatch = targetCases.length > 1;
    const targetIds = targetCases.map((c) => c.id);

    setAiError(null);
    if (isBatch) {
      setIsScoringBatch(true);
    } else {
      setScoringCaseIds((prev) => [...new Set([...prev, ...targetIds])]);
    }

    try {
      const results = await analyzeIntakeSentiment(targetCases);
      setAiAnalysisByCaseId((prev) => {
        const next = { ...prev };
        for (const item of results) {
          if (item.caseId) {
            next[item.caseId] = item;
          }
        }
        return next;
      });
    } catch (err) {
      setAiError(
        err instanceof Error
          ? err.message
          : 'Unable to run AI sentiment triage right now.'
      );
    } finally {
      if (isBatch) {
        setIsScoringBatch(false);
      } else {
        setScoringCaseIds((prev) =>
          prev.filter((id) => !targetIds.includes(id))
        );
      }
    }
  };

  const submitReportInternal = async (
    created: CareCase,
    openDetailAfter = false
  ): Promise<CareCase | null> => {
    const actor = isAuthenticated
      ? profile?.fullName || WORKSPACE_PERSONAS[activeRole]
      : WORKSPACE_PERSONAS[activeRole];

    const duplicateMatches = findDuplicateCandidates(
      {
        building: created.campusZone,
        locationDetail: created.locationDetail ?? '',
        category: created.category,
        description: created.description,
      },
      cases
    );

    if (!isAuthenticated) {
      setCases((prev) => [created, ...prev]);
      const localAlerts: Omit<NotificationItem, 'id' | 'createdAt' | 'isRead'>[] =
        [
          {
            recipientRole: 'Administrator',
            issueCode: created.id,
            eventType: 'report_submitted',
            title: `New Issue Reported (${created.id})`,
            message: `${actor} submitted "${created.title}" at ${created.campusZone}.`,
            actorName: actor,
          },
          {
            recipientRole: 'Student',
            issueCode: created.id,
            eventType: 'report_submitted',
            title: `Report Received (${created.id})`,
            message: `Your report "${created.title}" is queued for verification.`,
            actorName: 'CampusCare Operations',
          },
        ];

      if (duplicateMatches.length > 0) {
        localAlerts.push({
          recipientRole: 'Administrator',
          issueCode: created.id,
          eventType: 'duplicate_detected',
          title: `Possible Duplicate Match (${created.id} ↔ ${duplicateMatches[0].existingCase.id})`,
          message: `${duplicateMatches[0].similarityScore}% similarity detected in ${created.campusZone}.`,
          actorName: 'CampusCare Duplicate Guard',
        });
      }

      appendLocalNotifications(localAlerts);
      if (openDetailAfter) {
        handleOpenIssueDetail(created.id);
      }
      void handleAnalyzeCases([created]);
      return created;
    }

    try {
      const token = await getFreshToken();
      if (!token) {
        throw new Error('Authentication session expired. Please sign in again.');
      }

      const firstImg = created.images?.[0];
      const extracted = extractBase64FromDataUrl(firstImg?.url);

      const { createdCase } = await createIssueOnServer(token, activeRole, {
        title: created.title,
        description: created.description,
        category: created.category,
        building: created.campusZone,
        locationDetail: created.locationDetail,
        priority: created.priority,
        analysisSource: created.analysisSource,
        imageBase64: extracted.base64,
        imageMimeType: extracted.mimeType,
        imageCaption: firstImg?.caption,
      });

      await refreshFromBackend();
      if (openDetailAfter) {
        handleOpenIssueDetail(createdCase.id);
      }
      void handleAnalyzeCases([createdCase]);
      return createdCase;
    } catch (err) {
      setSyncError(
        err instanceof Error ? err.message : 'Unable to save report.'
      );
      return null;
    }
  };

  const handleAddReport = (created: CareCase): Promise<CareCase | null> => {
    return submitReportInternal(created, false);
  };

  const handleResetDemoStorage = () => {
    if (isAuthenticated) {
      void refreshFromBackend();
      return;
    }
    const restored = resetDemoReports();
    setCases(restored);
    setNotifications(INITIAL_DEMO_NOTIFICATIONS);
    setDetailIssueId(null);
  };

  const handleTransitionStatus = async (
    caseId: string,
    nextStatus: CaseStatus,
    note?: string,
    roleOverride?: WorkspaceRole
  ): Promise<boolean> => {
    const effective = roleOverride ?? activeRole;
    const nowLabel = formatNowLabel();
    const actor = isAuthenticated
      ? profile?.fullName || WORKSPACE_PERSONAS[effective]
      : WORKSPACE_PERSONAS[effective];

    if (!isAuthenticated) {
      const target = cases.find((c) => c.id === caseId);
      setCases((prev) =>
        prev.map((item) => {
          if (item.id !== caseId) return item;

          const nextTimestamps = {
            reportedAt: item.timestamps?.reportedAt ?? item.submittedAt,
            verifiedAt: item.timestamps?.verifiedAt,
            assignedAt: item.timestamps?.assignedAt,
            inProgressAt: item.timestamps?.inProgressAt,
            resolvedAt: item.timestamps?.resolvedAt,
            updatedAt: nowLabel,
          };

          if (nextStatus === 'verified' && !nextTimestamps.verifiedAt) {
            nextTimestamps.verifiedAt = nowLabel;
          }
          if (nextStatus === 'assigned' && !nextTimestamps.assignedAt) {
            nextTimestamps.assignedAt = nowLabel;
          }
          if (nextStatus === 'in-progress' && !nextTimestamps.inProgressAt) {
            nextTimestamps.inProgressAt = nowLabel;
          }
          if (nextStatus === 'resolved') {
            nextTimestamps.resolvedAt = nowLabel;
          }

          const timelineEntry: StatusTimelineEntry = {
            status: nextStatus,
            label: STATUS_LABELS[nextStatus],
            timestamp: nowLabel,
            actor,
            actorRole: effective,
            note,
          };

          const extraNote: ProgressNote | null = note
            ? {
                id: `PN-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
                author: actor,
                authorRole: effective,
                note,
                timestamp: nowLabel,
                statusAtTime: nextStatus,
              }
            : null;

          return {
            ...item,
            status: nextStatus,
            resolutionMinutes:
              nextStatus === 'resolved'
                ? (item.resolutionMinutes ?? item.responseMinutes * 4 + 28)
                : item.resolutionMinutes,
            timestamps: nextTimestamps,
            statusTimeline: [...(item.statusTimeline ?? []), timelineEntry],
            progressNotes: extraNote
              ? [...(item.progressNotes ?? []), extraNote]
              : (item.progressNotes ?? []),
          };
        })
      );

      appendLocalNotifications([
        {
          recipientRole: 'Student',
          issueCode: caseId,
          eventType: nextStatus === 'resolved' ? 'resolved' : 'status_changed',
          title:
            nextStatus === 'resolved'
              ? `Issue Resolved (${caseId})`
              : `Status Updated to ${STATUS_LABELS[nextStatus]} (${caseId})`,
          message:
            note ||
            `${target?.title ?? caseId} moved to ${STATUS_LABELS[nextStatus]}.`,
          actorName: actor,
        },
      ]);
      return true;
    }

    try {
      const token = await getFreshToken();
      if (!token) {
        throw new Error('Authentication session expired. Please sign in again.');
      }
      if (nextStatus === 'verified') {
        await verifyIssueOnServer(token, effective, caseId, note);
      } else {
        await transitionStatusOnServer(token, effective, caseId, nextStatus, note);
      }
      await refreshFromBackend(effective);
      return true;
    } catch (err) {
      setSyncError(
        err instanceof Error ? err.message : 'Unable to update issue status.'
      );
      return false;
    }
  };

  const handleVerifyIssue = (
    caseId: string,
    note?: string,
    roleOverride?: WorkspaceRole
  ): Promise<boolean> => {
    return handleTransitionStatus(
      caseId,
      'verified',
      note ?? 'Issue verified by administrator and queued for staff assignment.',
      roleOverride
    );
  };

  const handleAssignStaff = async (
    caseId: string,
    staffName: string,
    note?: string,
    roleOverride?: WorkspaceRole
  ): Promise<boolean> => {
    const effective = roleOverride ?? activeRole;
    const nowLabel = formatNowLabel();
    const actor = isAuthenticated
      ? profile?.fullName || WORKSPACE_PERSONAS[effective]
      : WORKSPACE_PERSONAS[effective];

    if (!isAuthenticated) {
      const target = cases.find((c) => c.id === caseId);
      setCases((prev) =>
        prev.map((item) => {
          if (item.id !== caseId) return item;

          const nextStatus: CaseStatus =
            item.status === 'reported' || item.status === 'verified'
              ? 'assigned'
              : item.status;

          const assignMessage =
            note || `Assigned to ${staffName} for field response.`;

          const timelineEntry: StatusTimelineEntry = {
            status: 'assigned',
            label: 'Assigned',
            timestamp: nowLabel,
            actor,
            actorRole: effective,
            note: assignMessage,
          };

          const progressEntry: ProgressNote = {
            id: `PN-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
            author: actor,
            authorRole: effective,
            note: assignMessage,
            timestamp: nowLabel,
            statusAtTime: nextStatus,
          };

          return {
            ...item,
            status: nextStatus,
            assignedStaff: staffName,
            assignedSpecialist: staffName,
            timestamps: {
              reportedAt: item.timestamps?.reportedAt ?? item.submittedAt,
              verifiedAt: item.timestamps?.verifiedAt ?? nowLabel,
              assignedAt: nowLabel,
              inProgressAt: item.timestamps?.inProgressAt,
              resolvedAt: item.timestamps?.resolvedAt,
              updatedAt: nowLabel,
            },
            statusTimeline: [...(item.statusTimeline ?? []), timelineEntry],
            progressNotes: [...(item.progressNotes ?? []), progressEntry],
          };
        })
      );

      appendLocalNotifications([
        {
          recipientRole: 'Maintenance Staff',
          issueCode: caseId,
          eventType: 'assigned',
          title: `Work Order Assigned (${caseId})`,
          message: `${staffName} assigned to "${target?.title ?? caseId}".`,
          actorName: actor,
        },
        {
          recipientRole: 'Student',
          issueCode: caseId,
          eventType: 'assigned',
          title: `Staff Assigned to ${caseId}`,
          message: `${staffName} is assigned to investigate your report.`,
          actorName: actor,
        },
      ]);
      return true;
    }

    try {
      const token = await getFreshToken();
      if (!token) {
        throw new Error('Authentication session expired. Please sign in again.');
      }
      await assignStaffOnServer(token, effective, caseId, staffName, note);
      await refreshFromBackend(effective);
      return true;
    } catch (err) {
      setSyncError(
        err instanceof Error ? err.message : 'Unable to assign staff.'
      );
      return false;
    }
  };

  const handleAddProgressNote = async (
    caseId: string,
    noteText: string
  ): Promise<boolean> => {
    const nowLabel = formatNowLabel();
    const actor = isAuthenticated
      ? profile?.fullName || WORKSPACE_PERSONAS[activeRole]
      : WORKSPACE_PERSONAS[activeRole];

    if (!isAuthenticated) {
      setCases((prev) =>
        prev.map((item) => {
          if (item.id !== caseId) return item;
          const entry: ProgressNote = {
            id: `PN-${Date.now()}`,
            author: actor,
            authorRole: activeRole,
            note: noteText,
            timestamp: nowLabel,
            statusAtTime: item.status,
          };
          return {
            ...item,
            progressNotes: [...(item.progressNotes ?? []), entry],
            timestamps: {
              reportedAt: item.timestamps?.reportedAt ?? item.submittedAt,
              verifiedAt: item.timestamps?.verifiedAt,
              assignedAt: item.timestamps?.assignedAt,
              inProgressAt: item.timestamps?.inProgressAt,
              resolvedAt: item.timestamps?.resolvedAt,
              updatedAt: nowLabel,
            },
          };
        })
      );
      return true;
    }

    try {
      const token = await getFreshToken();
      if (!token) {
        throw new Error('Authentication session expired. Please sign in again.');
      }
      await addProgressNoteOnServer(token, activeRole, caseId, noteText);
      await refreshFromBackend();
      return true;
    } catch (err) {
      setSyncError(
        err instanceof Error ? err.message : 'Unable to save progress note.'
      );
      return false;
    }
  };

  const handleAddResolutionPhoto = async (
    caseId: string,
    photo: IssueImage,
    roleOverride?: WorkspaceRole
  ): Promise<boolean> => {
    const effective = roleOverride ?? activeRole;
    const nowLabel = formatNowLabel();
    const actor = isAuthenticated
      ? profile?.fullName || WORKSPACE_PERSONAS[effective]
      : WORKSPACE_PERSONAS[effective];

    if (!isAuthenticated) {
      setCases((prev) =>
        prev.map((item) => {
          if (item.id !== caseId) return item;
          const noteEntry: ProgressNote = {
            id: `PN-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
            author: actor,
            authorRole: effective,
            note: `Uploaded resolution photo: ${photo.caption}`,
            timestamp: nowLabel,
            statusAtTime: item.status,
          };
          return {
            ...item,
            resolutionImages: [...(item.resolutionImages ?? []), photo],
            progressNotes: [...(item.progressNotes ?? []), noteEntry],
            timestamps: {
              reportedAt: item.timestamps?.reportedAt ?? item.submittedAt,
              verifiedAt: item.timestamps?.verifiedAt,
              assignedAt: item.timestamps?.assignedAt,
              inProgressAt: item.timestamps?.inProgressAt,
              resolvedAt: item.timestamps?.resolvedAt,
              updatedAt: nowLabel,
            },
          };
        })
      );
      return true;
    }

    try {
      const token = await getFreshToken();
      if (!token) {
        throw new Error('Authentication session expired. Please sign in again.');
      }
      const extracted = extractBase64FromDataUrl(photo.url);
      await addResolutionPhotoOnServer(token, effective, caseId, {
        imageBase64: extracted.base64,
        imageMimeType: extracted.mimeType,
        assetUrl: !extracted.base64 ? photo.url : undefined,
        caption: photo.caption,
      });
      await refreshFromBackend(effective);
      return true;
    } catch (err) {
      setSyncError(
        err instanceof Error
          ? err.message
          : 'Unable to upload resolution photo.'
      );
      return false;
    }
  };

  const handleUpdatePriority = (caseId: string, nextPriority: CasePriority) => {
    setCases((prev) =>
      prev.map((item) =>
        item.id === caseId ? { ...item, priority: nextPriority } : item
      )
    );
  };

  const handleAttachEvidence = async (
    caseId: string,
    evidence: SupportingEvidence,
    imageAttachment?: { imageBase64?: string; imageMimeType?: string }
  ): Promise<boolean> => {
    const actor = isAuthenticated
      ? profile?.fullName || WORKSPACE_PERSONAS[activeRole]
      : WORKSPACE_PERSONAS[activeRole];

    if (!isAuthenticated) {
      setCases((prev) =>
        prev.map((item) =>
          item.id === caseId
            ? {
                ...item,
                supportingEvidence: [
                  ...(item.supportingEvidence ?? []),
                  evidence,
                ],
              }
            : item
        )
      );
      appendLocalNotifications([
        {
          recipientRole: 'Administrator',
          issueCode: caseId,
          eventType: 'duplicate_detected',
          title: `Duplicate Corroboration Added (${caseId})`,
          message: `${actor} linked supporting evidence (${evidence.locationNote}): ${evidence.note}`,
          actorName: actor,
        },
      ]);
      return true;
    }

    try {
      const token = await getFreshToken();
      if (!token) {
        throw new Error('Authentication session expired. Please sign in again.');
      }
      await attachEvidenceOnServer(token, activeRole, caseId, {
        locationNote: evidence.locationNote,
        note: evidence.note,
        photoName: evidence.photoName,
        imageBase64: imageAttachment?.imageBase64,
        imageMimeType: imageAttachment?.imageMimeType,
      });
      await refreshFromBackend();
      return true;
    } catch (err) {
      setSyncError(
        err instanceof Error
          ? err.message
          : 'Unable to attach supporting evidence.'
      );
      return false;
    }
  };

  const handleApplyAdminOverride = async (
    caseId: string,
    override: PriorityOverride
  ): Promise<boolean> => {
    if (!isAuthenticated) {
      setCases((prev) =>
        prev.map((item) =>
          item.id === caseId ? { ...item, priorityOverride: override } : item
        )
      );
      return true;
    }

    try {
      const token = await getFreshToken();
      if (!token) {
        throw new Error('Authentication session expired. Please sign in again.');
      }
      await updatePriorityOverrideOnServer(
        token,
        activeRole,
        caseId,
        override
      );
      await refreshFromBackend();
      return true;
    } catch (err) {
      setSyncError(
        err instanceof Error
          ? err.message
          : 'Unable to apply priority override.'
      );
      return false;
    }
  };

  const handleClearAdminOverride = async (caseId: string): Promise<boolean> => {
    if (!isAuthenticated) {
      setCases((prev) =>
        prev.map((item) =>
          item.id === caseId ? { ...item, priorityOverride: undefined } : item
        )
      );
      return true;
    }

    try {
      const token = await getFreshToken();
      if (!token) {
        throw new Error('Authentication session expired. Please sign in again.');
      }
      await updatePriorityOverrideOnServer(token, activeRole, caseId, null);
      await refreshFromBackend();
      return true;
    } catch (err) {
      setSyncError(
        err instanceof Error
          ? err.message
          : 'Unable to clear priority override.'
      );
      return false;
    }
  };

  const handleApplyAllSuggestions = (caseIds: string[]) => {
    setCases((prev) =>
      prev.map((item) => {
        if (!caseIds.includes(item.id)) return item;
        const analysis = aiAnalysisByCaseId[item.id];
        if (!analysis) return item;
        return {
          ...item,
          priority: mapSuggestedPriorityToCasePriority(
            analysis.suggestedPriority,
            analysis.distressScore
          ),
        };
      })
    );
  };

  const handleMarkNotificationRead = (id: number | string) => {
    setNotifications((prev) =>
      prev.map((n) => (n.id === id ? { ...n, isRead: true } : n))
    );
    if (isAuthenticated && typeof id === 'number') {
      void (async () => {
        const token = await getFreshToken();
        if (token) {
          await markNotificationReadOnServer(token, activeRole, id).catch(
            () => undefined
          );
        }
      })();
    }
  };

  const handleMarkAllNotificationsRead = () => {
    setNotifications((prev) => prev.map((n) => ({ ...n, isRead: true })));
    if (isAuthenticated) {
      void (async () => {
        const token = await getFreshToken();
        if (token) {
          await markAllNotificationsReadOnServer(token, activeRole).catch(
            () => undefined
          );
        }
      })();
    }
  };

  const handleExploreDashboard = () => {
    setSurfaceMode('dashboard');
    setActiveSection('overview');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleOpenReportPage = () => {
    setSurfaceMode('dashboard');
    setActiveSection('report');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleLaunchDemo = () => {
    setSurfaceMode('dashboard');
    setActiveSection('demo');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleGoHome = () => {
    setSurfaceMode('landing');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  return (
    <>
      {surfaceMode === 'landing' ? (
        <LandingPage
          onReportIssue={handleOpenReportPage}
          onExploreDashboard={handleExploreDashboard}
          onLaunchDemo={handleLaunchDemo}
          onDispatchSampleCase={handleAddReport}
          totalCasesCount={cases.length}
        />
      ) : (
        <AppShell
          activeSection={activeSection}
          onSelectSection={handleSelectSection}
          onGoHome={handleGoHome}
          globalSearch={globalSearch}
          onGlobalSearchChange={setGlobalSearch}
          onOpenNewIntake={handleOpenReportPage}
          openIntakeCount={openIntakeCount}
          isDark={isDark}
          onToggleTheme={() => setIsDark((prev) => !prev)}
          activeRole={activeRole}
          onChangeRole={handleChangeRole}
          notifications={notifications}
          onMarkNotificationRead={handleMarkNotificationRead}
          onMarkAllNotificationsRead={handleMarkAllNotificationsRead}
          onOpenIssueDetail={handleOpenIssueDetail}
        >
          {(!isAuthenticated || activeSection === 'demo') && (
            <DemoModeBanner
              activeRole={activeRole}
              onChangeRole={handleChangeRole}
              activeSection={activeSection}
              onOpenDemoWalkthrough={() => handleSelectSection('demo')}
              onResetDemoData={handleResetDemoStorage}
              isAuthenticated={isAuthenticated}
              isAdmin={isAdmin}
            />
          )}

          {(authError || syncError) && (
            <div className="mb-5 flex items-center justify-between gap-3 rounded-lg border border-amber-500/35 bg-amber-500/10 px-4 py-2.5 text-xs text-amber-800 dark:text-amber-200">
              <span>{authError || syncError}</span>
              <button
                type="button"
                onClick={() => setSyncError(null)}
                className="font-medium text-amber-700 hover:underline dark:text-amber-300"
              >
                Dismiss
              </button>
            </div>
          )}

          {activeSection === 'overview' && (
            <OverviewView
              cases={cases}
              searchQuery={globalSearch}
              onSearchChange={setGlobalSearch}
              onSelectCase={(item) => handleOpenIssueDetail(item.id)}
              onUpdateStatus={(caseId, nextStatus) =>
                void handleTransitionStatus(caseId, nextStatus)
              }
              onNavigate={handleSelectSection}
              onOpenNewIntake={handleOpenReportPage}
            />
          )}

          {activeSection === 'issues' && (
            <IssueManagementView
              cases={cases}
              activeRole={activeRole}
              onChangeRole={handleChangeRole}
              searchQuery={globalSearch}
              onSearchChange={setGlobalSearch}
              onOpenIssueDetail={handleOpenIssueDetail}
              onOpenReportPage={handleOpenReportPage}
              onVerifyIssue={(caseId) => void handleVerifyIssue(caseId)}
              onAssignStaff={(caseId, staffName) =>
                void handleAssignStaff(caseId, staffName)
              }
              onTransitionStatus={(caseId, nextStatus, note) =>
                void handleTransitionStatus(caseId, nextStatus, note)
              }
            />
          )}

          {activeSection === 'issue-detail' && detailIssue && (
            <IssueDetailView
              issue={detailIssue}
              allCases={cases}
              activeRole={activeRole}
              onChangeRole={handleChangeRole}
              onBack={() =>
                setActiveSection(
                  returnSection === 'issue-detail' ? 'issues' : returnSection
                )
              }
              onVerifyIssue={handleVerifyIssue}
              onAssignStaff={handleAssignStaff}
              onTransitionStatus={handleTransitionStatus}
              onAddProgressNote={handleAddProgressNote}
              onAddResolutionPhoto={handleAddResolutionPhoto}
              onApplyAdminOverride={handleApplyAdminOverride}
              onClearAdminOverride={handleClearAdminOverride}
            />
          )}

          {activeSection === 'report' && (
            <ReportIssueView
              cases={cases}
              isAuthenticated={isAuthenticated}
              onSubmitReport={handleAddReport}
              onAttachEvidence={handleAttachEvidence}
              onResetDemoStorage={handleResetDemoStorage}
              onViewDashboard={() => handleSelectSection('issues')}
            />
          )}

          {activeSection === 'triage' && (
            <TriageQueueView
              cases={cases}
              searchQuery={globalSearch}
              onSearchChange={setGlobalSearch}
              onSelectCase={(item) => handleOpenIssueDetail(item.id)}
              onOpenNewIntake={handleOpenReportPage}
              aiAnalysisByCaseId={aiAnalysisByCaseId}
              onAnalyzeCases={handleAnalyzeCases}
              onUpdatePriority={handleUpdatePriority}
              onApplyAllSuggestions={handleApplyAllSuggestions}
              isScoringBatch={isScoringBatch}
              scoringCaseIds={scoringCaseIds}
              aiError={aiError}
              onClearAiError={() => setAiError(null)}
            />
          )}

          {activeSection === 'hubs' && (
            <CampusHubsView onOpenNewIntake={handleOpenReportPage} />
          )}

          {activeSection === 'analytics' && (
            <AnalyticsView
              cases={cases}
              onOpenIssueDetail={handleOpenIssueDetail}
              onCreatePreventiveWorkOrder={handleAddReport}
            />
          )}

          {activeSection === 'demo' && (
            <HackathonDemoView
              cases={cases}
              notifications={notifications}
              activeRole={activeRole}
              onChangeRole={handleChangeRole}
              onSubmitDemoReport={handleAddReport}
              onAttachEvidence={handleAttachEvidence}
              onVerifyIssue={handleVerifyIssue}
              onAssignStaff={handleAssignStaff}
              onTransitionStatus={handleTransitionStatus}
              onAddResolutionPhoto={handleAddResolutionPhoto}
              onOpenIssueDetail={handleOpenIssueDetail}
              onNavigate={handleSelectSection}
              onResetDemo={handleResetDemoStorage}
            />
          )}

          {activeSection === 'design-system' && <DesignSystemView />}
        </AppShell>
      )}
    </>
  );
}
