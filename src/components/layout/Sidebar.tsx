import {
  BarChart3,
  Building2,
  ClipboardList,
  FilePlus2,
  FolderKanban,
  HeartHandshake,
  Layers,
  LayoutDashboard,
  PanelLeftClose,
  PanelLeftOpen,
  PlayCircle,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Separator } from '@/components/ui/separator';
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from '@/components/ui/tooltip';
import { NAVIGATION_ITEMS } from '@/src/data/campusCareData';
import type { NavSectionId } from '@/src/types/campuscare';
import { cn } from 'cn';

interface SidebarProps {
  activeSection: NavSectionId;
  onSelectSection: (section: NavSectionId) => void;
  collapsed: boolean;
  onToggleCollapse: () => void;
  openIntakeCount: number;
  isMobile?: boolean;
}

const SECTION_ICONS: Record<NavSectionId, typeof LayoutDashboard> = {
  overview: LayoutDashboard,
  issues: FolderKanban,
  report: FilePlus2,
  triage: ClipboardList,
  hubs: Building2,
  analytics: BarChart3,
  demo: PlayCircle,
  'design-system': Layers,
  'issue-detail': FolderKanban,
};

const GROUP_LABELS: Record<'operations' | 'resources' | 'system', string> = {
  operations: 'Operations',
  resources: 'Campus Network',
  system: 'Architecture',
};

export function Sidebar({
  activeSection,
  onSelectSection,
  collapsed,
  onToggleCollapse,
  openIntakeCount,
  isMobile = false,
}: SidebarProps) {
  const isCompact = collapsed && !isMobile;
  const groups: Array<'operations' | 'resources' | 'system'> = [
    'operations',
    'resources',
    'system',
  ];

  return (
    <div className="flex h-full flex-col bg-sidebar text-sidebar-foreground">
      {/* Brand Lockup */}
      <div
        className={cn(
          'flex h-16 shrink-0 items-center border-b border-sidebar-border transition-all duration-200',
          isCompact ? 'justify-center px-2' : 'justify-between px-4'
        )}
      >
        <button
          type="button"
          onClick={() => onSelectSection('overview')}
          className={cn(
            'group flex items-center gap-2.5 rounded-lg text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-400',
            isCompact && 'justify-center'
          )}
        >
          <div className="flex size-9 shrink-0 items-center justify-center rounded-lg border border-teal-400/30 bg-gradient-to-br from-teal-500/20 to-teal-600/10 text-teal-400 transition-transform duration-200 group-hover:scale-[1.03] group-hover:border-teal-400/50">
            <HeartHandshake className="size-4.5" aria-hidden="true" />
          </div>
          {!isCompact && (
            <span className="font-heading text-[15px] font-bold tracking-tight text-foreground whitespace-nowrap shrink-0">
              CampusCare <span className="text-teal-400">AI</span>
            </span>
          )}
        </button>

        {!isMobile && !isCompact && (
          <Tooltip>
            <TooltipTrigger
              render={
                <Button
                  type="button"
                  variant="ghost"
                  size="icon-sm"
                  onClick={onToggleCollapse}
                  aria-label="Collapse sidebar"
                  className="text-muted-foreground hover:bg-sidebar-accent hover:text-teal-300"
                />
              }
            >
              <PanelLeftClose className="size-4" aria-hidden="true" />
            </TooltipTrigger>
            <TooltipContent side="right">Collapse sidebar</TooltipContent>
          </Tooltip>
        )}
      </div>

      {/* Navigation Groups */}
      <nav
        aria-label="Primary navigation"
        className="flex-1 space-y-5 overflow-y-auto px-3 py-4"
      >
        {groups.map((groupKey) => {
          const items = NAVIGATION_ITEMS.filter(
            (item) => item.group === groupKey
          );

          return (
            <div key={groupKey} className="space-y-1">
              {!isCompact ? (
                <div className="px-2.5 pb-1 text-[11px] font-medium text-slate-500">
                  {GROUP_LABELS[groupKey]}
                </div>
              ) : (
                <Separator className="mx-auto my-2 w-6 bg-sidebar-border" />
              )}

              {items.map((item) => {
                const Icon = SECTION_ICONS[item.id];
                const isActive = activeSection === item.id;

                const buttonEl = (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => onSelectSection(item.id)}
                    aria-current={isActive ? 'page' : undefined}
                    className={cn(
                      'group relative flex w-full items-center rounded-lg text-sm font-medium transition-all duration-150 ease-[cubic-bezier(0.16,1,0.3,1)]',
                      'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-400',
                      isCompact
                        ? 'justify-center px-0 py-2.5'
                        : 'justify-between gap-2.5 px-3 py-2.5',
                      isActive
                        ? 'bg-teal-500/12 text-teal-700 dark:text-teal-300 ring-1 ring-teal-500/30 dark:ring-teal-500/25'
                        : 'text-muted-foreground hover:bg-muted/70 hover:text-foreground'
                    )}
                  >
                    <span className="flex min-w-0 items-center gap-2.5">
                      <Icon
                        className={cn(
                          'size-4 shrink-0 transition-colors duration-150',
                          isActive
                            ? 'text-teal-600 dark:text-teal-400'
                            : 'text-muted-foreground group-hover:text-teal-600 dark:group-hover:text-teal-300'
                        )}
                        aria-hidden="true"
                      />
                      {!isCompact && (
                        <span className="truncate whitespace-nowrap">
                          {item.label}
                        </span>
                      )}
                    </span>

                    {!isCompact &&
                      (item.id === 'issues' || item.id === 'triage') &&
                      openIntakeCount > 0 && (
                        <span className="font-mono text-[11px] font-medium text-teal-700 dark:text-teal-300 tabular-nums">
                          {openIntakeCount}
                        </span>
                      )}
                  </button>
                );

                if (isCompact) {
                  return (
                    <Tooltip key={item.id}>
                      <TooltipTrigger render={buttonEl} />
                      <TooltipContent side="right">
                        {item.label}
                      </TooltipContent>
                    </Tooltip>
                  );
                }

                return buttonEl;
              })}
            </div>
          );
        })}
      </nav>

      {/* Bottom Collapse / Coordinator Summary */}
      <div className="shrink-0 border-t border-sidebar-border p-3">
        {isCompact ? (
          <div className="flex justify-center">
            <Tooltip>
              <TooltipTrigger
                render={
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon-sm"
                    onClick={onToggleCollapse}
                    aria-label="Expand sidebar"
                    className="text-muted-foreground hover:bg-sidebar-accent hover:text-teal-600 dark:hover:text-teal-300"
                  />
                }
              >
                <PanelLeftOpen className="size-4" aria-hidden="true" />
              </TooltipTrigger>
              <TooltipContent side="right">Expand sidebar</TooltipContent>
            </Tooltip>
          </div>
        ) : (
          <div className="rounded-lg border border-border bg-muted/50 px-3 py-2.5">
            <div className="text-xs font-medium text-foreground">
              Fall Semester Desk
            </div>
            <div className="mt-0.5 text-[11px] text-muted-foreground tabular-nums">
              18 specialists on shift · 4 active hubs
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
