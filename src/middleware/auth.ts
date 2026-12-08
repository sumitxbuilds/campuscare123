import type { NextFunction, Request, Response } from 'express';
import type { DecodedIdToken } from 'firebase-admin/auth';
import type { DbRole } from '../db/index.ts';
import { getOrCreateProfile, type ProfileRecord } from '../db/users.ts';
import { adminAuth } from '../lib/firebase-admin.ts';

export interface AuthRequest extends Request {
  user?: DecodedIdToken;
  profile?: ProfileRecord;
  effectiveRole?: DbRole;
}

const VALID_ROLES: DbRole[] = ['Student', 'Maintenance Staff', 'Administrator'];

function normalizeHeaderRole(raw: unknown): DbRole | null {
  if (typeof raw !== 'string') return null;
  if (raw === 'Maintenance Worker') return 'Maintenance Staff';
  return VALID_ROLES.includes(raw as DbRole) ? (raw as DbRole) : null;
}

export const requireAuth = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction
) => {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    res.status(401).json({ error: 'Unauthorized: Missing bearer token.' });
    return;
  }

  const token = authHeader.slice('Bearer '.length).trim();
  if (!token) {
    res.status(401).json({ error: 'Unauthorized: Empty bearer token.' });
    return;
  }

  try {
    const decodedToken = await adminAuth.verifyIdToken(token);
    const profile = await getOrCreateProfile({
      uid: decodedToken.uid,
      email: decodedToken.email || `${decodedToken.uid}@campuscare.local`,
      fullName:
        typeof decodedToken.name === 'string' ? decodedToken.name : undefined,
    });

    const requestedPreviewRole = normalizeHeaderRole(
      req.headers['x-campuscare-role']
    );
    const dbRole = (
      VALID_ROLES.includes(profile.role as DbRole) ? profile.role : 'Student'
    ) as DbRole;

    req.user = decodedToken;
    req.profile = profile;
    req.effectiveRole =
      dbRole === 'Administrator' && requestedPreviewRole
        ? requestedPreviewRole
        : dbRole;

    next();
  } catch (error) {
    console.error('Error verifying Firebase ID token:', error);
    res.status(401).json({ error: 'Unauthorized: Invalid or expired session.' });
  }
};

export const requireRole = (allowed: DbRole[]) => {
  return (req: AuthRequest, res: Response, next: NextFunction) => {
    const role = req.effectiveRole;
    if (!role || !allowed.includes(role)) {
      res.status(403).json({
        error: `Forbidden: Requires ${allowed.join(' or ')} role.`,
      });
      return;
    }
    next();
  };
};
