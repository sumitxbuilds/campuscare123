import { eq, sql } from 'drizzle-orm';
import { db, type DbRole } from './index.ts';
import { profiles } from './schema.ts';

export type ProfileRecord = typeof profiles.$inferSelect;

const BOOTSTRAP_ADMIN_EMAIL = 'sumit9270866@gmail.com';

function computeInitials(name: string, email: string): string {
  const clean = (name || email.split('@')[0] || 'CC').trim();
  const parts = clean.split(/\s+/).filter(Boolean);
  if (parts.length >= 2) {
    return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
  }
  return clean.slice(0, 2).toUpperCase();
}

export async function getOrCreateProfile(input: {
  uid: string;
  email: string;
  fullName?: string;
}): Promise<ProfileRecord> {
  try {
    const existing = await db
      .select()
      .from(profiles)
      .where(eq(profiles.uid, input.uid))
      .limit(1);

    const normalizedEmail = input.email.trim().toLowerCase();
    const displayName =
      input.fullName?.trim() || input.email.split('@')[0] || 'Campus User';
    const initials = computeInitials(displayName, normalizedEmail);

    if (existing[0]) {
      if (
        existing[0].email !== normalizedEmail ||
        (input.fullName && existing[0].fullName !== displayName)
      ) {
        const updated = await db
          .update(profiles)
          .set({
            email: normalizedEmail,
            fullName: displayName,
            avatarInitials: initials,
            updatedAt: new Date(),
          })
          .where(eq(profiles.uid, input.uid))
          .returning();
        return updated[0] ?? existing[0];
      }
      return existing[0];
    }

    let defaultRole: DbRole = 'Student';
    if (normalizedEmail === BOOTSTRAP_ADMIN_EMAIL) {
      defaultRole = 'Administrator';
    } else {
      const [{ adminCount }] = await db
        .select({ adminCount: sql<number>`count(*)::int` })
        .from(profiles)
        .where(eq(profiles.role, 'Administrator'));
      if ((adminCount ?? 0) === 0) {
        defaultRole = 'Administrator';
      }
    }

    const result = await db
      .insert(profiles)
      .values({
        uid: input.uid,
        email: normalizedEmail,
        fullName: displayName,
        role: defaultRole,
        department:
          defaultRole === 'Administrator'
            ? 'Campus Operations Command'
            : 'Campus Community',
        avatarInitials: initials,
      })
      .onConflictDoUpdate({
        target: profiles.uid,
        set: {
          email: normalizedEmail,
          fullName: displayName,
          avatarInitials: initials,
          updatedAt: new Date(),
        },
      })
      .returning();

    return result[0];
  } catch (error) {
    console.error('Database profile sync failed:', error);
    throw new Error('Unable to synchronize user profile.', { cause: error });
  }
}
