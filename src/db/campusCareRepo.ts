import { and, desc, eq, inArray, or, sql } from 'drizzle-orm';
import {
  CAMPUS_HUBS,
  INITIAL_CARE_CASES,
  STAFF_ROSTER,
} from '../data/campusCareData.ts';
import {
  createSignedImageUrl,
  saveBase64Image,
} from '../lib/imageStorage.ts';
import {
  calculatePriorityScore,
  findDuplicateCandidates,
} from '../lib/priorityEngine.ts';
import type {
  CareCase,
  CasePriority,
  CaseStatus,
  IssueImage,
  PriorityOverride,
  ProgressNote,
  StatusTimelineEntry,
  SupportingEvidence,
  SupportCategory,
  WorkspaceRole,
} from '../types/campuscare.ts';
import { db, type DbRole } from './index.ts';
import {
  assignments,
  buildings,
  images,
  issues,
  notifications,
  profiles,
  updates,
} from './schema.ts';
import type { ProfileRecord } from './users.ts';

export type NotificationEventType =
  | 'report_submitted'
  | 'assigned'
  | 'status_changed'
  | 'duplicate_detected'
  | 'resolved';

export interface NotificationDTO {
  id: number;
  recipientRole: string;
  recipientUid: string | null;
  issueCode: string | null;
  eventType: NotificationEventType;
  title: string;
  message: string;
  actorName: string;
  isRead: boolean;
  createdAt: string;
}

export interface BuildingDTO {
  id: number;
  code: string;
  name: string;
  zone: string;
  leadCoordinator: string;
  hours: string;
  operationalState: string;
}

const STATUS_LABELS: Record<CaseStatus, string> = {
  reported: 'Reported',
  verified: 'Verified',
  assigned: 'Assigned',
  'in-progress': 'In Progress',
  resolved: 'Resolved',
};

function mapDbRoleToWorkspaceRole(role: string): WorkspaceRole {
  if (role === 'Administrator') return 'Administrator';
  if (role === 'Maintenance Staff' || role === 'Maintenance Worker') {
    return 'Maintenance Worker';
  }
  return 'Student';
}

function formatNowLabel(): string {
  const formattedTime = new Date().toLocaleTimeString([], {
    hour: 'numeric',
    minute: '2-digit',
  });
  return `Today · ${formattedTime}`;
}

function resolveBuildingName(campusZone: string): string {
  return campusZone.split('·')[0].trim() || 'Turing Hall';
}

