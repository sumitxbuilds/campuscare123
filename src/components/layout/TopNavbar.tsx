import {
  ChevronRight,
  LogIn,
  LogOut,
  Menu,
  Moon,
  PanelLeft,
  Plus,
  Search,
  ShieldCheck,
  Sun,
  User,
  Wrench,
} from 'lucide-react';
import { Avatar, AvatarFallback } from '@/components/ui/avatar';
import { Button } from '@/components/ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { Input } from '@/components/ui/input';
import { NotificationsMenu } from '@/src/components/layout/NotificationsMenu';
import { useAuth } from '@/src/context/AuthContext';
import { NAVIGATION_ITEMS } from '@/src/data/campusCareData';
import type { NotificationItem } from '@/src/lib/campusCareApi';
import type { NavSectionId, WorkspaceRole } from '@/src/types/campuscare';

interface TopNavbarProps {
  activeSection: NavSectionId;
  onSelectSection: (section: NavSectionId) => void;
  onOpenMobileMenu: () => void;
  onToggleSidebar: () => void;
  onGoHome: () => void;
  globalSearch: string;
  onGlobalSearchChange: (value: string) => void;
  onOpenNewIntake: () => void;
  isDark: boolean;
  onToggleTheme: () => void;
  activeRole: WorkspaceRole;
  onChangeRole: (role: WorkspaceRole) => void;
  notifications: NotificationItem[];
  onMarkNotificationRead: (id: number | string) => void;
  onMarkAllNotificationsRead: () => void;
  onOpenIssueDetail: (issueCode: string) => void;
}

const ROLE_DISPLAY: Record<
  WorkspaceRole,
  { name: string; initials: string; subtitle: string }
> = {
  Administrator: {
    name: 'Dr. Maya Lin',
    initials: 'ML',
    subtitle: 'Administrator',
  },
  'Maintenance Worker': {
    name: 'Marcus Vance',
    initials: 'MV',
    subtitle: 'Maintenance Worker',
  },
  Student: {
    name: 'Avery Chen',
    initials: 'AC',
    subtitle: 'Student Reporter',
  },
};

