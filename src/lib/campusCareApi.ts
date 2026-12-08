import type {
  CareCase,
  CasePriority,
  CaseStatus,
  PriorityOverride,
  SupportCategory,
  WorkspaceRole,
} from '@/src/types/campuscare';

export interface NotificationItem {
  id: number | string;
  recipientRole: string;
  recipientUid?: string | null;
  issueCode: string | null;
  eventType:
    | 'report_submitted'
    | 'assigned'
    | 'status_changed'
    | 'duplicate_detected'
    | 'resolved';
  title: string;
  message: string;
  actorName: string;
  isRead: boolean;
  createdAt: string;
}

function buildHeaders(
  token: string,
  activeRole: WorkspaceRole,
  hasJsonBody = false
): Record<string, string> {
  const headers: Record<string, string> = {
    Authorization: `Bearer ${token}`,
    'X-CampusCare-Role':
      activeRole === 'Maintenance Worker' ? 'Maintenance Staff' : activeRole,
  };
  if (hasJsonBody) {
    headers['Content-Type'] = 'application/json';
  }
  return headers;
}

async function parseJsonOrThrow<T>(res: Response): Promise<T> {
  const payload = (await res.json().catch(() => null)) as
    | (T & { error?: string })
    | null;
  if (!res.ok || !payload) {
    throw new Error(payload?.error || `Request failed (${res.status}).`);
  }
  return payload;
}

export function extractBase64FromDataUrl(
  url: string | undefined
): { base64?: string; mimeType?: string } {
  if (!url || !url.startsWith('data:')) return {};
  const commaIndex = url.indexOf(',');
  if (commaIndex === -1) return {};
  const header = url.slice(5, commaIndex);
  const mimeType = header.split(';')[0];
  const base64 = url.slice(commaIndex + 1);
  if (!mimeType.startsWith('image/') || !base64) return {};
  return { base64, mimeType };
}

export async function fetchIssuesFromServer(
  token: string,
  activeRole: WorkspaceRole
): Promise<CareCase[]> {
  const res = await fetch('/api/issues', {
    headers: buildHeaders(token, activeRole),
  });
  const data = await parseJsonOrThrow<{ issues: CareCase[] }>(res);
  return data.issues;
}

export async function createIssueOnServer(
  token: string,
  activeRole: WorkspaceRole,
  payload: {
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
  }
): Promise<{ createdCase: CareCase; duplicatesDetected: number }> {
  const res = await fetch('/api/issues', {
    method: 'POST',
    headers: buildHeaders(token, activeRole, true),
    body: JSON.stringify(payload),
  });
  return parseJsonOrThrow<{ createdCase: CareCase; duplicatesDetected: number }>(
    res
  );
}

export async function attachEvidenceOnServer(
  token: string,
  activeRole: WorkspaceRole,
  issueCode: string,
  payload: {
    locationNote: string;
    note: string;
    imageBase64?: string;
    imageMimeType?: string;
    photoName?: string;
  }
): Promise<CareCase> {
  const res = await fetch(
    `/api/issues/${encodeURIComponent(issueCode)}/evidence`,
    {
      method: 'POST',
      headers: buildHeaders(token, activeRole, true),
      body: JSON.stringify(payload),
    }
  );
  const data = await parseJsonOrThrow<{ issue: CareCase }>(res);
  return data.issue;
}

export async function verifyIssueOnServer(
  token: string,
  activeRole: WorkspaceRole,
  issueCode: string,
  note?: string
): Promise<CareCase> {
  const res = await fetch(
    `/api/issues/${encodeURIComponent(issueCode)}/verify`,
    {
      method: 'POST',
      headers: buildHeaders(token, activeRole, true),
      body: JSON.stringify({ note }),
    }
  );
  const data = await parseJsonOrThrow<{ issue: CareCase }>(res);
  return data.issue;
}

export async function assignStaffOnServer(
  token: string,
  activeRole: WorkspaceRole,
  issueCode: string,
  staffName: string,
  note?: string
): Promise<CareCase> {
  const res = await fetch(
    `/api/issues/${encodeURIComponent(issueCode)}/assign`,
    {
      method: 'POST',
      headers: buildHeaders(token, activeRole, true),
      body: JSON.stringify({ staffName, note }),
    }
  );
  const data = await parseJsonOrThrow<{ issue: CareCase }>(res);
  return data.issue;
}

export async function transitionStatusOnServer(
  token: string,
  activeRole: WorkspaceRole,
  issueCode: string,
  status: CaseStatus,
  note?: string
): Promise<CareCase> {
  const res = await fetch(
    `/api/issues/${encodeURIComponent(issueCode)}/status`,
    {
      method: 'PATCH',
      headers: buildHeaders(token, activeRole, true),
      body: JSON.stringify({ status, note }),
    }
  );
  const data = await parseJsonOrThrow<{ issue: CareCase }>(res);
  return data.issue;
}

export async function addProgressNoteOnServer(
  token: string,
  activeRole: WorkspaceRole,
  issueCode: string,
  note: string
): Promise<CareCase> {
  const res = await fetch(`/api/issues/${encodeURIComponent(issueCode)}/notes`, {
    method: 'POST',
    headers: buildHeaders(token, activeRole, true),
    body: JSON.stringify({ note }),
  });
  const data = await parseJsonOrThrow<{ issue: CareCase }>(res);
  return data.issue;
}

export async function addResolutionPhotoOnServer(
  token: string,
  activeRole: WorkspaceRole,
  issueCode: string,
  payload: {
    imageBase64?: string;
    imageMimeType?: string;
    assetUrl?: string;
    caption: string;
  }
): Promise<CareCase> {
  const res = await fetch(
    `/api/issues/${encodeURIComponent(issueCode)}/resolution-photo`,
    {
      method: 'POST',
      headers: buildHeaders(token, activeRole, true),
      body: JSON.stringify(payload),
    }
  );
  const data = await parseJsonOrThrow<{ issue: CareCase }>(res);
  return data.issue;
}

export async function updatePriorityOverrideOnServer(
  token: string,
  activeRole: WorkspaceRole,
  issueCode: string,
  override: PriorityOverride | null
): Promise<CareCase> {
  const res = await fetch(
    `/api/issues/${encodeURIComponent(issueCode)}/priority-override`,
    {
      method: 'PATCH',
      headers: buildHeaders(token, activeRole, true),
      body: JSON.stringify({ override }),
    }
  );
  const data = await parseJsonOrThrow<{ issue: CareCase }>(res);
  return data.issue;
}

export async function fetchNotificationsFromServer(
  token: string,
  activeRole: WorkspaceRole
): Promise<NotificationItem[]> {
  const res = await fetch('/api/notifications', {
    headers: buildHeaders(token, activeRole),
  });
  const data = await parseJsonOrThrow<{ notifications: NotificationItem[] }>(
    res
  );
  return data.notifications;
}

export async function markNotificationReadOnServer(
  token: string,
  activeRole: WorkspaceRole,
  id: number
): Promise<void> {
  const res = await fetch(`/api/notifications/${id}/read`, {
    method: 'POST',
    headers: buildHeaders(token, activeRole),
  });
  await parseJsonOrThrow<{ ok: boolean }>(res);
}

export async function markAllNotificationsReadOnServer(
  token: string,
  activeRole: WorkspaceRole
): Promise<void> {
  const res = await fetch('/api/notifications/read-all', {
    method: 'POST',
    headers: buildHeaders(token, activeRole),
  });
  await parseJsonOrThrow<{ ok: boolean }>(res);
}
