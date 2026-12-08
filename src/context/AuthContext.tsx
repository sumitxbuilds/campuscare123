import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
  type ReactNode,
} from 'react';
import {
  onAuthStateChanged,
  signInWithPopup,
  signOut,
  type User,
} from 'firebase/auth';
import { auth, googleAuthProvider } from '@/src/lib/firebase';
import type { WorkspaceRole } from '@/src/types/campuscare';

export interface AuthProfile {
  id: number;
  uid: string;
  email: string;
  fullName: string;
  role: 'Student' | 'Maintenance Staff' | 'Administrator';
  department?: string | null;
  avatarInitials?: string | null;
}

interface AuthContextValue {
  firebaseUser: User | null;
  idToken: string | null;
  profile: AuthProfile | null;
  effectiveRole: 'Student' | 'Maintenance Staff' | 'Administrator';
  isAuthenticated: boolean;
  isAdmin: boolean;
  isLoading: boolean;
  authError: string | null;
  signInWithGoogle: () => Promise<void>;
  signOutUser: () => Promise<void>;
  getFreshToken: () => Promise<string | null>;
  syncSessionWithRole: (previewRole?: WorkspaceRole) => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

function mapWorkspaceRoleToHeader(role: WorkspaceRole): string {
  if (role === 'Maintenance Worker') return 'Maintenance Staff';
  return role;
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);
  const [idToken, setIdToken] = useState<string | null>(null);
  const [profile, setProfile] = useState<AuthProfile | null>(null);
  const [effectiveRole, setEffectiveRole] = useState<
    'Student' | 'Maintenance Staff' | 'Administrator'
  >('Student');
  const [isLoading, setIsLoading] = useState(true);
  const [authError, setAuthError] = useState<string | null>(null);

  const fetchBackendSession = useCallback(
    async (token: string, previewRole?: WorkspaceRole) => {
      const headers: Record<string, string> = {
        Authorization: `Bearer ${token}`,
      };
      if (previewRole) {
        headers['X-CampusCare-Role'] = mapWorkspaceRoleToHeader(previewRole);
      }
      const res = await fetch('/api/auth/session', { headers });
      if (!res.ok) {
        const body = (await res.json().catch(() => null)) as {
          error?: string;
        } | null;
        throw new Error(body?.error || 'Failed to verify session.');
      }
      const data = (await res.json()) as {
        profile: AuthProfile;
        effectiveRole: 'Student' | 'Maintenance Staff' | 'Administrator';
      };
      setProfile(data.profile);
      setEffectiveRole(data.effectiveRole);
    },
    []
  );

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (user) => {
      setFirebaseUser(user);
      setAuthError(null);
      if (!user) {
        setIdToken(null);
        setProfile(null);
        setEffectiveRole('Student');
        setIsLoading(false);
        return;
      }

      try {
        const token = await user.getIdToken();
        setIdToken(token);
        await fetchBackendSession(token);
      } catch (err) {
        setAuthError(
          err instanceof Error ? err.message : 'Authentication check failed.'
        );
      } finally {
        setIsLoading(false);
      }
    });

    return () => unsubscribe();
  }, [fetchBackendSession]);

  const signInWithGoogle = useCallback(async () => {
    setAuthError(null);
    setIsLoading(true);
    try {
      const cred = await signInWithPopup(auth, googleAuthProvider);
      const token = await cred.user.getIdToken();
      setFirebaseUser(cred.user);
      setIdToken(token);
      await fetchBackendSession(token);
    } catch (err) {
      const code =
        typeof err === 'object' && err !== null && 'code' in err
          ? String((err as { code?: unknown }).code)
          : '';
      if (code === 'auth/popup-blocked') {
        setAuthError(
          'Sign-in popup was blocked by your browser. Allow popups for this site or continue in Hackathon Demo Mode.'
        );
      } else if (
        code === 'auth/popup-closed-by-user' ||
        code === 'auth/cancelled-popup-request'
      ) {
        setAuthError(
          'Google Sign-In was cancelled. You can continue using Demo Mode without signing in.'
        );
      } else if (code === 'auth/unauthorized-domain') {
        setAuthError(
          'This domain is not yet authorized in Firebase Auth. Hackathon Demo Mode remains fully available.'
        );
      } else {
        setAuthError(
          err instanceof Error
            ? err.message
            : 'Unable to complete Google Sign-In.'
        );
      }
    } finally {
      setIsLoading(false);
    }
  }, [fetchBackendSession]);

  const signOutUser = useCallback(async () => {
    setAuthError(null);
    await signOut(auth);
    setFirebaseUser(null);
    setIdToken(null);
    setProfile(null);
    setEffectiveRole('Student');
  }, []);

  const getFreshToken = useCallback(async () => {
    if (!auth.currentUser) return null;
    try {
      const fresh = await auth.currentUser.getIdToken();
      setIdToken(fresh);
      return fresh;
    } catch {
      return null;
    }
  }, []);

  const syncSessionWithRole = useCallback(
    async (previewRole?: WorkspaceRole) => {
      const token = await getFreshToken();
      if (!token) return;
      await fetchBackendSession(token, previewRole);
    },
    [fetchBackendSession, getFreshToken]
  );

  return (
    <AuthContext.Provider
      value={{
        firebaseUser,
        idToken,
        profile,
        effectiveRole,
        isAuthenticated: Boolean(firebaseUser && idToken),
        isAdmin: profile?.role === 'Administrator',
        isLoading,
        authError,
        signInWithGoogle,
        signOutUser,
        getFreshToken,
        syncSessionWithRole,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used inside AuthProvider');
  }
  return ctx;
}