function makeBuildingCode(name: string): string {
  return name
    .toUpperCase()
    .replace(/[^A-Z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 12);
}

let seedPromise: Promise<void> | null = null;

async function ensureDatabaseSeeded(): Promise<void> {
  if (seedPromise) return seedPromise;

  seedPromise = (async () => {
    try {
      const [{ count }] = await db
        .select({ count: sql<number>`count(*)::int` })
        .from(buildings);

      if ((count ?? 0) > 0) {
        return;
      }

      const buildingSeeds = [
        {
          code: 'TURING-HALL',
          name: 'Turing Hall',
          zone: 'Engineering & Labs Quad',
          leadCoordinator: 'Marcus Vance · Lead Facilities Tech',
          hours: '7:00 AM – 10:00 PM',
          operationalState: 'open',
        },
        {
          code: 'MEMORIAL-UNI',
          name: 'Memorial Union',
          zone: 'Central Campus Core',
          leadCoordinator: 'Dr. Maya Lin · Campus Wellness',
          hours: '24/7 Campus Dispatch',
          operationalState: 'open',
        },
        {
          code: 'NORTH-QUAD',
          name: 'North Quad Residence',
          zone: 'North Campus Housing',
          leadCoordinator: 'Priya Nair · Electrical & Lighting',
          hours: '24/7 Residential Support',
          operationalState: 'high-demand',
        },
        {
          code: 'ENG-LIBRARY',
          name: 'Engineering Library',
          zone: 'Academic Commons',
          leadCoordinator: 'Elena Rostova, LPC',
          hours: '7:30 AM – 11:30 PM',
          operationalState: 'open',
        },
        {
          code: 'WEST-HALL',
          name: 'West Hall Commons',
          zone: 'West Campus Housing',
          leadCoordinator: 'Jordan Alvarez, MSW',
          hours: '8:00 AM – 11:00 PM',
          operationalState: 'open',
        },
        {
          code: 'SOUTH-PAV',
          name: 'South Pavilion',
          zone: 'Athletic & Student Services',
          leadCoordinator: 'Devon Brooks · Access Technicians',
          hours: '6:30 AM – 9:30 PM',
          operationalState: 'after-hours',
        },
      ];

      for (const hub of CAMPUS_HUBS) {
        if (!buildingSeeds.some((b) => b.name === hub.building)) {
          buildingSeeds.push({
            code: makeBuildingCode(hub.building),
            name: hub.building,
            zone: hub.zone,
            leadCoordinator: hub.leadCoordinator,
            hours: hub.hours,
            operationalState: hub.operationalState,
          });
        }
      }

      await db
        .insert(buildings)
        .values(buildingSeeds)
        .onConflictDoNothing({ target: buildings.name });

      for (const staff of STAFF_ROSTER) {
        await db
          .insert(profiles)
          .values({
            uid: `seed-${staff.id}`,
            email: `${staff.id}@campuscare.edu`,
            fullName: staff.name,
            role: staff.id === 'staff-lin' ? 'Administrator' : 'Maintenance Staff',
            department: staff.zone,
            avatarInitials: staff.name
              .split(' ')
              .slice(0, 2)
              .map((p) => p[0])
              .join('')
              .toUpperCase(),
          })
          .onConflictDoNothing({ target: profiles.uid });
      }

      const buildingRows = await db.select().from(buildings);
      const buildingByName = new Map(buildingRows.map((b) => [b.name, b.id]));
      const profileRows = await db.select().from(profiles);
      const profileByName = new Map(profileRows.map((p) => [p.fullName, p.id]));

      for (const seed of INITIAL_CARE_CASES) {
        const existingIssue = await db
          .select({ id: issues.id })
          .from(issues)
          .where(eq(issues.issueCode, seed.id))
          .limit(1);

        if (existingIssue[0]) continue;

        const bName = resolveBuildingName(seed.campusZone);
        const breakdown = calculatePriorityScore(seed, INITIAL_CARE_CASES);

        const [insertedIssue] = await db
          .insert(issues)
          .values({
            issueCode: seed.id,
            buildingId: buildingByName.get(bName) ?? null,
            reporterProfileId: null,
            reporterUid: 'seed-student-4912',
            reporterName: seed.reporter,
            title: seed.title,
            description: seed.description,
            category: seed.category,
            campusZone: seed.campusZone,
            locationDetail: seed.locationDetail ?? null,
            priority: seed.priority,
            priorityScore: breakdown.totalScore,
            status: seed.status,
            assignedStaffName: seed.assignedStaff,
            submittedLabel: seed.submittedAt,
            dayOfWeek: seed.dayOfWeek ?? 'Sun',
            ageHours: seed.ageHours ?? 0,
            responseMinutes: seed.responseMinutes,
            resolutionMinutes: seed.resolutionMinutes ?? null,
            analysisSource: seed.analysisSource ?? 'manual',
            supportingEvidenceJson: seed.supportingEvidence ?? [],
            priorityOverrideJson: seed.priorityOverride ?? null,
            timestampsJson: seed.timestamps ?? {
              reportedAt: seed.submittedAt,
              updatedAt: seed.submittedAt,
            },
          })
          .returning();

        for (const img of seed.images ?? []) {
          await db.insert(images).values({
            issueId: insertedIssue.id,
            imageKind: 'issue',
            storageKey: img.url,
            mimeType: 'image/jpeg',
            sizeBytes: 0,
            caption: img.caption,
            uploadedByName: img.uploadedBy,
          });
        }

        for (const resImg of seed.resolutionImages ?? []) {
          await db.insert(images).values({
            issueId: insertedIssue.id,
            imageKind: 'resolution',
            storageKey: resImg.url,
            mimeType: 'image/jpeg',
            sizeBytes: 0,
            caption: resImg.caption,
            uploadedByName: resImg.uploadedBy,
          });
        }

        for (const tl of seed.statusTimeline ?? []) {
          await db.insert(updates).values({
            issueId: insertedIssue.id,
            updateType: 'status_change',
            statusAtTime: tl.status,
            statusLabel: tl.label,
            authorName: tl.actor,
            authorRole: tl.actorRole,
            note: tl.note || `Status transitioned to ${tl.label}.`,
          });
        }

        for (const pn of seed.progressNotes ?? []) {
          await db.insert(updates).values({
            issueId: insertedIssue.id,
            updateType: 'progress_note',
            statusAtTime: pn.statusAtTime,
            statusLabel: STATUS_LABELS[pn.statusAtTime] ?? pn.statusAtTime,
            authorName: pn.author,
            authorRole: pn.authorRole,
            note: pn.note,
          });
        }

        if (seed.assignedStaff && seed.assignedStaff !== 'Unassigned') {
          await db.insert(assignments).values({
            issueId: insertedIssue.id,
            assigneeProfileId: profileByName.get(seed.assignedStaff) ?? null,
            assigneeName: seed.assignedStaff,
            roleTitle: 'Maintenance Staff',
            notes: 'Initial dispatch assignment.',
            isActive: seed.status !== 'resolved',
            completedAt: seed.status === 'resolved' ? new Date() : null,
          });
        }
      }

      const [{ notifCount }] = await db
        .select({ notifCount: sql<number>`count(*)::int` })
        .from(notifications);

      if ((notifCount ?? 0) === 0) {
        await db.insert(notifications).values([
          {
            recipientRole: 'Administrator',
            issueCode: 'CC-2846',
            eventType: 'report_submitted',
            title: 'Urgent Airflow Report Logged (CC-2846)',
            message:
              'Fume Hood Exhaust Airflow Alarm in Lab 302 was verified and awaits HVAC crew assignment.',
            actorName: 'Dr. Maya Lin · Campus Administrator',
            isRead: false,
          },
          {
            recipientRole: 'Maintenance Staff',
            issueCode: 'CC-2844',
            eventType: 'assigned',
            title: 'Active Lighting Dispatch (CC-2844)',
            message:
              'Priya Nair · Electrical & Lighting is assigned to North Quad West Accessible Ramp bollards.',
            actorName: 'Dr. Maya Lin · Campus Administrator',
            isRead: false,
          },
          {
            recipientRole: 'Student',
            issueCode: 'CC-2841',
            eventType: 'resolved',
            title: 'Issue Resolved (CC-2841)',
            message:
              'Reading room thermostat replacement in Engineering Library Floor 4 has been verified and closed.',
            actorName: 'Marcus Vance · Lead Facilities Tech',
            isRead: true,
          },
        ]);
      }
    } catch (error) {
      seedPromise = null;
      console.error('Failed to seed initial CampusCare PostgreSQL state:', error);
      throw new Error('Failed to initialize campus database records.', {
        cause: error,
      });
    }
  })();

  return seedPromise;
}

function hydrateCaseRow(
  row: typeof issues.$inferSelect,
  rowImages: Array<typeof images.$inferSelect>,
  rowUpdates: Array<typeof updates.$inferSelect>,
  viewerRole: DbRole,
  viewerUid: string
): CareCase {
  const isSensitiveCategory =
    row.category === 'Mental Health' || row.category === 'Medical Triage';
  const isOwner = row.reporterUid === viewerUid;
  const maskReporter =
    viewerRole === 'Student' && isSensitiveCategory && !isOwner;

  const issueImages: IssueImage[] = [];
  const resolutionImages: IssueImage[] = [];

  for (const img of rowImages) {
    const mapped: IssueImage = {
      id: `IMG-${img.id}`,
      url: createSignedImageUrl(img.storageKey),
      caption: img.caption,
      uploadedBy: maskReporter ? 'Confidential Campus Reporter' : img.uploadedByName,
      uploadedAt: img.createdAt.toLocaleTimeString([], {
        hour: 'numeric',
        minute: '2-digit',
      }),
    };
    if (img.imageKind === 'resolution') {
      resolutionImages.push(mapped);
    } else if (img.imageKind === 'issue') {
      issueImages.push(mapped);
    }
  }

  const statusTimeline: StatusTimelineEntry[] = [];
  const progressNotes: ProgressNote[] = [];

  for (const upd of rowUpdates) {
    const ts = upd.createdAt.toLocaleTimeString([], {
      hour: 'numeric',
      minute: '2-digit',
    });
    const safeActor = maskReporter
      ? 'Protected Campus Reporter'
      : upd.authorName;

    if (upd.updateType === 'status_change') {
      const status = (upd.statusAtTime as CaseStatus) || 'reported';
      statusTimeline.push({
        status,
        label: upd.statusLabel || STATUS_LABELS[status] || status,
        timestamp: ts,
        actor: safeActor,
        actorRole:
          upd.authorRole === 'System'
            ? 'System'
            : mapDbRoleToWorkspaceRole(upd.authorRole),
        note: upd.note,
      });
    } else {
      progressNotes.push({
        id: `PN-${upd.id}`,
        author: safeActor,
        authorRole: mapDbRoleToWorkspaceRole(upd.authorRole),
        note: upd.note,
        timestamp: ts,
        statusAtTime: (upd.statusAtTime as CaseStatus) || 'reported',
      });
    }
  }

  const normalizedStatus = (row.status as CaseStatus) || 'reported';

  return {
    id: row.issueCode,
    title: row.title,
    description: row.description,
    studentAlias: row.title,
    studentYear: row.locationDetail || row.campusZone,
    reporter: maskReporter ? 'Protected Campus Reporter' : row.reporterName,
    campusZone: row.campusZone,
    locationDetail: row.locationDetail ?? undefined,
    category: row.category as SupportCategory,
    priority: row.priority as CasePriority,
    status: normalizedStatus,
    assignedStaff: row.assignedStaffName,
    assignedSpecialist: row.assignedStaffName,
    summary: row.description,
    submittedAt: row.submittedLabel,
    dayOfWeek: (row.dayOfWeek as CareCase['dayOfWeek']) ?? 'Sun',
    ageHours: row.ageHours,
    responseMinutes: row.responseMinutes,
    resolutionMinutes: row.resolutionMinutes ?? undefined,
    analysisSource:
      (row.analysisSource as CareCase['analysisSource']) ?? 'manual',
    supportingEvidence: row.supportingEvidenceJson ?? [],
    priorityOverride: row.priorityOverrideJson ?? undefined,
    images: issueImages,
    resolutionImages,
    progressNotes,
    statusTimeline:
      statusTimeline.length > 0
        ? statusTimeline
        : [
            {
              status: normalizedStatus,
              label: STATUS_LABELS[normalizedStatus] ?? 'Reported',
              timestamp: row.submittedLabel,
              actor: maskReporter
                ? 'Protected Campus Reporter'
                : row.reporterName,
              actorRole: 'Student',
            },
          ],
    timestamps: row.timestampsJson ?? {
      reportedAt: row.submittedLabel,
      updatedAt: row.submittedLabel,
    },
  };
}

export async function listBuildings(): Promise<BuildingDTO[]> {
  try {
    await ensureDatabaseSeeded();
    const rows = await db.select().from(buildings).orderBy(buildings.name);
    return rows.map((b) => ({
      id: b.id,
      code: b.code,
      name: b.name,
      zone: b.zone,
      leadCoordinator: b.leadCoordinator,
      hours: b.hours,
      operationalState: b.operationalState,
    }));
  } catch (error) {
    console.error('Failed to list buildings:', error);
    throw new Error('Unable to load campus buildings.', { cause: error });
  }
}

export async function listIssuesForUser(
  profile: ProfileRecord,
  effectiveRole: DbRole
): Promise<CareCase[]> {
  try {
    await ensureDatabaseSeeded();

    const issueRows = await db
      .select()
      .from(issues)
      .orderBy(desc(issues.createdAt), desc(issues.id));

    if (issueRows.length === 0) return [];

    const issueIds = issueRows.map((r) => r.id);
    const [imageRows, updateRows] = await Promise.all([
      db
        .select()
        .from(images)
        .where(inArray(images.issueId, issueIds))
        .orderBy(images.createdAt),
      db
        .select()
        .from(updates)
        .where(inArray(updates.issueId, issueIds))
        .orderBy(updates.createdAt),
    ]);

    const imagesByIssue = new Map<number, Array<typeof images.$inferSelect>>();
    for (const img of imageRows) {
      const list = imagesByIssue.get(img.issueId) ?? [];
      list.push(img);
      imagesByIssue.set(img.issueId, list);
    }

    const updatesByIssue = new Map<
      number,
      Array<typeof updates.$inferSelect>
    >();
    for (const upd of updateRows) {
      const list = updatesByIssue.get(upd.issueId) ?? [];
      list.push(upd);
      updatesByIssue.set(upd.issueId, list);
    }

    return issueRows.map((row) =>
      hydrateCaseRow(
        row,
        imagesByIssue.get(row.id) ?? [],
        updatesByIssue.get(row.id) ?? [],
        effectiveRole,
        profile.uid
      )
    );
  } catch (error) {
    console.error('Failed to query campus issues:', error);
    throw new Error('Unable to load campus issues.', { cause: error });
  }
}

export async function createIssueReport(input: {
  profile: ProfileRecord;
  effectiveRole: DbRole;
  title: string;
  description: string;
  category: SupportCategory;
  building: string;
  locationDetail?: string;
  priority: CasePriority;
  analysisSource?: 'ai' | 'fallback' | 'manual';
  imageBase64?: string;
  imageMimeType?: string;
  imageCaption?: string;
}): Promise<{ createdCase: CareCase; duplicatesDetected: number }> {
  try {
    await ensureDatabaseSeeded();

    const existingCases = await listIssuesForUser(
      input.profile,
      input.effectiveRole
    );

    const now = new Date();
    const days: CareCase['dayOfWeek'][] = [
      'Sun',
      'Mon',
      'Tue',
      'Wed',
      'Thu',
      'Fri',
      'Sat',
    ];
    const nowLabel = formatNowLabel();
    const submittedLabel = now.toLocaleTimeString([], {
      hour: 'numeric',
      minute: '2-digit',
    });
    const issueCode = `CC-${String(Date.now()).slice(-3)}${Math.floor(100 + Math.random() * 899)}`;
    const bName = resolveBuildingName(input.building);

    const [buildingRow] = await db
      .select()
      .from(buildings)
      .where(eq(buildings.name, bName))
      .limit(1);

    let savedUpload: {
      storageKey: string;
      mimeType: string;
      sizeBytes: number;
    } | null = null;
    if (input.imageBase64 && input.imageMimeType) {
      savedUpload = saveBase64Image({
        base64Data: input.imageBase64,
        mimeType: input.imageMimeType,
      });
    }

    const draftForScoring: CareCase = {
      id: issueCode,
      title: input.title.trim(),
      description: input.description.trim(),
      studentAlias: input.title.trim(),
      studentYear: input.locationDetail?.trim() || bName,
      reporter: input.profile.fullName,
      campusZone: bName,
      locationDetail: input.locationDetail?.trim(),
      category: input.category,
      priority: input.priority,
      status: 'reported',
      assignedStaff: 'Unassigned',
      assignedSpecialist: 'Unassigned',
      summary: input.description.trim(),
      submittedAt: submittedLabel,
      dayOfWeek: days[now.getDay()] ?? 'Sun',
      ageHours: 0,
      responseMinutes: 15,
      analysisSource: input.analysisSource ?? 'manual',
    };

    const scoreBreakdown = calculatePriorityScore(
      draftForScoring,
      existingCases
    );
    const duplicates = findDuplicateCandidates(
      {
        building: bName,
        locationDetail: input.locationDetail ?? '',
        category: input.category,
        description: input.description,
      },
      existingCases
    );

    const createdIssueRow = await db.transaction(async (tx) => {
      const [inserted] = await tx
        .insert(issues)
        .values({
          issueCode,
          buildingId: buildingRow?.id ?? null,
          reporterProfileId: input.profile.id,
          reporterUid: input.profile.uid,
          reporterName: input.profile.fullName,
          title: input.title.trim(),
          description: input.description.trim(),
          category: input.category,
          campusZone: bName,
          locationDetail: input.locationDetail?.trim() || null,
          priority: input.priority,
          priorityScore: scoreBreakdown.totalScore,
          status: 'reported',
          assignedStaffName: 'Unassigned',
          submittedLabel,
          dayOfWeek: days[now.getDay()] ?? 'Sun',
          ageHours: 0,
          responseMinutes: 15,
          analysisSource: input.analysisSource ?? 'manual',
          supportingEvidenceJson: [],
          timestampsJson: {
            reportedAt: nowLabel,
            updatedAt: nowLabel,
          },
        })
        .returning();

      if (savedUpload) {
        await tx.insert(images).values({
          issueId: inserted.id,
          uploadedByProfileId: input.profile.id,
          imageKind: 'issue',
          storageKey: savedUpload.storageKey,
          mimeType: savedUpload.mimeType,
          sizeBytes: savedUpload.sizeBytes,
          caption: input.imageCaption?.trim() || `${input.title} — photo`,
          uploadedByName: input.profile.fullName,
        });
      }

      await tx.insert(updates).values({
        issueId: inserted.id,
        authorProfileId: input.profile.id,
        updateType: 'status_change',
        statusAtTime: 'reported',
        statusLabel: 'Reported',
        authorName: input.profile.fullName,
        authorRole: input.effectiveRole,
        note: `Submitted via ${input.analysisSource === 'ai' ? 'AI intake analysis' : 'campus report form'} (${scoreBreakdown.tier} ${scoreBreakdown.totalScore}/100).`,
      });

      await tx.insert(notifications).values([
        {
          recipientRole: 'Administrator',
          issueId: inserted.id,
          issueCode,
          eventType: 'report_submitted',
          title: `New Issue Reported (${issueCode})`,
          message: `${input.profile.fullName} submitted "${input.title.trim()}" at ${bName}${input.locationDetail ? ` · ${input.locationDetail}` : ''}.`,
          actorName: input.profile.fullName,
          isRead: false,
        },
        {
          recipientProfileId: input.profile.id,
          recipientUid: input.profile.uid,
          recipientRole: 'Student',
          issueId: inserted.id,
          issueCode,
          eventType: 'report_submitted',
          title: `Report Received (${issueCode})`,
          message: `Your report "${input.title.trim()}" is logged and queued for administrator verification.`,
          actorName: 'CampusCare Operations',
          isRead: false,
        },
      ]);

      if (duplicates.length > 0) {
        const topDup = duplicates[0];
        await tx.insert(notifications).values({
          recipientRole: 'Administrator',
          issueId: inserted.id,
          issueCode,
          eventType: 'duplicate_detected',
          title: `Possible Duplicate Match (${issueCode} ↔ ${topDup.existingCase.id})`,
          message: `Similarity ${topDup.similarityScore}% detected in ${bName}: ${topDup.reasons.join('; ')}.`,
          actorName: 'CampusCare Duplicate Guard',
          isRead: false,
        });
      }

      return inserted;
    });

    const refreshed = await listIssuesForUser(
      input.profile,
      input.effectiveRole
    );
    const createdCase =
      refreshed.find((c) => c.id === createdIssueRow.issueCode) ??
      draftForScoring;

    return {
      createdCase,
      duplicatesDetected: duplicates.length,
    };
  } catch (error) {
    console.error('Failed to create issue report:', error);
    throw new Error(
      error instanceof Error && error.message.includes('Image')
        ? error.message
        : 'Unable to submit issue report.',
      { cause: error }
    );
  }
}

export async function attachIssueEvidence(input: {
  profile: ProfileRecord;
  effectiveRole: DbRole;
  issueCode: string;
  locationNote: string;
  note: string;
  imageBase64?: string;
  imageMimeType?: string;
  photoName?: string;
}): Promise<CareCase> {
  try {
    const [target] = await db
      .select()
      .from(issues)
      .where(eq(issues.issueCode, input.issueCode))
      .limit(1);

    if (!target) {
      throw new Error('Target issue not found.');
    }

    let savedUpload: {
      storageKey: string;
      mimeType: string;
      sizeBytes: number;
    } | null = null;
    if (input.imageBase64 && input.imageMimeType) {
      savedUpload = saveBase64Image({
        base64Data: input.imageBase64,
        mimeType: input.imageMimeType,
      });
    }

    const nowLabel = formatNowLabel();
    const newEvidence: SupportingEvidence = {
      id: `EV-${Date.now()}`,
      submittedAt: nowLabel,
      locationNote: input.locationNote.trim() || target.locationDetail || target.campusZone,
      note: input.note.trim(),
      hasPhoto: Boolean(savedUpload || input.photoName),
      photoName: input.photoName,
    };

    const nextEvidenceList = [
      ...(target.supportingEvidenceJson ?? []),
      newEvidence,
    ];

    await db.transaction(async (tx) => {
      await tx
        .update(issues)
        .set({
          supportingEvidenceJson: nextEvidenceList,
          updatedAt: new Date(),
        })
        .where(eq(issues.id, target.id));

      if (savedUpload) {
        await tx.insert(images).values({
          issueId: target.id,
          uploadedByProfileId: input.profile.id,
          imageKind: 'evidence',
          storageKey: savedUpload.storageKey,
          mimeType: savedUpload.mimeType,
          sizeBytes: savedUpload.sizeBytes,
          caption: `Supporting evidence: ${input.note.trim().slice(0, 80)}`,
          uploadedByName: input.profile.fullName,
        });
      }

      await tx.insert(updates).values({
        issueId: target.id,
        authorProfileId: input.profile.id,
        updateType: 'corroboration',
        statusAtTime: target.status,
        authorName: input.profile.fullName,
        authorRole: input.effectiveRole,
        note: `Added corroborating evidence (${newEvidence.locationNote}): ${newEvidence.note}`,
      });

      await tx.insert(notifications).values([
        {
          recipientRole: 'Administrator',
          issueId: target.id,
          issueCode: target.issueCode,
          eventType: 'duplicate_detected',
          title: `Duplicate Corroboration Added (${target.issueCode})`,
          message: `${input.profile.fullName} linked supporting evidence instead of opening a duplicate ticket at ${target.campusZone}.`,
          actorName: input.profile.fullName,
          isRead: false,
        },
        {
          recipientRole: 'Maintenance Staff',
          issueId: target.id,
          issueCode: target.issueCode,
          eventType: 'duplicate_detected',
          title: `New Field Evidence on ${target.issueCode}`,
          message: `${newEvidence.locationNote}: ${newEvidence.note}`,
          actorName: input.profile.fullName,
          isRead: false,
        },
      ]);
    });

    const all = await listIssuesForUser(input.profile, input.effectiveRole);
    const updated = all.find((c) => c.id === input.issueCode);
    if (!updated) throw new Error('Issue not found after update.');
    return updated;
  } catch (error) {
    console.error('Failed to attach supporting evidence:', error);
    throw new Error('Unable to attach supporting evidence.', { cause: error });
  }
}

export async function assignIssueStaff(input: {
  profile: ProfileRecord;
  effectiveRole: DbRole;
  issueCode: string;
  staffName: string;
  note?: string;
}): Promise<CareCase> {
  if (input.effectiveRole !== 'Administrator') {
    throw new Error('Only Administrators can assign maintenance staff.');
  }

  try {
    const [target] = await db
      .select()
      .from(issues)
      .where(eq(issues.issueCode, input.issueCode))
      .limit(1);

    if (!target) throw new Error('Issue not found.');

    const nowLabel = formatNowLabel();
    const nextStatus: CaseStatus =
      target.status === 'reported' || target.status === 'verified'
        ? 'assigned'
        : (target.status as CaseStatus);
    const message =
      input.note?.trim() || `Assigned to ${input.staffName} for field response.`;

    const [assigneeProfile] = await db
      .select()
      .from(profiles)
      .where(eq(profiles.fullName, input.staffName))
      .limit(1);

    const prevTimestamps = target.timestampsJson ?? {
      reportedAt: target.submittedLabel,
      updatedAt: nowLabel,
    };

    await db.transaction(async (tx) => {
      await tx
        .update(assignments)
        .set({ isActive: false, completedAt: new Date() })
        .where(
          and(
            eq(assignments.issueId, target.id),
            eq(assignments.isActive, true)
          )
        );

      await tx.insert(assignments).values({
        issueId: target.id,
        assigneeProfileId: assigneeProfile?.id ?? null,
        assignedByProfileId: input.profile.id,
        assigneeName: input.staffName,
        roleTitle: 'Maintenance Staff',
        notes: message,
        isActive: true,
      });

      await tx
        .update(issues)
        .set({
          status: nextStatus,
          assignedStaffName: input.staffName,
          timestampsJson: {
            ...prevTimestamps,
            verifiedAt: prevTimestamps.verifiedAt ?? nowLabel,
            assignedAt: nowLabel,
            updatedAt: nowLabel,
          },
          updatedAt: new Date(),
        })
        .where(eq(issues.id, target.id));

      await tx.insert(updates).values([
        {
          issueId: target.id,
          authorProfileId: input.profile.id,
          updateType: 'status_change',
          statusAtTime: 'assigned',
          statusLabel: 'Assigned',
          authorName: input.profile.fullName,
          authorRole: input.effectiveRole,
          note: message,
        },
        {
          issueId: target.id,
          authorProfileId: input.profile.id,
          updateType: 'progress_note',
          statusAtTime: nextStatus,
          statusLabel: STATUS_LABELS[nextStatus],
          authorName: input.profile.fullName,
          authorRole: input.effectiveRole,
          note: message,
        },
      ]);

      await tx.insert(notifications).values([
        {
          recipientProfileId: assigneeProfile?.id ?? null,
          recipientUid: assigneeProfile?.uid ?? null,
          recipientRole: 'Maintenance Staff',
          issueId: target.id,
          issueCode: target.issueCode,
          eventType: 'assigned',
          title: `Work Order Assigned (${target.issueCode})`,
          message: `${input.staffName} assigned to "${target.title}" at ${target.campusZone}.`,
          actorName: input.profile.fullName,
          isRead: false,
        },
        {
          recipientProfileId: target.reporterProfileId ?? null,
          recipientUid: target.reporterUid,
          recipientRole: 'Student',
          issueId: target.id,
          issueCode: target.issueCode,
          eventType: 'assigned',
          title: `Staff Assigned to ${target.issueCode}`,
          message: `${input.staffName} has been assigned to investigate your report at ${target.campusZone}.`,
          actorName: input.profile.fullName,
          isRead: false,
        },
      ]);
    });

    const all = await listIssuesForUser(input.profile, input.effectiveRole);
    const updated = all.find((c) => c.id === input.issueCode);
    if (!updated) throw new Error('Issue not found after assignment.');
    return updated;
  } catch (error) {
    console.error('Failed to assign staff:', error);
    throw new Error('Unable to assign maintenance staff.', { cause: error });
  }
}

export async function transitionIssueStatus(input: {
  profile: ProfileRecord;
  effectiveRole: DbRole;
  issueCode: string;
  nextStatus: CaseStatus;
  note?: string;
}): Promise<CareCase> {
  if (
    !['reported', 'verified', 'assigned', 'in-progress', 'resolved'].includes(
      input.nextStatus
    )
  ) {
    throw new Error('Unsupported workflow status transition.');
  }
  if (input.effectiveRole === 'Student') {
    throw new Error('Students cannot modify operational ticket status.');
  }
  if (
    input.effectiveRole === 'Maintenance Staff' &&
    (input.nextStatus === 'verified' || input.nextStatus === 'reported')
  ) {
    throw new Error('Maintenance Staff can only update field progress and resolve tickets.');
  }

  try {
    const [target] = await db
      .select()
      .from(issues)
      .where(eq(issues.issueCode, input.issueCode))
      .limit(1);

    if (!target) throw new Error('Issue not found.');

    const nowLabel = formatNowLabel();
    const prevTimestamps = target.timestampsJson ?? {
      reportedAt: target.submittedLabel,
      updatedAt: nowLabel,
    };

    const nextTimestamps = {
      ...prevTimestamps,
      verifiedAt:
        input.nextStatus === 'verified' && !prevTimestamps.verifiedAt
          ? nowLabel
          : prevTimestamps.verifiedAt,
      assignedAt:
        input.nextStatus === 'assigned' && !prevTimestamps.assignedAt
          ? nowLabel
          : prevTimestamps.assignedAt,
      inProgressAt:
        input.nextStatus === 'in-progress' && !prevTimestamps.inProgressAt
          ? nowLabel
          : prevTimestamps.inProgressAt,
      resolvedAt:
        input.nextStatus === 'resolved' ? nowLabel : prevTimestamps.resolvedAt,
      updatedAt: nowLabel,
    };

    const noteText =
      input.note?.trim() ||
      `Ticket status updated to ${STATUS_LABELS[input.nextStatus]}.`;

    await db.transaction(async (tx) => {
      await tx
        .update(issues)
        .set({
          status: input.nextStatus,
          resolutionMinutes:
            input.nextStatus === 'resolved'
              ? (target.resolutionMinutes ?? target.responseMinutes * 4 + 28)
              : target.resolutionMinutes,
          timestampsJson: nextTimestamps,
          updatedAt: new Date(),
        })
        .where(eq(issues.id, target.id));

      if (input.nextStatus === 'resolved') {
        await tx
          .update(assignments)
          .set({ isActive: false, completedAt: new Date() })
          .where(
            and(
              eq(assignments.issueId, target.id),
              eq(assignments.isActive, true)
            )
          );
      }

      await tx.insert(updates).values({
        issueId: target.id,
        authorProfileId: input.profile.id,
        updateType: 'status_change',
        statusAtTime: input.nextStatus,
        statusLabel: STATUS_LABELS[input.nextStatus],
        authorName: input.profile.fullName,
        authorRole: input.effectiveRole,
        note: noteText,
      });

      if (input.note?.trim()) {
        await tx.insert(updates).values({
          issueId: target.id,
          authorProfileId: input.profile.id,
          updateType: 'progress_note',
          statusAtTime: input.nextStatus,
          statusLabel: STATUS_LABELS[input.nextStatus],
          authorName: input.profile.fullName,
          authorRole: input.effectiveRole,
          note: input.note.trim(),
        });
      }

      const eventType: NotificationEventType =
        input.nextStatus === 'resolved' ? 'resolved' : 'status_changed';
      const title =
        input.nextStatus === 'resolved'
          ? `Issue Resolved (${target.issueCode})`
          : `Status Updated to ${STATUS_LABELS[input.nextStatus]} (${target.issueCode})`;

      await tx.insert(notifications).values([
        {
          recipientProfileId: target.reporterProfileId ?? null,
          recipientUid: target.reporterUid,
          recipientRole: 'Student',
          issueId: target.id,
          issueCode: target.issueCode,
          eventType,
          title,
          message: `${target.title}: ${noteText}`,
          actorName: input.profile.fullName,
          isRead: false,
        },
        {
          recipientRole: 'Administrator',
          issueId: target.id,
          issueCode: target.issueCode,
          eventType,
          title,
          message: `${input.profile.fullName} moved ${target.issueCode} to ${STATUS_LABELS[input.nextStatus]}.`,
          actorName: input.profile.fullName,
          isRead: false,
        },
      ]);
    });

    const all = await listIssuesForUser(input.profile, input.effectiveRole);
    const updated = all.find((c) => c.id === input.issueCode);
    if (!updated) throw new Error('Issue not found after status update.');
    return updated;
  } catch (error) {
    console.error('Failed to transition issue status:', error);
    throw new Error('Unable to update issue status.', { cause: error });
  }
}

export async function addIssueProgressNote(input: {
  profile: ProfileRecord;
  effectiveRole: DbRole;
  issueCode: string;
  note: string;
}): Promise<CareCase> {
  try {
    const [target] = await db
      .select()
      .from(issues)
      .where(eq(issues.issueCode, input.issueCode))
      .limit(1);

    if (!target) throw new Error('Issue not found.');

    if (
      input.effectiveRole === 'Student' &&
      target.reporterUid !== input.profile.uid
    ) {
      throw new Error('Students can only add notes to their own reports.');
    }

    const nowLabel = formatNowLabel();
    const prevTimestamps = target.timestampsJson ?? {
      reportedAt: target.submittedLabel,
      updatedAt: nowLabel,
    };

    await db.transaction(async (tx) => {
      await tx.insert(updates).values({
        issueId: target.id,
        authorProfileId: input.profile.id,
        updateType: 'progress_note',
        statusAtTime: target.status,
        statusLabel: STATUS_LABELS[target.status as CaseStatus] ?? target.status,
        authorName: input.profile.fullName,
        authorRole: input.effectiveRole,
        note: input.note.trim(),
      });

      await tx
        .update(issues)
        .set({
          timestampsJson: { ...prevTimestamps, updatedAt: nowLabel },
          updatedAt: new Date(),
        })
        .where(eq(issues.id, target.id));
    });

    const all = await listIssuesForUser(input.profile, input.effectiveRole);
    const updated = all.find((c) => c.id === input.issueCode);
    if (!updated) throw new Error('Issue not found after note.');
    return updated;
  } catch (error) {
    console.error('Failed to add progress note:', error);
    throw new Error('Unable to save progress note.', { cause: error });
  }
}

export async function addIssueResolutionPhoto(input: {
  profile: ProfileRecord;
  effectiveRole: DbRole;
  issueCode: string;
  imageBase64?: string;
  imageMimeType?: string;
  assetUrl?: string;
  caption: string;
}): Promise<CareCase> {
  if (input.effectiveRole === 'Student') {
    throw new Error('Only Maintenance Staff or Administrators can upload resolution photos.');
  }

  try {
    const [target] = await db
      .select()
      .from(issues)
      .where(eq(issues.issueCode, input.issueCode))
      .limit(1);

    if (!target) throw new Error('Issue not found.');

    let storageKey = '';
    let mimeType = 'image/jpeg';
    let sizeBytes = 0;

    if (input.imageBase64 && input.imageMimeType) {
      const saved = saveBase64Image({
        base64Data: input.imageBase64,
        mimeType: input.imageMimeType,
      });
      storageKey = saved.storageKey;
      mimeType = saved.mimeType;
      sizeBytes = saved.sizeBytes;
    } else if (input.assetUrl && input.assetUrl.startsWith('/src/assets/')) {
      storageKey = input.assetUrl;
    } else {
      throw new Error('Provide a valid uploaded image file.');
    }

    const nowLabel = formatNowLabel();
    const prevTimestamps = target.timestampsJson ?? {
      reportedAt: target.submittedLabel,
      updatedAt: nowLabel,
    };

    await db.transaction(async (tx) => {
      await tx.insert(images).values({
        issueId: target.id,
        uploadedByProfileId: input.profile.id,
        imageKind: 'resolution',
        storageKey,
        mimeType,
        sizeBytes,
        caption: input.caption.trim() || 'Post-repair verification photo',
        uploadedByName: input.profile.fullName,
      });

      await tx.insert(updates).values({
        issueId: target.id,
        authorProfileId: input.profile.id,
        updateType: 'progress_note',
        statusAtTime: target.status,
        authorName: input.profile.fullName,
        authorRole: input.effectiveRole,
        note: `Uploaded resolution photo: ${input.caption.trim() || 'Post-repair verification photo'}`,
      });

      await tx
        .update(issues)
        .set({
          timestampsJson: { ...prevTimestamps, updatedAt: nowLabel },
          updatedAt: new Date(),
        })
        .where(eq(issues.id, target.id));
    });

    const all = await listIssuesForUser(input.profile, input.effectiveRole);
    const updated = all.find((c) => c.id === input.issueCode);
    if (!updated) throw new Error('Issue not found after photo upload.');
    return updated;
  } catch (error) {
    console.error('Failed to add resolution photo:', error);
    throw new Error('Unable to upload resolution photo.', { cause: error });
  }
}

export async function updateIssuePriorityOverride(input: {
  profile: ProfileRecord;
  effectiveRole: DbRole;
  issueCode: string;
  override: PriorityOverride | null;
}): Promise<CareCase> {
  if (input.effectiveRole !== 'Administrator') {
    throw new Error('Only Administrators can override computed priority scores.');
  }

  try {
    const [target] = await db
      .select()
      .from(issues)
      .where(eq(issues.issueCode, input.issueCode))
      .limit(1);

    if (!target) throw new Error('Issue not found.');

    await db
      .update(issues)
      .set({
        priorityOverrideJson: input.override,
        priority: input.override?.priority ?? target.priority,
        priorityScore: input.override?.score ?? target.priorityScore,
        updatedAt: new Date(),
      })
      .where(eq(issues.id, target.id));

    const all = await listIssuesForUser(input.profile, input.effectiveRole);
    const updated = all.find((c) => c.id === input.issueCode);
    if (!updated) throw new Error('Issue not found after override.');
    return updated;
  } catch (error) {
    console.error('Failed to update priority override:', error);
    throw new Error('Unable to update priority override.', { cause: error });
  }
}

export async function listNotificationsForUser(
  profile: ProfileRecord,
  effectiveRole: DbRole
): Promise<NotificationDTO[]> {
  try {
    await ensureDatabaseSeeded();

    const rows =
      effectiveRole === 'Administrator'
        ? await db
            .select()
            .from(notifications)
            .orderBy(desc(notifications.createdAt), desc(notifications.id))
            .limit(40)
        : await db
            .select()
            .from(notifications)
            .where(
              or(
                eq(notifications.recipientUid, profile.uid),
                eq(notifications.recipientRole, effectiveRole),
                eq(notifications.recipientRole, 'All')
              )
            )
            .orderBy(desc(notifications.createdAt), desc(notifications.id))
            .limit(40);

    return rows.map((n) => ({
      id: n.id,
      recipientRole: n.recipientRole,
      recipientUid: n.recipientUid,
      issueCode: n.issueCode,
      eventType: n.eventType as NotificationEventType,
      title: n.title,
      message: n.message,
      actorName: n.actorName,
      isRead: n.isRead,
      createdAt: n.createdAt.toISOString(),
    }));
  } catch (error) {
    console.error('Failed to query notifications:', error);
    throw new Error('Unable to load notifications.', { cause: error });
  }
}

export async function markNotificationAsRead(
  profile: ProfileRecord,
  effectiveRole: DbRole,
  notificationId: number
): Promise<void> {
  try {
    if (effectiveRole === 'Administrator') {
      await db
        .update(notifications)
        .set({ isRead: true })
        .where(eq(notifications.id, notificationId));
      return;
    }

    await db
      .update(notifications)
      .set({ isRead: true })
      .where(
        and(
          eq(notifications.id, notificationId),
          or(
            eq(notifications.recipientUid, profile.uid),
            eq(notifications.recipientRole, effectiveRole),
            eq(notifications.recipientRole, 'All')
          )
        )
      );
  } catch (error) {
    console.error('Failed to mark notification read:', error);
    throw new Error('Unable to update notification.', { cause: error });
  }
}

export async function markAllNotificationsAsRead(
  profile: ProfileRecord,
  effectiveRole: DbRole
): Promise<void> {
  try {
    if (effectiveRole === 'Administrator') {
      await db
        .update(notifications)
        .set({ isRead: true })
        .where(eq(notifications.isRead, false));
      return;
    }

    await db
      .update(notifications)
      .set({ isRead: true })
      .where(
        and(
          eq(notifications.isRead, false),
          or(
            eq(notifications.recipientUid, profile.uid),
            eq(notifications.recipientRole, effectiveRole),
            eq(notifications.recipientRole, 'All')
          )
        )
      );
  } catch (error) {
    console.error('Failed to mark all notifications read:', error);
    throw new Error('Unable to update notifications.', { cause: error });
  }
}
