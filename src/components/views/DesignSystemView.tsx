import { useState } from 'react';
import {
  Activity,
  Check,
  Copy,
  Layers,
  Plus,
  Search,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { DataCard } from '@/src/components/shared/DataCard';
import { EmptyState } from '@/src/components/shared/EmptyState';
import { PageHeader } from '@/src/components/shared/PageHeader';
import { StatCard } from '@/src/components/shared/StatCard';
import {
  PriorityIndicator,
  StatusIndicator,
} from '@/src/components/shared/StatusIndicator';

const COLOR_TOKENS = [
  {
    name: 'Smoked Obsidian',
    token: '--background (Overview)',
    hex: '#0D0D0F',
    usage: 'Overview & base non-navy dark canvas',
  },
  {
    name: 'Deep Moss-Pine',
    token: '--background (Issues)',
    hex: '#0B120F',
    usage: 'Issue Management & directory background',
  },
  {
    name: 'Roasted Espresso',
    token: '--background (Details)',
    hex: '#130F0C',
    usage: 'Issue Detail & warm inspection background',
  },
  {
    name: 'Primary Teal',
    token: '--primary',
    hex: '#14B8A6',
    usage: 'Primary CTAs, active indicators, focus rings',
  },
  {
    name: 'Bright Teal Accent',
    token: '--ring',
    hex: '#2DD4BF',
    usage: 'Hover highlights, tabular IDs, data bars',
  },
];

export function DesignSystemView() {
  const [copiedHex, setCopiedHex] = useState<string | null>(null);
  const [sampleTab, setSampleTab] = useState('buttons');
  const [sampleInput, setSampleInput] = useState('');

  const handleCopyHex = (hex: string) => {
    navigator.clipboard?.writeText(hex);
    setCopiedHex(hex);
    window.setTimeout(() => setCopiedHex(null), 1500);
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="CampusCare UI Design System"
        description="Per-page obsidian, moss-pine, espresso, mineral jade, and teal token architecture with reusable shadcn/ui components."
        metadata={[
          'React 19',
          'TypeScript',
          'Tailwind CSS v4',
          'shadcn/ui + Lucide',
        ]}
      />

      {/* Color Palette Tokens */}
      <DataCard
        title="Per-Page Background & Teal Tokens"
        subtitle="Click any swatch to copy its hex token value"
      >
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-5">
          {COLOR_TOKENS.map((swatch) => {
            const isCopied = copiedHex === swatch.hex;
            return (
              <button
                key={swatch.token}
                type="button"
                onClick={() => handleCopyHex(swatch.hex)}
                className="group flex flex-col overflow-hidden rounded-xl border border-border bg-background/60 text-left transition-all duration-200 hover:border-teal-500/45 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-400"
              >
                <div
                  className="flex h-20 w-full items-end justify-end border-b border-border p-2.5"
                  style={{ backgroundColor: swatch.hex }}
                >
                  <span className="inline-flex items-center gap-1 rounded bg-black/50 px-1.5 py-0.5 font-mono text-[11px] text-white backdrop-blur-xs">
                    {isCopied ? (
                      <>
                        <Check className="size-3 text-teal-300" />
                        <span>Copied</span>
                      </>
                    ) : (
                      <>
                        <Copy className="size-3 opacity-75" />
                        <span>{swatch.hex}</span>
                      </>
                    )}
                  </span>
                </div>
                <div className="space-y-1 p-3.5">
                  <div className="text-sm font-medium text-foreground">
                    {swatch.name}
                  </div>
                  <div className="font-mono text-[11px] text-teal-400">
                    {swatch.token}
                  </div>
                  <p className="text-xs text-muted-foreground leading-snug">
                    {swatch.usage}
                  </p>
                </div>
              </button>
            );
          })}
        </div>
      </DataCard>

      {/* Interactive Component Primitives */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <div className="lg:col-span-7">
          <DataCard
            title="Interactive Component Kit"
            subtitle="Shared button variants, tabs, inputs, and accessible status indicators"
          >
            <Tabs value={sampleTab} onValueChange={setSampleTab}>
              <TabsList className="mb-4 border border-border bg-muted/60">
                <TabsTrigger value="buttons">Buttons &amp; Inputs</TabsTrigger>
                <TabsTrigger value="statuses">Status Tokens</TabsTrigger>
                <TabsTrigger value="typography">Type Scale</TabsTrigger>
              </TabsList>

              <TabsContent value="buttons" className="space-y-5">
                <div className="flex flex-wrap items-center gap-2.5">
                  <Button className="gap-1.5 bg-teal-500 font-semibold text-slate-950 hover:bg-teal-400">
                    <Plus className="size-4" aria-hidden="true" />
                    <span>Primary Teal</span>
                  </Button>
                  <Button
                    variant="outline"
                    className="border-border hover:border-teal-500/40 hover:bg-teal-500/10 hover:text-teal-200"
                  >
                    Secondary Outline
                  </Button>
                  <Button variant="secondary">Elevated Graphite</Button>
                  <Button
                    variant="ghost"
                    className="hover:bg-teal-500/10 hover:text-teal-300"
                  >
                    Ghost Action
                  </Button>
                  <Button variant="destructive">Escalate Alert</Button>
                </div>

                <div className="relative max-w-sm">
                  <Search
                    className="pointer-events-none absolute top-1/2 left-3 size-3.5 -translate-y-1/2 text-muted-foreground"
                    aria-hidden="true"
                  />
                  <Input
                    value={sampleInput}
                    onChange={(e) => setSampleInput(e.target.value)}
                    placeholder="Interactive search input preview..."
                    className="border-border bg-background/70 pl-9 text-sm focus-visible:border-teal-400 focus-visible:ring-teal-400/25"
                  />
                </div>
              </TabsContent>

              <TabsContent value="statuses" className="space-y-4">
                <div className="flex flex-wrap items-center gap-3">
                  <StatusIndicator status="reported" />
                  <StatusIndicator status="verified" />
                  <StatusIndicator status="assigned" />
                  <StatusIndicator status="in-progress" />
                  <StatusIndicator status="resolved" />
                </div>
                <div className="flex flex-wrap items-center gap-5 border-t border-border pt-4">
                  <PriorityIndicator priority="urgent" />
                  <PriorityIndicator priority="high" />
                  <PriorityIndicator priority="standard" />
                  <PriorityIndicator priority="low" />
                </div>
              </TabsContent>

              <TabsContent value="typography" className="space-y-3">
                <div className="rounded-lg border border-border bg-background/50 p-4 space-y-2">
                  <div className="font-heading text-2xl font-semibold tracking-tight text-foreground">
                    Plus Jakarta Sans — Display Heading
                  </div>
                  <div className="text-sm text-muted-foreground">
                    DM Sans — Clean body copy tuned for dark-mode legibility and rapid scanning.
                  </div>
                  <div className="font-mono text-xs text-teal-300 tabular-nums">
                    JetBrains Mono — CC-2841 · 09:42 AM · 99.4% SLA
                  </div>
                </div>
              </TabsContent>
            </Tabs>
          </DataCard>
        </div>

        <div className="space-y-4 lg:col-span-5">
          <StatCard
            label="Reusable StatCard Primitive"
            value="98.2%"
            delta="+1.4%"
            trend="up"
            context="Consistent single-elevation card with tabular numerals"
            icon={Activity}
          />
          <EmptyState
            icon={Layers}
            title="Reusable EmptyState Component"
            description="Provides clear guidance and a direct recovery CTA whenever filtered views return zero items."
            actionLabel="Sample Action"
            onAction={() => setSampleTab('statuses')}
          />
        </div>
      </div>

      <DataCard
        title="Project Architecture Summary"
        subtitle="Modular folder structure ready for feature expansion"
      >
        <div className="grid grid-cols-1 gap-4 text-xs sm:grid-cols-2 lg:grid-cols-4">
          <div className="rounded-lg border border-border bg-background/50 p-3.5">
            <div className="font-mono font-medium text-teal-300">
              components/ui/
            </div>
            <p className="mt-1 text-muted-foreground">
              shadcn/ui primitives styled with per-page carbon, mineral, &amp; teal CSS variables.
            </p>
          </div>
          <div className="rounded-lg border border-border bg-background/50 p-3.5">
            <div className="font-mono font-medium text-teal-300">
              src/components/layout/
            </div>
            <p className="mt-1 text-muted-foreground">
              Responsive AppShell, collapsible Sidebar, mobile Sheet, and TopNavbar.
            </p>
          </div>
          <div className="rounded-lg border border-border bg-background/50 p-3.5">
            <div className="font-mono font-medium text-teal-300">
              src/components/shared/
            </div>
            <p className="mt-1 text-muted-foreground">
              StatCard, DataCard, PageHeader, FilterToolbar, StatusIndicator, Modals.
            </p>
          </div>
          <div className="rounded-lg border border-border bg-background/50 p-3.5">
            <div className="font-mono font-medium text-teal-300">
              src/components/views/
            </div>
            <p className="mt-1 text-muted-foreground">
              Modular feature workspaces cleanly separated from shell navigation.
            </p>
          </div>
        </div>
      </DataCard>
    </div>
  );
}