export function TopNavbar({
  activeSection,
  onSelectSection,
  onOpenMobileMenu,
  onToggleSidebar,
  onGoHome,
  globalSearch,
  onGlobalSearchChange,
  onOpenNewIntake,
  isDark,
  onToggleTheme,
  activeRole,
  onChangeRole,
  notifications,
  onMarkNotificationRead,
  onMarkAllNotificationsRead,
  onOpenIssueDetail,
}: TopNavbarProps) {
  const {
    isAuthenticated,
    isAdmin,
    isLoading: authLoading,
    profile,
    signInWithGoogle,
    signOutUser,
  } = useAuth();

  const currentItem = NAVIGATION_ITEMS.find(
    (item) => item.id === activeSection
  );
  const breadcrumbTitle =
    activeSection === 'issue-detail'
      ? 'Issue Details'
      : (currentItem?.label ?? 'Command Center');

  const fallbackPersona = ROLE_DISPLAY[activeRole];
  const displayName = isAuthenticated
    ? profile?.fullName || fallbackPersona.name
    : fallbackPersona.name;
  const displayInitials = isAuthenticated
    ? profile?.avatarInitials || fallbackPersona.initials
    : fallbackPersona.initials;
  const displaySubtitle = isAuthenticated
    ? activeRole === 'Maintenance Worker'
      ? 'Maintenance Staff'
      : activeRole
    : `${fallbackPersona.subtitle} · Preview`;

  const canSwitchRoles = !isAuthenticated || isAdmin;

  return (
    <header className="sticky top-0 z-30 flex h-16 shrink-0 items-center justify-between gap-4 border-b border-border bg-background/80 px-4 backdrop-blur-md transition-colors duration-500 sm:px-6">
      {/* Left: Navigation Trigger & Contextual Breadcrumb */}
      <div className="flex min-w-0 items-center gap-3">
        <Button
          type="button"
          variant="ghost"
          size="icon-sm"
          onClick={onOpenMobileMenu}
          aria-label="Open navigation menu"
          className="text-muted-foreground hover:text-teal-700 dark:hover:text-teal-300 lg:hidden"
        >
          <Menu className="size-4.5" aria-hidden="true" />
        </Button>

        <Button
          type="button"
          variant="ghost"
          size="icon-sm"
          onClick={onToggleSidebar}
          aria-label="Toggle sidebar width"
          className="hidden text-muted-foreground hover:text-teal-700 dark:hover:text-teal-300 lg:inline-flex"
        >
          <PanelLeft className="size-4" aria-hidden="true" />
        </Button>

        <nav
          aria-label="Breadcrumb"
          className="flex min-w-0 items-center gap-1.5 text-sm"
        >
          <button
            type="button"
            onClick={onGoHome}
            className="hidden text-muted-foreground transition-colors hover:text-teal-600 dark:hover:text-teal-400 whitespace-nowrap shrink-0 sm:inline"
          >
            CampusCare AI
          </button>
          <ChevronRight
            className="hidden size-3.5 text-slate-600 shrink-0 sm:inline"
            aria-hidden="true"
          />
          <span className="truncate font-heading font-medium text-foreground">
            {breadcrumbTitle}
          </span>
        </nav>
      </div>

      {/* Right: Quick Search, Notifications, Primary Action CTA, Auth & Operator Menu */}
      <div className="flex items-center gap-2.5 shrink-0">
        <Button
          type="button"
          variant="ghost"
          size="sm"
          onClick={onGoHome}
          className="hidden h-9 text-xs text-muted-foreground hover:text-foreground xl:inline-flex whitespace-nowrap shrink-0"
        >
          Landing Page
        </Button>
        <div className="relative hidden md:block md:w-56 xl:w-64">
          <Search
            className="pointer-events-none absolute top-1/2 left-3 size-3.5 -translate-y-1/2 text-muted-foreground"
            aria-hidden="true"
          />
          <Input
            type="search"
            value={globalSearch}
            onChange={(e) => onGlobalSearchChange(e.target.value)}
            placeholder="Filter issues, IDs, or buildings..."
            aria-label="Filter issues, IDs, or buildings"
            className="h-9 border-border bg-background/70 pl-8.5 text-xs placeholder:text-slate-500 focus-visible:border-teal-400/60 focus-visible:ring-teal-400/25"
          />
        </div>

        <NotificationsMenu
          notifications={notifications}
          onMarkRead={onMarkNotificationRead}
          onMarkAllRead={onMarkAllNotificationsRead}
          onOpenIssue={onOpenIssueDetail}
        />

        <Button
          type="button"
          size="sm"
          onClick={onOpenNewIntake}
          className="h-9 gap-1.5 bg-teal-500 px-3.5 text-xs font-semibold text-slate-950 transition-all duration-150 hover:bg-teal-400 whitespace-nowrap shrink-0"
        >
          <Plus className="size-3.5" aria-hidden="true" />
          <span className="hidden sm:inline">Report Issue</span>
        </Button>

        {!isAuthenticated && (
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={authLoading}
            onClick={() => void signInWithGoogle()}
            className="h-9 gap-1.5 border-teal-500/35 px-3 text-xs font-medium text-foreground hover:border-teal-400 hover:bg-teal-500/10 whitespace-nowrap shrink-0"
          >
            <LogIn className="size-3.5 text-teal-400" aria-hidden="true" />
            <span className="hidden sm:inline">Sign In</span>
          </Button>
        )}

        <DropdownMenu>
          <DropdownMenuTrigger
            render={
              <button
                type="button"
                aria-label="Switch workspace role or account settings"
                className="flex items-center gap-2 rounded-lg border border-border bg-background/50 py-1 pr-2.5 pl-1.5 text-left transition-colors duration-150 hover:border-teal-500/40 hover:bg-secondary/70 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-400"
              />
            }
          >
            <Avatar size="sm" className="border border-teal-500/30">
              <AvatarFallback className="bg-teal-500/15 text-[11px] font-semibold text-teal-600 dark:text-teal-300">
                {displayInitials}
              </AvatarFallback>
            </Avatar>
            <div className="hidden text-left sm:block">
              <div className="max-w-[130px] truncate text-xs font-medium leading-tight text-foreground">
                {displayName}
              </div>
              <div className="text-[11px] leading-tight text-muted-foreground whitespace-nowrap">
                {displaySubtitle}
              </div>
            </div>
          </DropdownMenuTrigger>

          <DropdownMenuContent
            align="end"
            sideOffset={6}
            className="w-64 border-border bg-popover"
          >
            {isAuthenticated && profile && (
              <>
                <DropdownMenuLabel className="space-y-0.5 font-normal">
                  <div className="truncate text-xs font-semibold text-foreground">
                    {profile.fullName}
                  </div>
                  <div className="truncate text-[11px] text-muted-foreground">
                    {profile.email}
                  </div>
                </DropdownMenuLabel>
                <DropdownMenuSeparator />
              </>
            )}

            <DropdownMenuGroup>
              <DropdownMenuLabel className="text-xs text-muted-foreground">
                {canSwitchRoles
                  ? 'Switch Workspace Role'
                  : 'Verified Account Role'}
              </DropdownMenuLabel>
              <DropdownMenuItem
                disabled={!canSwitchRoles}
                onClick={() => onChangeRole('Administrator')}
                className="cursor-pointer justify-between text-xs"
              >
                <span className="inline-flex items-center gap-2">
                  <ShieldCheck
                    className="size-3.5 text-teal-400"
                    aria-hidden="true"
                  />
                  <span>Administrator (Verify &amp; Assign)</span>
                </span>
                {activeRole === 'Administrator' && (
                  <span className="text-[11px] text-teal-400">Active</span>
                )}
              </DropdownMenuItem>
              <DropdownMenuItem
                disabled={!canSwitchRoles}
                onClick={() => onChangeRole('Maintenance Worker')}
                className="cursor-pointer justify-between text-xs"
              >
                <span className="inline-flex items-center gap-2">
                  <Wrench
                    className="size-3.5 text-teal-400"
                    aria-hidden="true"
                  />
                  <span>Maintenance Staff</span>
                </span>
                {activeRole === 'Maintenance Worker' && (
                  <span className="text-[11px] text-teal-400">Active</span>
                )}
              </DropdownMenuItem>
              <DropdownMenuItem
                disabled={!canSwitchRoles}
                onClick={() => onChangeRole('Student')}
                className="cursor-pointer justify-between text-xs"
              >
                <span className="inline-flex items-center gap-2">
                  <User className="size-3.5 text-teal-400" aria-hidden="true" />
                  <span>Student (Track My Reports)</span>
                </span>
                {activeRole === 'Student' && (
                  <span className="text-[11px] text-teal-400">Active</span>
                )}
              </DropdownMenuItem>
            </DropdownMenuGroup>

            <DropdownMenuSeparator />

            <DropdownMenuItem
              onClick={onToggleTheme}
              className="cursor-pointer text-xs"
            >
              {isDark ? (
                <Sun className="size-3.5 text-amber-400" aria-hidden="true" />
              ) : (
                <Moon className="size-3.5 text-teal-400" aria-hidden="true" />
              )}
              <span>
                {isDark ? 'Switch to Light Mode' : 'Switch to Obsidian Dark'}
              </span>
            </DropdownMenuItem>

            <DropdownMenuItem
              onClick={() => onSelectSection('design-system')}
              className="cursor-pointer text-xs text-muted-foreground"
            >
              <PanelLeft className="size-3.5" aria-hidden="true" />
              <span>Inspect UI Components</span>
            </DropdownMenuItem>

            <DropdownMenuSeparator />

            {isAuthenticated ? (
              <DropdownMenuItem
                onClick={() => void signOutUser()}
                className="cursor-pointer text-xs text-rose-400"
              >
                <LogOut className="size-3.5" aria-hidden="true" />
                <span>Sign Out</span>
              </DropdownMenuItem>
            ) : (
              <DropdownMenuItem
                onClick={() => void signInWithGoogle()}
                className="cursor-pointer text-xs text-teal-700 dark:text-teal-400"
              >
                <LogIn className="size-3.5" aria-hidden="true" />
                <span>Sign In with Google</span>
              </DropdownMenuItem>
            )}
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
    </header>
  );
}
