import { RotateCcw, Search } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { cn } from 'cn';

export interface FilterTabOption<T extends string> {
  value: T;
  label: string;
  count?: number;
}

interface FilterToolbarProps<T extends string> {
  searchQuery: string;
  onSearchChange: (value: string) => void;
  searchPlaceholder?: string;
  tabs?: FilterTabOption<T>[];
  activeTab?: T;
  onTabChange?: (value: T) => void;
  priorityFilter?: string;
  onPriorityChange?: (value: string) => void;
  onReset?: () => void;
  hasActiveFilters?: boolean;
}

export function FilterToolbar<T extends string>({
  searchQuery,
  onSearchChange,
  searchPlaceholder = 'Search by ID, zone, or summary...',
  tabs,
  activeTab,
  onTabChange,
  priorityFilter,
  onPriorityChange,
  onReset,
  hasActiveFilters,
}: FilterToolbarProps<T>) {
  return (
    <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
      {tabs && activeTab && onTabChange && (
        <div
          role="tablist"
          aria-label="Filter by status"
          className="inline-flex flex-wrap items-center gap-1 rounded-lg border border-border bg-muted/60 p-1"
        >
          {tabs.map((tab) => {
            const isActive = tab.value === activeTab;
            return (
              <button
                key={tab.value}
                type="button"
                role="tab"
                aria-selected={isActive}
                onClick={() => onTabChange(tab.value)}
                className={cn(
                  'inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium whitespace-nowrap shrink-0 transition-all duration-150',
                  'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-400',
                  isActive
                    ? 'bg-teal-500/15 text-teal-700 dark:text-teal-300 shadow-xs ring-1 ring-teal-500/30'
                    : 'text-muted-foreground hover:bg-secondary/60 hover:text-foreground'
                )}
              >
                <span>{tab.label}</span>
                {typeof tab.count === 'number' && (
                  <span
                    className={cn(
                      'tabular-nums text-[11px]',
                      isActive ? 'text-teal-800 dark:text-teal-200' : 'text-slate-500'
                    )}
                  >
                    {tab.count}
                  </span>
                )}
              </button>
            );
          })}
        </div>
      )}

      <div className="flex flex-wrap items-center gap-2.5">
        <div className="relative min-w-[220px] flex-1 sm:w-64 sm:flex-none">
          <Search
            className="pointer-events-none absolute top-1/2 left-3 size-3.5 -translate-y-1/2 text-muted-foreground"
            aria-hidden="true"
          />
          <Input
            type="search"
            value={searchQuery}
            onChange={(e) => onSearchChange(e.target.value)}
            placeholder={searchPlaceholder}
            className="h-9 border-border bg-background/70 pl-8.5 text-xs placeholder:text-slate-500 focus-visible:border-teal-400/60 focus-visible:ring-teal-400/25"
          />
        </div>

        {typeof priorityFilter === 'string' && onPriorityChange && (
          <Select
            value={priorityFilter}
            onValueChange={(val) => onPriorityChange(val ?? 'all')}
          >
            <SelectTrigger
              aria-label="Filter by priority"
              className="h-9 w-[148px] border-border bg-background/70 text-xs hover:border-teal-500/40"
            >
              <SelectValue placeholder="All priorities" />
            </SelectTrigger>
            <SelectContent className="border-border bg-popover">
              <SelectItem value="all">All priorities</SelectItem>
              <SelectItem value="urgent">Critical</SelectItem>
              <SelectItem value="high">High priority</SelectItem>
              <SelectItem value="standard">Medium</SelectItem>
              <SelectItem value="low">Low priority</SelectItem>
            </SelectContent>
          </Select>
        )}

        {hasActiveFilters && onReset && (
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={onReset}
            className="h-9 gap-1.5 text-xs text-muted-foreground hover:text-teal-700 dark:hover:text-teal-300"
          >
            <RotateCcw className="size-3.5" aria-hidden="true" />
            <span>Reset</span>
          </Button>
        )}
      </div>
    </div>
  );
}
