import {
  Bell,
  CheckCheck,
  CheckCircle2,
  ClipboardList,
  CopyCheck,
  RefreshCw,
  UserCheck,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import type { NotificationItem } from '@/src/lib/campusCareApi';
import { cn } from 'cn';

interface NotificationsMenuProps {
  notifications: NotificationItem[];
  onMarkRead: (id: number | string) => void;
  onMarkAllRead: () => void;
  onOpenIssue: (issueCode: string) => void;
}

const EVENT_META: Record<
  NotificationItem['eventType'],
  { label: string; icon: typeof Bell; toneClass: string }
> = {
  report_submitted: {
    label: 'Submitted',
    icon: ClipboardList,
    toneClass: 'text-sky-600 dark:text-sky-300 bg-sky-500/10 border-sky-500/30',
  },
  assigned: {
    label: 'Assigned',
    icon: UserCheck,
    toneClass:
      'text-teal-600 dark:text-teal-300 bg-teal-500/10 border-teal-500/30',
  },
  status_changed: {
    label: 'Status',
    icon: RefreshCw,
    toneClass:
      'text-amber-600 dark:text-amber-300 bg-amber-500/10 border-amber-500/30',
  },
  duplicate_detected: {
    label: 'Duplicate',
    icon: CopyCheck,
    toneClass:
      'text-rose-600 dark:text-rose-300 bg-rose-500/10 border-rose-500/30',
  },
  resolved: {
    label: 'Resolved',
    icon: CheckCircle2,
    toneClass:
      'text-emerald-600 dark:text-emerald-300 bg-emerald-500/10 border-emerald-500/30',
  },
};

function formatTimeAgo(iso: string): string {
  const ts = Date.parse(iso);
  if (Number.isNaN(ts)) return iso;
  const diffMin = Math.max(0, Math.round((Date.now() - ts) / 60000));
  if (diffMin < 1) return 'Just now';
  if (diffMin < 60) return `${diffMin}m ago`;
  const diffHr = Math.round(diffMin / 60);
  if (diffHr < 24) return `${diffHr}h ago`;
  return `${Math.round(diffHr / 24)}d ago`;
}

export function NotificationsMenu({
  notifications,
  onMarkRead,
  onMarkAllRead,
  onOpenIssue,
}: NotificationsMenuProps) {
  const unreadCount = notifications.filter((n) => !n.isRead).length;

  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        render={
          <button
            type="button"
            aria-label={`Notifications (${unreadCount} unread)`}
            className="relative flex size-9 items-center justify-center rounded-lg border border-border bg-background/60 text-muted-foreground transition-colors hover:border-teal-500/40 hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-400"
          />
        }
      >
        <Bell className="size-4" aria-hidden="true" />
        {unreadCount > 0 && (
          <span className="absolute -top-1 -right-1 flex min-w-[18px] items-center justify-center rounded-full bg-teal-500 px-1 py-0.5 font-mono text-[10px] font-semibold leading-none text-slate-950 tabular-nums">
            {unreadCount > 9 ? '9+' : unreadCount}
          </span>
        )}
      </DropdownMenuTrigger>

      <DropdownMenuContent
        align="end"
        sideOffset={8}
        className="w-[340px] border-border bg-popover p-0 sm:w-[380px]"
      >
        <div className="flex items-center justify-between border-b border-border px-4 py-3">
          <div>
            <h3 className="font-heading text-sm font-semibold text-foreground">
              In-App Notifications
            </h3>
            <p className="text-[11px] text-muted-foreground tabular-nums">
              {unreadCount} unread alert{unreadCount === 1 ? '' : 's'}
            </p>
          </div>
          {unreadCount > 0 && (
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={onMarkAllRead}
              className="h-7 gap-1 px-2 text-xs text-teal-600 hover:text-teal-500 dark:text-teal-300"
            >
              <CheckCheck className="size-3.5" aria-hidden="true" />
              Mark all read
            </Button>
          )}
        </div>

        <div className="max-h-[380px] divide-y divide-border overflow-y-auto">
          {notifications.length === 0 ? (
            <div className="px-4 py-8 text-center text-xs text-muted-foreground">
              No campus notifications yet. Alerts trigger on report submission,
              assignments, duplicate detection, status updates, and resolution.
            </div>
          ) : (
            notifications.map((item) => {
              const meta = EVENT_META[item.eventType] ?? EVENT_META.status_changed;
              const Icon = meta.icon;

              return (
                <button
                  key={String(item.id)}
                  type="button"
                  onClick={() => {
                    onMarkRead(item.id);
                    if (item.issueCode) {
                      onOpenIssue(item.issueCode);
                    }
                  }}
                  className={cn(
                    'flex w-full items-start gap-3 px-4 py-3 text-left transition-colors hover:bg-muted/40',
                    !item.isRead && 'bg-teal-500/[0.05]'
                  )}
                >
                  <div
                    className={cn(
                      'mt-0.5 flex size-7 shrink-0 items-center justify-center rounded-md border',
                      meta.toneClass
                    )}
                  >
                    <Icon className="size-3.5" aria-hidden="true" />
                  </div>

                  <div className="min-w-0 flex-1 space-y-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className="truncate text-xs font-semibold text-foreground">
                        {item.title}
                      </span>
                      <span className="shrink-0 font-mono text-[10px] text-muted-foreground tabular-nums">
                        {formatTimeAgo(item.createdAt)}
                      </span>
                    </div>
                    <p className="line-clamp-2 text-xs leading-relaxed text-muted-foreground">
                      {item.message}
                    </p>
                    <div className="flex items-center justify-between text-[11px] text-muted-foreground/85">
                      <span className="truncate">{item.actorName}</span>
                      {!item.isRead && (
                        <span className="font-medium text-teal-600 dark:text-teal-300">
                          Unread
                        </span>
                      )}
                    </div>
                  </div>
                </button>
              );
            })
          )}
        </div>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
