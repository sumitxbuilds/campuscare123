import { useState, type ReactNode } from 'react';
import { AnimatePresence, MotionConfig, motion } from 'framer-motion';
import { Sheet, SheetContent } from '@/components/ui/sheet';
import { TooltipProvider } from '@/components/ui/tooltip';
import { Sidebar } from '@/src/components/layout/Sidebar';
import { TopNavbar } from '@/src/components/layout/TopNavbar';
import type { NotificationItem } from '@/src/lib/campusCareApi';
import type { NavSectionId, WorkspaceRole } from '@/src/types/campuscare';
import { cn } from 'cn';

interface AppShellProps {
  activeSection: NavSectionId;
  onSelectSection: (section: NavSectionId) => void;
  onGoHome: () => void;
  globalSearch: string;
  onGlobalSearchChange: (value: string) => void;
  onOpenNewIntake: () => void;
  openIntakeCount: number;
  isDark: boolean;
  onToggleTheme: () => void;
  activeRole: WorkspaceRole;
  onChangeRole: (role: WorkspaceRole) => void;
  notifications: NotificationItem[];
  onMarkNotificationRead: (id: number | string) => void;
  onMarkAllNotificationsRead: () => void;
  onOpenIssueDetail: (issueCode: string) => void;
  children: ReactNode;
}

export function AppShell({
  activeSection,
  onSelectSection,
  onGoHome,
  globalSearch,
  onGlobalSearchChange,
  onOpenNewIntake,
  openIntakeCount,
  isDark,
  onToggleTheme,
  activeRole,
  onChangeRole,
  notifications,
  onMarkNotificationRead,
  onMarkAllNotificationsRead,
  onOpenIssueDetail,
  children,
}: AppShellProps) {
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);

  const handleMobileSelect = (section: NavSectionId) => {
    onSelectSection(section);
    setMobileOpen(false);
  };

  return (
    <TooltipProvider delay={150}>
      <div className="flex min-h-screen w-full bg-background text-foreground">
        {/* Desktop Collapsible Sidebar */}
        <aside
          className={cn(
            'hidden shrink-0 border-r border-sidebar-border bg-sidebar transition-[width] duration-200 ease-[cubic-bezier(0.16,1,0.3,1)] lg:sticky lg:top-0 lg:block lg:h-screen',
            sidebarCollapsed ? 'w-[72px]' : 'w-[256px]'
          )}
        >
          <Sidebar
            activeSection={activeSection}
            onSelectSection={onSelectSection}
            collapsed={sidebarCollapsed}
            onToggleCollapse={() => setSidebarCollapsed((prev) => !prev)}
            openIntakeCount={openIntakeCount}
          />
        </aside>

        {/* Mobile Drawer Sidebar */}
        <Sheet open={mobileOpen} onOpenChange={setMobileOpen}>
          <SheetContent
            side="left"
            showCloseButton={false}
            className="w-[268px] border-r border-sidebar-border bg-sidebar p-0"
          >
            <Sidebar
              activeSection={activeSection}
              onSelectSection={handleMobileSelect}
              collapsed={false}
              onToggleCollapse={() => setMobileOpen(false)}
              openIntakeCount={openIntakeCount}
              isMobile
            />
          </SheetContent>
        </Sheet>

        {/* Main Workspace Column */}
        <div
          data-page={activeSection}
          className="flex min-w-0 flex-1 flex-col bg-background text-foreground transition-colors duration-500 ease-[cubic-bezier(0.16,1,0.3,1)]"
        >
          <TopNavbar
            activeSection={activeSection}
            onSelectSection={onSelectSection}
            onOpenMobileMenu={() => setMobileOpen(true)}
            onToggleSidebar={() => setSidebarCollapsed((prev) => !prev)}
            onGoHome={onGoHome}
            globalSearch={globalSearch}
            onGlobalSearchChange={onGlobalSearchChange}
            onOpenNewIntake={onOpenNewIntake}
            isDark={isDark}
            onToggleTheme={onToggleTheme}
            activeRole={activeRole}
            onChangeRole={onChangeRole}
            notifications={notifications}
            onMarkNotificationRead={onMarkNotificationRead}
            onMarkAllNotificationsRead={onMarkAllNotificationsRead}
            onOpenIssueDetail={onOpenIssueDetail}
          />

          <main className="mx-auto w-full max-w-[1360px] flex-1 overflow-x-hidden px-4 py-6 sm:px-6 lg:px-8 lg:py-8">
            <MotionConfig reducedMotion="user">
              <AnimatePresence mode="wait" initial={false}>
                <motion.div
                  key={activeSection}
                  initial={{ opacity: 0, x: 22 }}
                  animate={{ opacity: 1, x: 0 }}
                  exit={{ opacity: 0, x: -16 }}
                  transition={{ duration: 0.24, ease: [0.16, 1, 0.3, 1] }}
                >
                  {children}
                </motion.div>
              </AnimatePresence>
            </MotionConfig>
          </main>
        </div>
      </div>
    </TooltipProvider>
  );
}
