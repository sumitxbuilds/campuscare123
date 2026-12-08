import { relations } from 'drizzle-orm';
import {
  boolean,
  index,
  integer,
  jsonb,
  pgTable,
  serial,
  text,
  timestamp,
} from 'drizzle-orm/pg-core';
import type {
  IssueTimestamps,
  PriorityOverride,
  SupportingEvidence,
} from '../types/campuscare.ts';

export const profiles = pgTable(
  'profiles',
  {
    id: serial('id').primaryKey(),
    uid: text('uid').notNull().unique(),
    email: text('email').notNull(),
    fullName: text('full_name').notNull(),
    role: text('role').notNull().default('Student'),
    department: text('department'),
    avatarInitials: text('avatar_initials'),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (table) => [
    index('idx_profiles_uid').on(table.uid),
    index('idx_profiles_role').on(table.role),
    index('idx_profiles_email').on(table.email),
  ]
);

export const buildings = pgTable(
  'buildings',
  {
    id: serial('id').primaryKey(),
    code: text('code').notNull().unique(),
    name: text('name').notNull().unique(),
    zone: text('zone').notNull(),
    leadCoordinator: text('lead_coordinator').notNull(),
    hours: text('hours').notNull(),
    operationalState: text('operational_state').notNull().default('open'),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [
    index('idx_buildings_name').on(table.name),
    index('idx_buildings_zone').on(table.zone),
  ]
);

export const issues = pgTable(
  'issues',
  {
    id: serial('id').primaryKey(),
    issueCode: text('issue_code').notNull().unique(),
    buildingId: integer('building_id').references(() => buildings.id, {
      onDelete: 'set null',
    }),
    reporterProfileId: integer('reporter_profile_id').references(
      () => profiles.id,
      { onDelete: 'set null' }
    ),
    reporterUid: text('reporter_uid').notNull(),
    reporterName: text('reporter_name').notNull(),
    title: text('title').notNull(),
    description: text('description').notNull(),
    category: text('category').notNull(),
    campusZone: text('campus_zone').notNull(),
    locationDetail: text('location_detail'),
    priority: text('priority').notNull().default('standard'),
    priorityScore: integer('priority_score').notNull().default(50),
    status: text('status').notNull().default('reported'),
    assignedStaffName: text('assigned_staff_name')
      .notNull()
      .default('Unassigned'),
    submittedLabel: text('submitted_label').notNull(),
    dayOfWeek: text('day_of_week').notNull().default('Sun'),
    ageHours: integer('age_hours').notNull().default(0),
    responseMinutes: integer('response_minutes').notNull().default(20),
    resolutionMinutes: integer('resolution_minutes'),
    analysisSource: text('analysis_source').default('manual'),
    supportingEvidenceJson: jsonb('supporting_evidence_json')
      .$type<SupportingEvidence[]>()
      .default([]),
    priorityOverrideJson: jsonb('priority_override_json')
      .$type<PriorityOverride | null>()
      .default(null),
    timestampsJson: jsonb('timestamps_json')
      .$type<IssueTimestamps | null>()
      .default(null),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (table) => [
    index('idx_issues_code').on(table.issueCode),
    index('idx_issues_building_id').on(table.buildingId),
    index('idx_issues_reporter_uid').on(table.reporterUid),
    index('idx_issues_status').on(table.status),
    index('idx_issues_category').on(table.category),
    index('idx_issues_created_at').on(table.createdAt),
  ]
);

export const images = pgTable(
  'images',
  {
    id: serial('id').primaryKey(),
    issueId: integer('issue_id')
      .references(() => issues.id, { onDelete: 'cascade' })
      .notNull(),
    uploadedByProfileId: integer('uploaded_by_profile_id').references(
      () => profiles.id,
      { onDelete: 'set null' }
    ),
    imageKind: text('image_kind').notNull().default('issue'),
    storageKey: text('storage_key').notNull(),
    mimeType: text('mime_type').notNull().default('image/jpeg'),
    sizeBytes: integer('size_bytes').notNull().default(0),
    caption: text('caption').notNull(),
    uploadedByName: text('uploaded_by_name').notNull(),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [
    index('idx_images_issue_id').on(table.issueId),
    index('idx_images_kind').on(table.imageKind),
  ]
);

export const updates = pgTable(
  'updates',
  {
    id: serial('id').primaryKey(),
    issueId: integer('issue_id')
      .references(() => issues.id, { onDelete: 'cascade' })
      .notNull(),
    authorProfileId: integer('author_profile_id').references(
      () => profiles.id,
      { onDelete: 'set null' }
    ),
    updateType: text('update_type').notNull().default('progress_note'),
    statusAtTime: text('status_at_time').notNull(),
    statusLabel: text('status_label'),
    authorName: text('author_name').notNull(),
    authorRole: text('author_role').notNull(),
    note: text('note').notNull(),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [
    index('idx_updates_issue_id').on(table.issueId),
    index('idx_updates_created_at').on(table.createdAt),
  ]
);

export const assignments = pgTable(
  'assignments',
  {
    id: serial('id').primaryKey(),
    issueId: integer('issue_id')
      .references(() => issues.id, { onDelete: 'cascade' })
      .notNull(),
    assigneeProfileId: integer('assignee_profile_id').references(
      () => profiles.id,
      { onDelete: 'set null' }
    ),
    assignedByProfileId: integer('assigned_by_profile_id').references(
      () => profiles.id,
      { onDelete: 'set null' }
    ),
    assigneeName: text('assignee_name').notNull(),
    roleTitle: text('role_title').notNull().default('Maintenance Staff'),
    notes: text('notes'),
    isActive: boolean('is_active').notNull().default(true),
    assignedAt: timestamp('assigned_at').defaultNow().notNull(),
    completedAt: timestamp('completed_at'),
  },
  (table) => [
    index('idx_assignments_issue_id').on(table.issueId),
    index('idx_assignments_assignee_id').on(table.assigneeProfileId),
    index('idx_assignments_active').on(table.isActive),
  ]
);

export const notifications = pgTable(
  'notifications',
  {
    id: serial('id').primaryKey(),
    recipientProfileId: integer('recipient_profile_id').references(
      () => profiles.id,
      { onDelete: 'cascade' }
    ),
    recipientUid: text('recipient_uid'),
    recipientRole: text('recipient_role').notNull().default('All'),
    issueId: integer('issue_id').references(() => issues.id, {
      onDelete: 'cascade',
    }),
    issueCode: text('issue_code'),
    eventType: text('event_type').notNull(),
    title: text('title').notNull(),
    message: text('message').notNull(),
    actorName: text('actor_name').notNull(),
    isRead: boolean('is_read').notNull().default(false),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [
    index('idx_notifications_recipient_uid').on(table.recipientUid),
    index('idx_notifications_recipient_role').on(table.recipientRole),
    index('idx_notifications_issue_id').on(table.issueId),
    index('idx_notifications_is_read').on(table.isRead),
    index('idx_notifications_created_at').on(table.createdAt),
  ]
);

export const profilesRelations = relations(profiles, ({ many }) => ({
  reportedIssues: many(issues),
  uploadedImages: many(images),
  updates: many(updates),
  notifications: many(notifications),
}));

export const buildingsRelations = relations(buildings, ({ many }) => ({
  issues: many(issues),
}));

export const issuesRelations = relations(issues, ({ one, many }) => ({
  building: one(buildings, {
    fields: [issues.buildingId],
    references: [buildings.id],
  }),
  reporter: one(profiles, {
    fields: [issues.reporterProfileId],
    references: [profiles.id],
  }),
  images: many(images),
  updates: many(updates),
  assignments: many(assignments),
  notifications: many(notifications),
}));

export const imagesRelations = relations(images, ({ one }) => ({
  issue: one(issues, {
    fields: [images.issueId],
    references: [issues.id],
  }),
  uploader: one(profiles, {
    fields: [images.uploadedByProfileId],
    references: [profiles.id],
  }),
}));

export const updatesRelations = relations(updates, ({ one }) => ({
  issue: one(issues, {
    fields: [updates.issueId],
    references: [issues.id],
  }),
  author: one(profiles, {
    fields: [updates.authorProfileId],
    references: [profiles.id],
  }),
}));

export const assignmentsRelations = relations(assignments, ({ one }) => ({
  issue: one(issues, {
    fields: [assignments.issueId],
    references: [issues.id],
  }),
  assignee: one(profiles, {
    fields: [assignments.assigneeProfileId],
    references: [profiles.id],
  }),
  assignedBy: one(profiles, {
    fields: [assignments.assignedByProfileId],
    references: [profiles.id],
  }),
}));

export const notificationsRelations = relations(notifications, ({ one }) => ({
  recipient: one(profiles, {
    fields: [notifications.recipientProfileId],
    references: [profiles.id],
  }),
  issue: one(issues, {
    fields: [notifications.issueId],
    references: [issues.id],
  }),
}));
