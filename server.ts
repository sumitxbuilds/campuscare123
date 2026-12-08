import 'dotenv/config';
import express from 'express';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { GoogleGenAI, ThinkingLevel, Type } from '@google/genai';
import {
  addIssueProgressNote,
  addIssueResolutionPhoto,
  assignIssueStaff,
  attachIssueEvidence,
  createIssueReport,
  listBuildings,
  listIssuesForUser,
  listNotificationsForUser,
  markAllNotificationsAsRead,
  markNotificationAsRead,
  transitionIssueStatus,
  updateIssuePriorityOverride,
} from './src/db/campusCareRepo.ts';
import {
  readStoredImage,
  verifySignedImageToken,
} from './src/lib/imageStorage.ts';
import {
  requireAuth,
  requireRole,
  type AuthRequest,
} from './src/middleware/auth.ts';
import type {
  CasePriority,
  CaseStatus,
  PriorityOverride,
  SupportCategory,
} from './src/types/campuscare.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = 3000;

const VALID_CATEGORIES = [
  'Facilities & HVAC',
  'Campus Lighting & Access',
  'Mental Health',
  'Medical Triage',
  'Housing & Safety',
  'Academic Stress',
  'Peer Support',
] as const;

const VALID_STATUSES: readonly CaseStatus[] = [
  'reported',
  'verified',
  'assigned',
  'in-progress',
  'resolved',
];

const VALID_PRIORITIES: readonly CasePriority[] = [
  'urgent',
  'high',
  'standard',
  'low',
];

const VALID_TIERS = ['Critical', 'High', 'Medium', 'Low'] as const;

const TEAM_BY_CATEGORY: Record<string, string> = {
  'Facilities & HVAC': 'Facilities Dispatch · Crew B',
  'Campus Lighting & Access': 'Campus Safety & Access Team',
  'Mental Health': 'Dr. Maya Lin · Campus Wellness',
  'Medical Triage': 'Nurse Practitioner Patel',
  'Housing & Safety': 'Jordan Alvarez, MSW',
  'Academic Stress': 'Elena Rostova, LPC',
  'Peer Support': 'Samira Okafor',
};

interface TriageCaseInput {
  id: string;
  studentAlias?: string;
  campusZone: string;
  category: string;
  priority: string;
  summary: string;
}

interface TriageScoreOutput {
  caseId: string;
  sentimentLabel: string;
  sentimentPolarity: 'Negative' | 'Neutral' | 'Positive';
  distressScore: number;
  suggestedPriority: 'High' | 'Medium' | 'Low';
  confidence: number;
  rationale: string;
}

function getGenAIClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    throw new Error(
      'GEMINI_API_KEY is not configured. Please add your Gemini API key in Settings > Secrets.'
    );
  }

  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

function sanitizePriority(raw: unknown): 'High' | 'Medium' | 'Low' {
  if (raw === 'High' || raw === 'Medium' || raw === 'Low') {
    return raw;
  }
  const normalized = String(raw ?? '').toLowerCase();
  if (normalized.includes('high') || normalized.includes('urgent')) {
    return 'High';
  }
  if (normalized.includes('low')) {
    return 'Low';
  }
  return 'Medium';
}

function sanitizePolarity(raw: unknown): 'Negative' | 'Neutral' | 'Positive' {
  if (raw === 'Negative' || raw === 'Neutral' || raw === 'Positive') {
    return raw;
  }
  return 'Neutral';
}

function clampScore(value: unknown, fallback = 50): number {
  const num = Number(value);
  if (Number.isNaN(num)) return fallback;
  return Math.max(0, Math.min(100, Math.round(num)));
}

