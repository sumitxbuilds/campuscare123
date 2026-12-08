import {
  PlayCircle,
  RotateCcw,
  ShieldCheck,
  Sparkles,
  User,
  Wrench,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { DEMO_ACCOUNTS } from '@/src/data/campusCareData';
import type { NavSectionId, WorkspaceRole } from '@/src/types/campuscare';
import { cn } from 'cn';

interface DemoModeBannerProps {
  activeRole: WorkspaceRole;
  onChangeRole: (role: WorkspaceRole) => void;
  activeSection: NavSectionId;
  onOpenDemoWalkthrough: () => void;
  onResetDemoData: () => void;
  isAuthenticated: boolean;
  isAdmin?: boolean;
}

const ROLE_ICONS: Record<WorkspaceRole, typeof User> = {
  Student: User,
  Administrator: ShieldCheck,
  'Maintenance Worker': Wrench,
};

export function DemoModeBanner({
  activeRole,
  onChangeRole,
  activeSection,
  onOpenDemoWalkthrough,
  onResetDemoData,
  isAuthenticated,
  isAdmin = false,
}: DemoModeBannerProps) {
  const canSwitchRoles = !isAuthenticated || isAdmin;

  return (
    <div className="mb-6 flex flex-col gap-3 rounded-xl border border-teal-500/30 bg-teal-500/[0.06] px-4 py-3 lg:flex-row lg:items-center lg:justify-between">
      <div className="flex items-start gap-3">
        <div className="mt-0.5 flex size-7 shrink-0 items-center justify-center rounded-md border border-teal-500/35 bg-teal-500/15 text-teal-700 dark:text-teal-300">
          <Sparkles className="size-3.5" aria-hidden="true" />
        </div>
        <div className="space-y-0.5 text-xs">
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-semibold text-foreground">
              Hackathon Demo Mode
            </span>
            <span className="rounded border border-amber-500/35 bg-amber-500/10 px-1.5 py-0.5 font-mono text-[10px] font-medium text-amber-700 dark:text-amber-300">
              Simulated Sample Campus Data
            </span>
            {!isAuthenticated && (
              <span className="text-[11px] text-muted-foreground">
                · Credential-free preview (no external keys required)
              </span>
            )}
          </div>
          <p className="text-muted-foreground">
            {canSwitchRoles
              ? 'Switch between the 3 working demo accounts below or run the guided 8-step workflow end-to-end.'
              : 'Signed-in role is locked by access policy. Sign out to freely switch demo accounts.'}
          </p>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <div
          role="group"
          aria-label="Demo accounts"
          className="flex flex-wrap items-center gap-1 rounded-lg border border-border bg-card/80 p-1"
        >
          {DEMO_ACCOUNTS.map((acct) => {
            const Icon = ROLE_ICONS[acct.role];
            const isSelected = activeRole === acct.role;
            const isLocked = !canSwitchRoles && !isSelected;
            return (
              <button
                key={acct.role}
                type="button"
                disabled={isLocked}
                onClick={() => onChangeRole(acct.role)}
                title={
                  isLocked
                    ? 'Role switching requires Administrator access or Demo Mode'
                    : `Switch active view to ${acct.role}`
                }
                className={cn(
                  'inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-medium transition-colors',
                  isSelected
                    ? 'bg-teal-500 text-slate-950'
                    : isLocked
                      ? 'cursor-not-allowed text-muted-foreground/45'
                      : 'text-muted-foreground hover:bg-muted/60 hover:text-foreground'
                )}
              >
                <Icon className="size-3" aria-hidden="true" />
                <span>
                  {acct.role === 'Maintenance Worker' ? 'Staff' : acct.role}
                </span>
              </button>
            );
          })}
        </div>

        {activeSection !== 'demo' && (
          <Button
            type="button"
            size="sm"
            onClick={onOpenDemoWalkthrough}
            className="h-8 gap-1.5 bg-teal-600 px-3 text-xs font-medium text-white hover:bg-teal-500 dark:bg-teal-500 dark:text-slate-950 dark:hover:bg-teal-400"
          >
            <PlayCircle className="size-3.5" aria-hidden="true" />
            <span>8-Step Walkthrough</span>
          </Button>
        )}

        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={onResetDemoData}
          className="h-8 gap-1.5 px-2.5 text-xs"
        >
          <RotateCcw className="size-3" aria-hidden="true" />
          <span>Reset Demo</span>
        </Button>
      </div>
    </div>
  );
}