async function withTimeout<T>(
  promise: Promise<T>,
  timeoutMs: number,
  label: string
): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeoutPromise = new Promise<never>((_resolve, reject) => {
    timer = setTimeout(() => {
      reject(new Error(`${label} timed out after ${Math.round(timeoutMs / 1000)}s.`));
    }, timeoutMs);
  });
  try {
    return await Promise.race([promise, timeoutPromise]);
  } finally {
    if (timer) clearTimeout(timer);
  }
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '8mb' }));

  app.get('/api/images/view/:storageKey', (req, res) => {
    try {
      const storageKey = decodeURIComponent(req.params.storageKey || '');
      const exp = typeof req.query.exp === 'string' ? req.query.exp : undefined;
      const sig = typeof req.query.sig === 'string' ? req.query.sig : undefined;

      if (!verifySignedImageToken(storageKey, exp, sig)) {
        res.status(403).json({ error: 'Invalid or expired image access token.' });
        return;
      }

      const { buffer, mimeType } = readStoredImage(storageKey);
      res.setHeader('Content-Type', mimeType);
      res.setHeader('Cache-Control', 'private, max-age=3600');
      res.setHeader('X-Content-Type-Options', 'nosniff');
      res.send(buffer);
    } catch {
      res.status(404).json({ error: 'Image not found.' });
    }
  });

  app.get('/api/auth/session', requireAuth, (req: AuthRequest, res) => {
    res.json({
      profile: req.profile,
      effectiveRole: req.effectiveRole,
    });
  });

  app.get('/api/buildings', requireAuth, async (_req: AuthRequest, res) => {
    try {
      const data = await listBuildings();
      res.json({ buildings: data });
    } catch (error) {
      res.status(500).json({
        error:
          error instanceof Error ? error.message : 'Unable to load buildings.',
      });
    }
  });

  app.get('/api/issues', requireAuth, async (req: AuthRequest, res) => {
    try {
      const issues = await listIssuesForUser(req.profile!, req.effectiveRole!);
      res.json({ issues });
    } catch (error) {
      res.status(500).json({
        error:
          error instanceof Error ? error.message : 'Unable to load issues.',
      });
    }
  });

  app.post('/api/issues', requireAuth, async (req: AuthRequest, res) => {
    try {
      const {
        title,
        description,
        category,
        building,
        locationDetail,
        priority,
        analysisSource,
        imageBase64,
        imageMimeType,
        imageCaption,
      } = (req.body ?? {}) as {
        title?: string;
        description?: string;
        category?: SupportCategory;
        building?: string;
        locationDetail?: string;
        priority?: CasePriority;
        analysisSource?: 'ai' | 'fallback' | 'manual';
        imageBase64?: string;
        imageMimeType?: string;
        imageCaption?: string;
      };

      if (!title?.trim() || !description?.trim() || !building?.trim() || !category) {
        res.status(400).json({
          error: 'Title, description, category, and building are required.',
        });
        return;
      }

      if (title.trim().length > 200) {
        res.status(400).json({ error: 'Issue title must be 200 characters or fewer.' });
        return;
      }

      if (description.trim().length > 4000) {
        res.status(400).json({ error: 'Description must be 4,000 characters or fewer.' });
        return;
      }

      if (building.trim().length > 120) {
        res.status(400).json({ error: 'Building name must be 120 characters or fewer.' });
        return;
      }

      if (!(VALID_CATEGORIES as readonly string[]).includes(category)) {
        res.status(400).json({ error: 'Unsupported issue category.' });
        return;
      }

      const normalizedPriority: CasePriority =
        priority && VALID_PRIORITIES.includes(priority) ? priority : 'standard';

      const result = await createIssueReport({
        profile: req.profile!,
        effectiveRole: req.effectiveRole!,
        title,
        description,
        category,
        building,
        locationDetail: locationDetail?.slice(0, 200),
        priority: normalizedPriority,
        analysisSource,
        imageBase64,
        imageMimeType,
        imageCaption,
      });

      res.status(201).json(result);
    } catch (error) {
      res.status(400).json({
        error:
          error instanceof Error
            ? error.message
            : 'Unable to submit campus issue.',
      });
    }
  });

  app.post('/api/issues/:code/evidence', requireAuth, async (req: AuthRequest, res) => {
    try {
      const { locationNote, note, imageBase64, imageMimeType, photoName } =
        (req.body ?? {}) as {
          locationNote?: string;
          note?: string;
          imageBase64?: string;
          imageMimeType?: string;
          photoName?: string;
        };

      if (!note?.trim()) {
        res.status(400).json({ error: 'Supporting note is required.' });
        return;
      }
      if (note.trim().length > 2000) {
        res.status(400).json({ error: 'Supporting note must be 2,000 characters or fewer.' });
        return;
      }

      const updated = await attachIssueEvidence({
        profile: req.profile!,
        effectiveRole: req.effectiveRole!,
        issueCode: req.params.code,
        locationNote: locationNote ?? '',
        note,
        imageBase64,
        imageMimeType,
        photoName,
      });

      res.json({ issue: updated });
    } catch (error) {
      res.status(400).json({
        error:
          error instanceof Error
            ? error.message
            : 'Unable to attach corroborating evidence.',
      });
    }
  });

  app.post(
    '/api/issues/:code/verify',
    requireAuth,
    requireRole(['Administrator']),
    async (req: AuthRequest, res) => {
      try {
        const { note } = (req.body ?? {}) as { note?: string };
        const updated = await transitionIssueStatus({
          profile: req.profile!,
          effectiveRole: req.effectiveRole!,
          issueCode: req.params.code,
          nextStatus: 'verified',
          note:
            note ||
            'Issue verified by administrator and queued for staff assignment.',
        });
        res.json({ issue: updated });
      } catch (error) {
        res.status(400).json({
          error:
            error instanceof Error ? error.message : 'Unable to verify issue.',
        });
      }
    }
  );

  app.post(
    '/api/issues/:code/assign',
    requireAuth,
    requireRole(['Administrator']),
    async (req: AuthRequest, res) => {
      try {
        const { staffName, note } = (req.body ?? {}) as {
          staffName?: string;
          note?: string;
        };
        if (!staffName?.trim()) {
          res.status(400).json({ error: 'Staff assignee name is required.' });
          return;
        }
        const updated = await assignIssueStaff({
          profile: req.profile!,
          effectiveRole: req.effectiveRole!,
          issueCode: req.params.code,
          staffName: staffName.trim(),
          note,
        });
        res.json({ issue: updated });
      } catch (error) {
        res.status(400).json({
          error:
            error instanceof Error ? error.message : 'Unable to assign staff.',
        });
      }
    }
  );

  app.patch(
    '/api/issues/:code/status',
    requireAuth,
    requireRole(['Administrator', 'Maintenance Staff']),
    async (req: AuthRequest, res) => {
      try {
        const { status, note } = (req.body ?? {}) as {
          status?: CaseStatus;
          note?: string;
        };
        if (!status || !VALID_STATUSES.includes(status)) {
          res.status(400).json({
            error: 'Status must be one of reported, verified, assigned, in-progress, or resolved.',
          });
          return;
        }
        if (note && note.length > 2000) {
          res.status(400).json({ error: 'Status note must be 2,000 characters or fewer.' });
          return;
        }
        const updated = await transitionIssueStatus({
          profile: req.profile!,
          effectiveRole: req.effectiveRole!,
          issueCode: req.params.code,
          nextStatus: status,
          note,
        });
        res.json({ issue: updated });
      } catch (error) {
        res.status(400).json({
          error:
            error instanceof Error ? error.message : 'Unable to update status.',
        });
      }
    }
  );

  app.post('/api/issues/:code/notes', requireAuth, async (req: AuthRequest, res) => {
    try {
      const { note } = (req.body ?? {}) as { note?: string };
      if (!note?.trim()) {
        res.status(400).json({ error: 'Progress note text is required.' });
        return;
      }
      if (note.trim().length > 2000) {
        res.status(400).json({ error: 'Progress note must be 2,000 characters or fewer.' });
        return;
      }
      const updated = await addIssueProgressNote({
        profile: req.profile!,
        effectiveRole: req.effectiveRole!,
        issueCode: req.params.code,
        note,
      });
      res.json({ issue: updated });
    } catch (error) {
      res.status(400).json({
        error:
          error instanceof Error
            ? error.message
            : 'Unable to save progress note.',
      });
    }
  });

  app.post(
    '/api/issues/:code/resolution-photo',
    requireAuth,
    requireRole(['Administrator', 'Maintenance Staff']),
    async (req: AuthRequest, res) => {
      try {
        const { imageBase64, imageMimeType, assetUrl, caption } =
          (req.body ?? {}) as {
            imageBase64?: string;
            imageMimeType?: string;
            assetUrl?: string;
            caption?: string;
          };
        const updated = await addIssueResolutionPhoto({
          profile: req.profile!,
          effectiveRole: req.effectiveRole!,
          issueCode: req.params.code,
          imageBase64,
          imageMimeType,
          assetUrl,
          caption: caption ?? 'Post-repair verification photo',
        });
        res.json({ issue: updated });
      } catch (error) {
        res.status(400).json({
          error:
            error instanceof Error
              ? error.message
              : 'Unable to save resolution photo.',
        });
      }
    }
  );

  app.patch(
    '/api/issues/:code/priority-override',
    requireAuth,
    requireRole(['Administrator']),
    async (req: AuthRequest, res) => {
      try {
        const { override } = (req.body ?? {}) as {
          override?: PriorityOverride | null;
        };

        let sanitizedOverride: PriorityOverride | null = null;
        if (override !== null && override !== undefined) {
          const scoreNum = Number(override.score);
          if (
            typeof override !== 'object' ||
            !VALID_PRIORITIES.includes(override.priority) ||
            !(VALID_TIERS as readonly string[]).includes(override.tier) ||
            !Number.isFinite(scoreNum) ||
            !override.reason?.trim()
          ) {
            res.status(400).json({
              error: 'Priority override requires valid priority, tier, numeric score (0-100), and reason.',
            });
            return;
          }
          sanitizedOverride = {
            ...override,
            score: clampScore(scoreNum, 50),
            reason: override.reason.trim().slice(0, 500),
          };
        }

        const updated = await updateIssuePriorityOverride({
          profile: req.profile!,
          effectiveRole: req.effectiveRole!,
          issueCode: req.params.code,
          override: sanitizedOverride,
        });
        res.json({ issue: updated });
      } catch (error) {
        res.status(400).json({
          error:
            error instanceof Error
              ? error.message
              : 'Unable to update priority override.',
        });
      }
    }
  );

  app.get('/api/notifications', requireAuth, async (req: AuthRequest, res) => {
    try {
      const list = await listNotificationsForUser(
        req.profile!,
        req.effectiveRole!
      );
      res.json({ notifications: list });
    } catch (error) {
      res.status(500).json({
        error:
          error instanceof Error
            ? error.message
            : 'Unable to load notifications.',
      });
    }
  });

  app.post(
    '/api/notifications/:id/read',
    requireAuth,
    async (req: AuthRequest, res) => {
      try {
        const id = Number(req.params.id);
        if (!Number.isInteger(id) || id <= 0) {
          res.status(400).json({ error: 'Invalid notification ID.' });
          return;
        }
        await markNotificationAsRead(req.profile!, req.effectiveRole!, id);
        res.json({ ok: true });
      } catch (error) {
        res.status(500).json({
          error:
            error instanceof Error
              ? error.message
              : 'Unable to update notification.',
        });
      }
    }
  );

  app.post(
    '/api/notifications/read-all',
    requireAuth,
    async (req: AuthRequest, res) => {
      try {
        await markAllNotificationsAsRead(req.profile!, req.effectiveRole!);
        res.json({ ok: true });
      } catch (error) {
        res.status(500).json({
          error:
            error instanceof Error
              ? error.message
              : 'Unable to update notifications.',
        });
      }
    }
  );

  app.post('/api/triage/score', async (req, res) => {
    try {
      const cases = req.body?.cases as TriageCaseInput[] | undefined;

      if (!Array.isArray(cases) || cases.length === 0) {
        res.status(400).json({
          error: 'Request must include a non-empty array of intake cases.',
        });
        return;
      }

      if (cases.length > 25) {
        res.status(400).json({
          error: 'At most 25 intake reports can be analyzed per request.',
        });
        return;
      }

      const invalidCase = cases.find(
        (c) =>
          !c ||
          typeof c.id !== 'string' ||
          typeof c.summary !== 'string' ||
          c.summary.trim().length === 0 ||
          c.summary.length > 4000
      );

      if (invalidCase) {
        res.status(400).json({
          error: 'Each intake case must include a valid id and summary (max 4,000 characters).',
        });
        return;
      }

      const ai = getGenAIClient();

      const formattedReports = cases
        .map(
          (c) =>
            `Case ID: ${c.id}\nCategory: ${c.category}\nCampus Zone: ${c.campusZone}\nReport Text: ${c.summary}`
        )
        .join('\n\n---\n\n');

      const prompt = `Analyze the emotional sentiment, urgency cues, and potential safety or wellbeing impact of each campus intake report below.

Return a JSON array with one entry per Case ID.
Rules for suggestedPriority:
- "High": Acute emotional distress, safety hazard, medical urgency, sleep/crisis overload, or building system risk impacting accessibility/labs.
- "Medium": Moderate stress, non-critical facility disruption, housing mediation, or time-sensitive academic support.
- "Low": Routine inquiry, peer group onboarding, completed/follow-up check-in, or low-urgency request.

Intake Reports:
${formattedReports}`;

      const response = await withTimeout(
        ai.models.generateContent({
          model: 'gemini-4-hydrogen',
          contents: prompt,
          config: {
            systemInstruction:
              'You are an experienced university campus triage and facility operations analyst. Score each intake report objectively based on sentiment, distress signals, and operational urgency. Keep each rationale concise (1 sentence, max 24 words).',
            thinkingConfig: {
              thinkingLevel: ThinkingLevel.LOW,
            },
            responseMimeType: 'application/json',
            responseSchema: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  caseId: {
                    type: Type.STRING,
                    description: 'Exact Case ID from the input.',
                  },
                  sentimentLabel: {
                    type: Type.STRING,
                    description:
                      'Short 1-3 word sentiment classification, e.g., Acute Distress, Elevated Concern, Frustrated, Routine, or Calm.',
                  },
                  sentimentPolarity: {
                    type: Type.STRING,
                    description: 'Strictly Negative, Neutral, or Positive.',
                  },
                  distressScore: {
                    type: Type.INTEGER,
                    description:
                      'Urgency & sentiment severity score from 0 (calm/routine) to 100 (acute distress/critical hazard).',
                  },
                  suggestedPriority: {
                    type: Type.STRING,
                    description: 'Strictly High, Medium, or Low.',
                  },
                  confidence: {
                    type: Type.INTEGER,
                    description: 'Confidence percentage from 0 to 100.',
                  },
                  rationale: {
                    type: Type.STRING,
                    description:
                      'One concise sentence explaining the sentiment cues behind the suggested priority.',
                  },
                },
                required: [
                  'caseId',
                  'sentimentLabel',
                  'sentimentPolarity',
                  'distressScore',
                  'suggestedPriority',
                  'confidence',
                  'rationale',
                ],
              },
            },
          },
        }),
        12000,
        'AI triage scoring'
      );

      const rawText = (response.text ?? '[]').trim();
      const parsed = JSON.parse(rawText) as Array<Record<string, unknown>>;

      const normalizedResults: TriageScoreOutput[] = parsed.map((item) => ({
        caseId: String(item.caseId ?? ''),
        sentimentLabel: String(item.sentimentLabel ?? 'Neutral'),
        sentimentPolarity: sanitizePolarity(item.sentimentPolarity),
        distressScore: clampScore(item.distressScore, 50),
        suggestedPriority: sanitizePriority(item.suggestedPriority),
        confidence: clampScore(item.confidence, 85),
        rationale: String(
          item.rationale ??
            'Priority derived from intake report tone and urgency indicators.'
        ),
      }));

      res.json({
        results: normalizedResults,
        model: 'gemini-4-hydrogen',
        analyzedAt: new Date().toISOString(),
      });
    } catch (error) {
      const message =
        error instanceof Error
          ? error.message
          : 'Failed to analyze intake report sentiment.';

      const status =
        message.includes('timed out')
          ? 504
          : message.includes('PERMISSION_DENIED') || message.includes('403')
            ? 403
            : message.includes('RESOURCE_EXHAUSTED') || message.includes('429')
              ? 429
              : message.includes('API_KEY_INVALID') || message.includes('400')
                ? 400
                : 500;

      res.status(status).json({ error: message });
    }
  });


  function runRuleBasedReportFallback(input: {
    notes?: string;
    fileName?: string;
    building?: string;
    locationDetail?: string;
    hasImage: boolean;
    reason: string;
  }) {
    const combined = `${input.notes ?? ''} ${input.fileName ?? ''} ${
      input.locationDetail ?? ''
    }`.toLowerCase();

    let category: (typeof VALID_CATEGORIES)[number] = 'Facilities & HVAC';
    if (
      /dark|light|lamp|bulb|elevator|ramp|door|lock|access|stair|outage/.test(
        combined
      )
    ) {
      category = 'Campus Lighting & Access';
    } else if (
      /anxious|panic|stress|depress|counsel|overwhelm|sleep|mental/.test(
        combined
      )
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

    let suggestedSeverity: 'Critical' | 'High' | 'Medium' | 'Low' = 'Medium';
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

    const buildingLabel = input.building || 'Campus Facility';
    const locationLabel = input.locationDetail
      ? ` (${input.locationDetail})`
      : '';

    const generatedTitle = `${category} Report — ${buildingLabel}`;
    const generatedDescription = input.notes?.trim()
      ? `${input.notes.trim()} Reported at ${buildingLabel}${locationLabel}.${
          input.hasImage
            ? ' Supporting photo attached for on-site verification.'
            : ''
        }`
      : `Photo-documented ${category.toLowerCase()} issue reported at ${buildingLabel}${locationLabel}. Queued via rule-based classification for on-site inspection.`;

    const observations: string[] = [
      'Classified via deterministic keyword & location rules',
    ];
    if (input.hasImage) {
      observations.push(
        `Uploaded image (${input.fileName || 'photo'}) attached for responder review`
      );
    }

    return {
      source: 'fallback' as const,
      fallbackReason: input.reason,
      category,
      suggestedSeverity,
      generatedTitle,
      generatedDescription,
      recommendedTeam:
        TEAM_BY_CATEGORY[category] ?? 'Campus Operations Desk',
      confidence: 68,
      visualObservations: observations,
    };
  }

  app.post('/api/reports/analyze', async (req, res) => {
    const {
      imageBase64,
      imageMimeType,
      fileName,
      building,
      locationDetail,
      notes,
    } = (req.body ?? {}) as {
      imageBase64?: string;
      imageMimeType?: string;
      fileName?: string;
      building?: string;
      locationDetail?: string;
      notes?: string;
    };

    const hasImage =
      typeof imageBase64 === 'string' &&
      imageBase64.length > 0 &&
      typeof imageMimeType === 'string' &&
      imageMimeType.startsWith('image/');

    if (!hasImage && (!notes || notes.trim().length < 3)) {
      res.status(400).json({
        error:
          'Provide either an uploaded photo or a brief problem description before analyzing.',
      });
      return;
    }

    if (notes && notes.length > 4000) {
      res.status(400).json({
        error: 'Problem description notes must be 4,000 characters or fewer.',
      });
      return;
    }

    try {
      const ai = getGenAIClient();

      const promptText = `You are an intelligent campus issue intake assistant for CampusCare AI.
Analyze the attached campus photo (if provided) and the student's context below to:
1. Classify the issue into exactly one category from: ${VALID_CATEGORIES.join(', ')}.
2. Suggest a severity level from: Critical, High, Medium, Low.
3. Generate a concise title (4-8 words) and a clear 2-sentence problem description suitable for a campus facilities or wellness responder.
4. List 1-3 concrete visual or contextual observations.

Building: ${building || 'Not specified'}
Specific Location: ${locationDetail || 'Not specified'}
Student Notes: ${notes?.trim() || 'No written notes provided — infer from the uploaded image.'}`;

      const parts: Array<
        | { text: string }
        | { inlineData: { mimeType: string; data: string } }
      > = [];

      if (hasImage && imageBase64 && imageMimeType) {
        parts.push({
          inlineData: {
            mimeType: imageMimeType,
            data: imageBase64,
          },
        });
      }
      parts.push({ text: promptText });

      const response = await withTimeout(
        ai.models.generateContent({
          model: 'gemini-4-hydrogen',
          contents: { parts },
          config: {
            thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
            responseMimeType: 'application/json',
            responseSchema: {
              type: Type.OBJECT,
              properties: {
                category: { type: Type.STRING },
                suggestedSeverity: { type: Type.STRING },
                generatedTitle: { type: Type.STRING },
                generatedDescription: { type: Type.STRING },
                recommendedTeam: { type: Type.STRING },
                confidence: { type: Type.INTEGER },
                visualObservations: {
                  type: Type.ARRAY,
                  items: { type: Type.STRING },
                },
              },
              required: [
                'category',
                'suggestedSeverity',
                'generatedTitle',
                'generatedDescription',
                'recommendedTeam',
                'confidence',
                'visualObservations',
              ],
            },
          },
        }),
        8000,
        'AI report classification'
      );

      const parsed = JSON.parse((response.text ?? '{}').trim()) as Record<
        string,
        unknown
      >;

      const matchedCategory =
        VALID_CATEGORIES.find(
          (c) => c.toLowerCase() === String(parsed.category ?? '').toLowerCase()
        ) ?? 'Facilities & HVAC';

      const rawSeverity = String(parsed.suggestedSeverity ?? 'Medium');
      const suggestedSeverity: 'Critical' | 'High' | 'Medium' | 'Low' =
        rawSeverity === 'Critical' ||
        rawSeverity === 'High' ||
        rawSeverity === 'Medium' ||
        rawSeverity === 'Low'
          ? rawSeverity
          : 'Medium';

      res.json({
        source: 'ai',
        model: 'gemini-4-hydrogen',
        category: matchedCategory,
        suggestedSeverity,
        generatedTitle: String(
          parsed.generatedTitle || `${matchedCategory} Issue`
        ),
        generatedDescription: String(
          parsed.generatedDescription ||
            notes?.trim() ||
            'Issue documented for campus responder review.'
        ),
        recommendedTeam: String(
          parsed.recommendedTeam ||
            TEAM_BY_CATEGORY[matchedCategory] ||
            'Campus Operations Desk'
        ),
        confidence: clampScore(parsed.confidence, 88),
        visualObservations: Array.isArray(parsed.visualObservations)
          ? parsed.visualObservations.map(String).slice(0, 3)
          : [],
      });
    } catch (error) {
      const reason =
        error instanceof Error
          ? error.message
          : 'AI classification service unreachable.';

      const fallbackResult = runRuleBasedReportFallback({
        notes,
        fileName,
        building,
        locationDetail,
        hasImage,
        reason,
      });

      res.json(fallbackResult);
    }
  });

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      const indexPath = path.join(distDir, 'index.html');
      if (fs.existsSync(indexPath)) {
        res.sendFile(indexPath);
      } else {
        res.status(404).send('Production build not found.');
      }
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`CampusCare AI server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer();
