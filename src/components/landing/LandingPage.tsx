import { useState } from 'react';
import { motion, MotionConfig } from 'motion/react';
import {
  ArrowRight,
  Building2,
  CheckCircle2,
  ClipboardCheck,
  Cpu,
  FileWarning,
  Layers,
  MapPin,
  PlayCircle,
  Route,
  ShieldCheck,
  Thermometer,
  Wrench,
  Zap,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { LandingNavbar } from '@/src/components/landing/LandingNavbar';
import type { CareCase, SupportCategory } from '@/src/types/campuscare';
import { cn } from 'cn';

interface LandingPageProps {
  onReportIssue: () => void;
  onExploreDashboard: () => void;
  onLaunchDemo?: () => void;
  onDispatchSampleCase: (newCase: CareCase) => void;
  totalCasesCount: number;
}

const FEATURE_PREVIEW_CATEGORIES: Array<{
  category: SupportCategory;
  sampleLocation: string;
  sampleNote: string;
  targetTeam: string;
  sla: string;
}> = [
  {
    category: 'Facilities & HVAC',
    sampleLocation: 'Turing Hall · Lab 302',
    sampleNote: 'Airflow drop detected near clean-bench fume hood return.',
    targetTeam: 'Facilities Dispatch · Crew B',
    sla: '12 min dispatch',
  },
  {
    category: 'Campus Lighting & Access',
    sampleLocation: 'North Quad · Pathway East',
    sampleNote: 'Two bollard path fixtures dark near accessible ramp.',
    targetTeam: 'Campus Safety & Access Team',
    sla: '8 min dispatch',
  },
  {
    category: 'Mental Health',
    sampleLocation: 'Memorial Union · Suite 210',
    sampleNote: 'Same-day counselor check-in requested for academic burnout.',
    targetTeam: 'Dr. Maya Lin · Wellness Desk',
    sla: '6 min triage',
  },
];

const HOW_IT_WORKS_STEPS = [
  {
    step: '01',
    title: 'Submit Report',
    description:
      'Students or staff log a facility defect, safety hazard, or wellness intake from mobile or desktop in under 30 seconds with building context.',
    outcome: 'Structured location and category capture',
    icon: FileWarning,
  },
  {
    step: '02',
    title: 'Automated Triage',
    description:
      'CampusCare AI classifies severity, correlates duplicate building reports, and routes the ticket directly to the right on-shift specialist or crew.',
    outcome: 'Zero manual inbox forwarding delays',
    icon: Route,
  },
  {
    step: '03',
    title: 'Verified Resolution',
    description:
      'Coordinators track response SLAs in real time while reporters receive status updates until the repair or appointment is verified complete.',
    outcome: 'Closed-loop accountability across campus',
    icon: ClipboardCheck,
  },
];

interface MaintenanceSignal {
  id: string;
  building: string;
  system: string;
  anomaly: string;
  predictedWindow: string;
  recommendedAction: string;
  crew: string;
  category: SupportCategory;
  icon: typeof Thermometer;
}

const MAINTENANCE_SIGNALS: MaintenanceSignal[] = [
  {
    id: 'SIG-401',
    building: 'Turing Hall · East Wing',
    system: 'HVAC Chiller Loop 4A',
    anomaly: 'Supply temperature drift (+3.4°C above lab setpoint)',
    predictedWindow: '18 hours before lab comfort threshold breach',
    recommendedAction: 'Inspect variable-air-volume damper actuator and purge air pocket.',
    crew: 'Mechanical Crew B',
    category: 'Facilities & HVAC',
    icon: Thermometer,
  },
  {
    id: 'SIG-402',
    building: 'Memorial Union · Core',
    system: 'Accessible Elevator Drive #2',
    anomaly: 'Door-cycle torque variance exceeding baseline by 19%',
    predictedWindow: '36 hours before fault-lockout risk',
    recommendedAction: 'Schedule off-peak track calibration and optical sensor cleaning.',
    crew: 'Campus Access Technicians',
    category: 'Campus Lighting & Access',
    icon: Wrench,
  },
  {
    id: 'SIG-403',
    building: 'North Quad · Exterior Grid',
    system: 'Pathway Lighting Circuit West',
    anomaly: 'Photocell relay voltage sag detected at dusk handoff',
    predictedWindow: 'Tonight at 18:15 local sunset',
    recommendedAction: 'Replace solid-state relay module prior to evening foot traffic.',
    crew: 'Electrical Operations Unit',
    category: 'Campus Lighting & Access',
    icon: Zap,
  },
];

const DEMO_STATISTICS = [
  {
    value: '8.4 min',
    label: 'Median First-Response Time',
    detail: 'Fall semester triage benchmark across wellness and facility desks',
  },
  {
    value: '42%',
    label: 'Faster Work-Order Dispatch',
    detail: 'Measured reduction in handoff latency across 14 campus buildings',
  },
  {
    value: '96.4%',
    label: 'Same-Day Triage Accuracy',
    detail: '7-day rolling routing match rate without manual reassignment',
  },
  {
    value: '4 Hubs',
    label: 'Unified Care & Facility Grid',
    detail: 'Coordinating 18 on-shift specialists and maintenance crews',
  },
];

const TRANSITION_CURVE = [0.16, 1, 0.3, 1] as const;

export function LandingPage({
  onReportIssue,
  onExploreDashboard,
  onLaunchDemo,
  onDispatchSampleCase,
  totalCasesCount,
}: LandingPageProps) {
  const [heroImgFailed, setHeroImgFailed] = useState(false);
  const [facilityImgFailed, setFacilityImgFailed] = useState(false);
  const [previewIndex, setPreviewIndex] = useState(0);
  const [selectedSignalId, setSelectedSignalId] = useState(
    MAINTENANCE_SIGNALS[0].id
  );
  const [dispatchedSignals, setDispatchedSignals] = useState<string[]>([]);

  const activePreview = FEATURE_PREVIEW_CATEGORIES[previewIndex];
  const activeSignal =
    MAINTENANCE_SIGNALS.find((s) => s.id === selectedSignalId) ??
    MAINTENANCE_SIGNALS[0];

  const handleDispatchSignal = (signal: MaintenanceSignal) => {
    if (dispatchedSignals.includes(signal.id)) {
      onExploreDashboard();
      return;
    }

    const title = `Sensor · ${signal.system}`;
    const summaryText = `${signal.anomaly}. Recommended action: ${signal.recommendedAction}`;
    const newCase: CareCase = {
      id: `CC-${Math.floor(2900 + Math.random() * 90)}`,
      title,
      description: summaryText,
      studentAlias: title,
      studentYear: 'Predictive Maintenance Alert',
      reporter: 'Campus Telemetry Sensor',
      campusZone: signal.building,
      locationDetail: signal.system,
      category: signal.category,
      priority: 'high',
      status: 'reported',
      assignedStaff: 'Unassigned',
      assignedSpecialist: signal.crew,
      summary: summaryText,
      submittedAt: 'Just now',
      dayOfWeek: 'Sun',
      ageHours: 0,
      responseMinutes: 5,
      images: [],
      resolutionImages: [],
      progressNotes: [],
      statusTimeline: [
        {
          status: 'reported',
          label: 'Reported',
          timestamp: 'Just now',
          actor: 'Campus Telemetry Sensor',
          actorRole: 'System',
          note: 'Automated anomaly dispatched from landing preview.',
        },
      ],
      timestamps: {
        reportedAt: 'Just now',
        updatedAt: 'Just now',
      },
    };

    onDispatchSampleCase(newCase);
    setDispatchedSignals((prev) => [...prev, signal.id]);
  };

  return (
    <MotionConfig reducedMotion="user">
      <div id="top" className="min-h-screen bg-background text-foreground">
        <LandingNavbar onExploreDashboard={onExploreDashboard} />

        {/* Hero Section */}
        <section
          data-page="overview"
          className="relative overflow-hidden border-b border-border bg-background"
        >
          <div className="mx-auto grid max-w-7xl grid-cols-1 items-stretch gap-10 px-4 py-14 sm:px-6 lg:grid-cols-12 lg:gap-12 lg:px-8 lg:py-20">
            <motion.div
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.25, ease: TRANSITION_CURVE }}
              className="flex flex-col justify-center space-y-6 lg:col-span-6"
            >
              <div className="flex flex-wrap items-center gap-2 text-xs font-medium text-teal-700 dark:text-teal-400">
                <span>Campus Operations &amp; Wellness Platform</span>
                <span aria-hidden="true" className="text-slate-600">
                  ·
                </span>
                <span className="font-mono text-muted-foreground tabular-nums">
                  {totalCasesCount} Active Queue Records
                </span>
              </div>

              <h1 className="font-heading text-[clamp(2.25rem,4.2vw,3.75rem)] font-bold leading-[1.08] tracking-tight text-foreground text-balance">
                A Smarter Campus Starts with Every Report.
              </h1>

              <p className="max-w-xl text-base leading-relaxed text-muted-foreground sm:text-[17px]">
                CampusCare AI unifies student incident reporting, automated
                priority triage, and predictive facility maintenance in one
                high-visibility operations platform built for modern university
                teams.
              </p>

              <div className="flex flex-wrap items-center gap-3 pt-1">
                <Button
                  type="button"
                  size="lg"
                  onClick={onReportIssue}
                  className="h-11 gap-2 bg-teal-500 px-5 text-sm font-semibold text-slate-950 transition-all duration-150 hover:bg-teal-400 whitespace-nowrap shrink-0"
                >
                  <span>Report an Issue</span>
                  <ArrowRight className="size-4" aria-hidden="true" />
                </Button>

                <Button
                  type="button"
                  variant="outline"
                  size="lg"
                  onClick={onExploreDashboard}
                  className="h-11 gap-2 border-border bg-card px-5 text-sm font-medium text-foreground transition-colors duration-150 hover:border-teal-500/45 hover:bg-secondary hover:text-teal-700 dark:hover:text-teal-300 whitespace-nowrap shrink-0"
                >
                  <span>Explore Dashboard</span>
                </Button>

                {onLaunchDemo && (
                  <Button
                    type="button"
                    variant="outline"
                    size="lg"
                    onClick={onLaunchDemo}
                    className="h-11 gap-2 border-teal-500/40 bg-teal-500/10 px-5 text-sm font-medium text-teal-700 dark:text-teal-300 transition-colors duration-150 hover:border-teal-400 hover:bg-teal-500/20 whitespace-nowrap shrink-0"
                  >
                    <PlayCircle className="size-4" aria-hidden="true" />
                    <span>Launch Interactive Demo</span>
                  </Button>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-x-6 gap-y-2 border-t border-border pt-5 text-xs text-muted-foreground">
                <span className="inline-flex items-center gap-2">
                  <ShieldCheck
                    className="size-4 text-teal-400"
                    aria-hidden="true"
                  />
                  <span>Anonymized Student Intake</span>
                </span>
                <span className="inline-flex items-center gap-2">
                  <Cpu className="size-4 text-teal-400" aria-hidden="true" />
                  <span>Automated Zone Routing</span>
                </span>
                <span className="inline-flex items-center gap-2">
                  <Building2
                    className="size-4 text-teal-400"
                    aria-hidden="true"
                  />
                  <span>14 Connected Buildings</span>
                </span>
              </div>
            </motion.div>

            {/* Right Visual Carrier */}
            <motion.div
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.3, delay: 0.05, ease: TRANSITION_CURVE }}
              className="lg:col-span-6"
            >
              <div className="relative h-full min-h-[300px] overflow-hidden rounded-2xl border border-border bg-card lg:min-h-[430px]">
                {!heroImgFailed ? (
                  <img
                    src="/src/assets/images/hero_campus_twilight_1796713928389.jpg"
                    alt="Modern university campus quad illuminated at twilight"
                    referrerPolicy="no-referrer"
                    onError={() => setHeroImgFailed(true)}
                    className="h-full w-full object-cover"
                  />
                ) : (
                  <div className="flex h-full min-h-[320px] flex-col items-center justify-center bg-gradient-to-br from-[#151518] via-[#191d1b] to-[#0f1d1b] p-8 text-center">
                    <Building2
                      className="mb-3 size-10 text-teal-400"
                      aria-hidden="true"
                    />
                    <div className="font-heading text-lg font-semibold text-foreground">
                      University Innovation Quad
                    </div>
                    <p className="mt-1 text-xs text-muted-foreground">
                      Connected campus hubs &amp; facility telemetry grid
                    </p>
                  </div>
                )}

                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#0d0d0f]/85 via-[#0d0d0f]/20 to-transparent"
                />

                <div className="absolute right-4 bottom-4 left-4 flex flex-wrap items-end justify-between gap-3 rounded-xl border border-white/10 bg-[#0d0d0f]/80 px-4 py-3 backdrop-blur-md">
                  <div>
                    <div className="text-[11px] font-medium text-teal-300">
                      Live Campus Coordination Grid
                    </div>
                    <div className="mt-0.5 font-heading text-sm font-semibold text-white">
                      Memorial Union · Turing Hall · North Quad
                    </div>
                  </div>
                  <div className="font-mono text-xs text-zinc-300 tabular-nums">
                    4 Hubs Active · 8.4m Avg Response
                  </div>
                </div>
              </div>
            </motion.div>
          </div>
        </section>

        {/* Features Section — Asymmetric Bento Grid */}
        <section
          id="features"
          data-page="issues"
          className="border-b border-border bg-background py-16 lg:py-24"
        >
          <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
            <div className="max-w-2xl space-y-3">
              <p className="text-xs font-medium text-teal-400">
                Core Capabilities
              </p>
              <h2 className="font-heading text-2xl font-semibold tracking-tight text-foreground sm:text-3xl text-balance">
                Built for rapid student reporting and zero-friction operations.
              </h2>
              <p className="text-sm leading-relaxed text-muted-foreground sm:text-base">
                Replace fragmented email threads and paper work orders with a
                single structured intake pipeline shared by campus care
                specialists and facilities engineers.
              </p>
            </div>

            <div className="mt-10 grid grid-cols-1 gap-5 lg:grid-cols-3">
              {/* Feature 01 (col-span-2) with live interactive routing preview */}
              <motion.article
                initial={{ opacity: 0, y: 12 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true, amount: 0.2 }}
                transition={{ duration: 0.22, ease: TRANSITION_CURVE }}
                className="flex flex-col justify-between gap-6 rounded-xl border border-border bg-card p-6 transition-colors duration-200 hover:border-teal-500/40 lg:col-span-2"
              >
                <div className="space-y-2">
                  <div className="font-mono text-xs font-medium text-teal-400">
                    01. Frictionless Incident Capture
                  </div>
                  <h3 className="font-heading text-xl font-semibold text-foreground">
                    Structured reporting across facilities and student care
                  </h3>
                  <p className="max-w-xl text-sm leading-relaxed text-muted-foreground">
                    Students select a building zone and issue type in seconds.
                    Preview how CampusCare AI automatically assigns the
                    responding team and SLA window:
                  </p>
                </div>

                <div className="space-y-4">
                  <div className="flex flex-wrap gap-1.5">
                    {FEATURE_PREVIEW_CATEGORIES.map((item, idx) => {
                      const active = idx === previewIndex;
                      return (
                        <button
                          key={item.category}
                          type="button"
                          onClick={() => setPreviewIndex(idx)}
                          className={cn(
                            'rounded-lg border px-3 py-1.5 text-xs font-medium transition-all duration-150 whitespace-nowrap shrink-0',
                            active
                              ? 'border-teal-500/40 bg-teal-500/15 text-teal-700 dark:text-teal-300'
                              : 'border-border bg-background/60 text-muted-foreground hover:text-foreground'
                          )}
                        >
                          {item.category}
                        </button>
                      );
                    })}
                  </div>

                  <div className="grid grid-cols-1 gap-3 rounded-lg border border-border bg-background/60 p-4 sm:grid-cols-3">
                    <div>
                      <div className="text-[11px] text-muted-foreground">
                        Reported Zone
                      </div>
                      <div className="mt-0.5 text-xs font-medium text-foreground">
                        {activePreview.sampleLocation}
                      </div>
                    </div>
                    <div>
                      <div className="text-[11px] text-muted-foreground">
                        Auto-Routed Team
                      </div>
                      <div className="mt-0.5 text-xs font-medium text-teal-700 dark:text-teal-300">
                        {activePreview.targetTeam}
                      </div>
                    </div>
                    <div>
                      <div className="text-[11px] text-muted-foreground">
                        Response Target
                      </div>
                      <div className="mt-0.5 font-mono text-xs font-medium text-foreground tabular-nums">
                        {activePreview.sla}
                      </div>
                    </div>
                    <div className="border-t border-border pt-2.5 text-xs text-foreground/85 sm:col-span-3">
                      {activePreview.sampleNote}
                    </div>
                  </div>
                </div>
              </motion.article>

              {/* Feature 02 (col-span-1) */}
              <motion.article
                initial={{ opacity: 0, y: 12 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true, amount: 0.2 }}
                transition={{ duration: 0.22, delay: 0.05, ease: TRANSITION_CURVE }}
                className="flex flex-col justify-between gap-6 rounded-xl border border-border bg-card p-6 transition-colors duration-200 hover:border-teal-500/40"
              >
                <div className="space-y-3">
                  <div className="flex size-10 items-center justify-center rounded-lg border border-teal-500/25 bg-teal-500/10 text-teal-400">
                    <Route className="size-5" aria-hidden="true" />
                  </div>
                  <div className="font-mono text-xs font-medium text-teal-400">
                    02. Priority Classification
                  </div>
                  <h3 className="font-heading text-lg font-semibold text-foreground">
                    Instant severity scoring without bottlenecks
                  </h3>
                  <p className="text-sm leading-relaxed text-muted-foreground">
                    Urgent safety, accessibility, or medical triage cases surface
                    at the top of the coordinator ledger with clear SLA timers.
                  </p>
                </div>
                <div className="border-t border-border pt-3 font-mono text-xs text-muted-foreground tabular-nums">
                  4 priority tiers · Real-time SLA tracking
                </div>
              </motion.article>

              {/* Feature 03 (col-span-1) */}
              <motion.article
                initial={{ opacity: 0, y: 12 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true, amount: 0.2 }}
                transition={{ duration: 0.22, ease: TRANSITION_CURVE }}
                className="flex flex-col justify-between gap-6 rounded-xl border border-border bg-card p-6 transition-colors duration-200 hover:border-teal-500/40"
              >
                <div className="space-y-3">
                  <div className="flex size-10 items-center justify-center rounded-lg border border-teal-500/25 bg-teal-500/10 text-teal-400">
                    <MapPin className="size-5" aria-hidden="true" />
                  </div>
                  <div className="font-mono text-xs font-medium text-teal-400">
                    03. Campus Hub Capacity
                  </div>
                  <h3 className="font-heading text-lg font-semibold text-foreground">
                    Live specialist availability by building
                  </h3>
                  <p className="text-sm leading-relaxed text-muted-foreground">
                    Balance walk-in demand across Student Union, North Quad,
                    Engineering Commons, and South Pavilion after-hours units.
                  </p>
                </div>
                <div className="border-t border-border pt-3 font-mono text-xs text-muted-foreground tabular-nums">
                  66 daily slots · Shift-aware routing
                </div>
              </motion.article>

              {/* Feature 04 (col-span-2) */}
              <motion.article
                initial={{ opacity: 0, y: 12 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true, amount: 0.2 }}
                transition={{ duration: 0.22, delay: 0.05, ease: TRANSITION_CURVE }}
                className="flex flex-col justify-between gap-6 rounded-xl border border-border bg-card p-6 transition-colors duration-200 hover:border-teal-500/40 lg:col-span-2"
              >
                <div className="grid grid-cols-1 gap-6 md:grid-cols-2 md:items-center">
                  <div className="space-y-3">
                    <div className="flex size-10 items-center justify-center rounded-lg border border-teal-500/25 bg-teal-500/10 text-teal-400">
                      <Layers className="size-5" aria-hidden="true" />
                    </div>
                    <div className="font-mono text-xs font-medium text-teal-400">
                      04. Closed-Loop Resolution
                    </div>
                    <h3 className="font-heading text-xl font-semibold text-foreground">
                      Transparent status from report to verified fix
                    </h3>
                    <p className="text-sm leading-relaxed text-muted-foreground">
                      Every ticket moves cleanly through Awaiting Triage, In
                      Review, Scheduled, and Resolved with timestamped handoffs
                      visible in the Command Center.
                    </p>
                  </div>

                  <div className="space-y-2.5 rounded-xl border border-border bg-background/60 p-4">
                    {[
                      {
                        stage: 'Awaiting Triage',
                        detail: 'Intake validated & zone assigned',
                        tone: 'text-amber-700 dark:text-amber-300',
                      },
                      {
                        stage: 'In Review',
                        detail: 'Specialist or engineer inspecting site',
                        tone: 'text-sky-700 dark:text-sky-300',
                      },
                      {
                        stage: 'Scheduled',
                        detail: 'Repair window or session confirmed',
                        tone: 'text-teal-700 dark:text-teal-300',
                      },
                      {
                        stage: 'Resolved',
                        detail: 'Completion verified & logged',
                        tone: 'text-emerald-700 dark:text-emerald-300',
                      },
                    ].map((row, idx) => (
                      <div
                        key={row.stage}
                        className="flex items-center justify-between gap-3 border-b border-border/70 pb-2 last:border-b-0 last:pb-0 text-xs"
                      >
                        <span className={cn('font-medium', row.tone)}>
                          0{idx + 1}. {row.stage}
                        </span>
                        <span className="text-muted-foreground text-right">
                          {row.detail}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              </motion.article>
            </div>
          </div>
        </section>

        {/* How It Works Section */}
        <section
          id="how-it-works"
          data-page="issue-detail"
          className="border-b border-border bg-background py-16 lg:py-24"
        >
          <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
            <div className="flex flex-col justify-between gap-4 md:flex-row md:items-end">
              <div className="max-w-2xl space-y-3">
                <p className="text-xs font-medium text-teal-400">
                  How It Works
                </p>
                <h2 className="font-heading text-2xl font-semibold tracking-tight text-foreground sm:text-3xl text-balance">
                  Three clear steps from campus observation to resolution.
                </h2>
              </div>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={onReportIssue}
                className="h-9 self-start border-border bg-card text-xs hover:border-teal-500/45 hover:text-teal-700 dark:hover:text-teal-300 md:self-auto"
              >
                Try Reporting Flow
              </Button>
            </div>

            <div className="mt-10 grid grid-cols-1 gap-6 md:grid-cols-3">
              {HOW_IT_WORKS_STEPS.map((item, idx) => {
                const Icon = item.icon;
                return (
                  <motion.div
                    key={item.step}
                    initial={{ opacity: 0, y: 12 }}
                    whileInView={{ opacity: 1, y: 0 }}
                    viewport={{ once: true, amount: 0.25 }}
                    transition={{
                      duration: 0.22,
                      delay: idx * 0.06,
                      ease: TRANSITION_CURVE,
                    }}
                    className="flex flex-col justify-between gap-5 rounded-xl border border-border bg-card p-6 transition-colors duration-200 hover:border-teal-500/40"
                  >
                    <div className="space-y-4">
                      <div className="flex items-center justify-between">
                        <span className="font-mono text-sm font-semibold text-teal-700 dark:text-teal-400 tabular-nums">
                          Step {item.step}
                        </span>
                        <div className="flex size-9 items-center justify-center rounded-lg border border-teal-500/20 bg-teal-500/10 text-teal-600 dark:text-teal-400">
                          <Icon className="size-4.5" aria-hidden="true" />
                        </div>
                      </div>

                      <h3 className="font-heading text-lg font-semibold text-foreground">
                        {item.title}
                      </h3>
                      <p className="text-sm leading-relaxed text-muted-foreground">
                        {item.description}
                      </p>
                    </div>

                    <div className="border-t border-border pt-3.5 text-xs font-medium text-teal-700 dark:text-teal-300">
                      {item.outcome}
                    </div>
                  </motion.div>
                );
              })}
            </div>
          </div>
        </section>

        {/* AI Maintenance Section */}
        <section
          id="ai-maintenance"
          data-page="report"
          className="border-b border-border bg-background py-16 lg:py-24"
        >
          <div className="mx-auto grid max-w-7xl grid-cols-1 items-stretch gap-8 px-4 sm:px-6 lg:grid-cols-12 lg:gap-10 lg:px-8">
            <div className="flex flex-col justify-between gap-6 lg:col-span-6">
              <div className="space-y-3">
                <p className="text-xs font-medium text-teal-400">
                  AI Predictive Maintenance
                </p>
                <h2 className="font-heading text-2xl font-semibold tracking-tight text-foreground sm:text-3xl text-balance">
                  Catch building faults before classes or labs are disrupted.
                </h2>
                <p className="text-sm leading-relaxed text-muted-foreground sm:text-base">
                  CampusCare AI correlates student facility reports with
                  building sensor trends to surface HVAC drift, elevator wear,
                  and lighting outages ahead of failure. Select an active signal
                  to inspect its dispatch plan:
                </p>
              </div>

              <div className="space-y-3">
                {MAINTENANCE_SIGNALS.map((signal) => {
                  const Icon = signal.icon;
                  const isSelected = signal.id === activeSignal.id;
                  const isDispatched = dispatchedSignals.includes(signal.id);

                  return (
                    <button
                      key={signal.id}
                      type="button"
                      onClick={() => setSelectedSignalId(signal.id)}
                      className={cn(
                        'flex w-full items-start justify-between gap-4 rounded-xl border p-4 text-left transition-all duration-150',
                        isSelected
                          ? 'border-teal-500/45 bg-teal-500/10'
                          : 'border-border bg-card hover:border-slate-700 hover:bg-card/80'
                      )}
                    >
                      <div className="flex items-start gap-3">
                        <div className="mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-lg border border-teal-500/25 bg-teal-500/10 text-teal-400">
                          <Icon className="size-4" aria-hidden="true" />
                        </div>
                        <div className="space-y-0.5">
                          <div className="text-sm font-medium text-foreground">
                            {signal.system}
                          </div>
                          <div className="text-xs text-muted-foreground">
                            {signal.building} · {signal.anomaly}
                          </div>
                        </div>
                      </div>
                      <span className="font-mono text-[11px] text-teal-700 dark:text-teal-300 whitespace-nowrap shrink-0">
                        {isDispatched ? 'Queued' : signal.id}
                      </span>
                    </button>
                  );
                })}
              </div>

              {/* Active Diagnostic Preview */}
              <div className="rounded-xl border border-border bg-card p-5 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <div className="text-xs text-muted-foreground">
                      Recommended Preventive Action
                    </div>
                    <div className="mt-0.5 font-heading text-sm font-semibold text-foreground">
                      {activeSignal.recommendedAction}
                    </div>
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border pt-3.5">
                  <div className="text-xs text-muted-foreground tabular-nums">
                    Window:{' '}
                    <span className="font-medium text-foreground">
                      {activeSignal.predictedWindow}
                    </span>{' '}
                    · Crew:{' '}
                    <span className="font-medium text-teal-700 dark:text-teal-300">
                      {activeSignal.crew}
                    </span>
                  </div>

                  <Button
                    type="button"
                    size="sm"
                    onClick={() => handleDispatchSignal(activeSignal)}
                    className="h-8 gap-1.5 bg-teal-500 px-3 text-xs font-semibold text-slate-950 hover:bg-teal-400 whitespace-nowrap shrink-0"
                  >
                    {dispatchedSignals.includes(activeSignal.id) ? (
                      <>
                        <CheckCircle2 className="size-3.5" aria-hidden="true" />
                        <span>View in Dashboard</span>
                      </>
                    ) : (
                      <>
                        <span>Dispatch to Queue</span>
                        <ArrowRight className="size-3.5" aria-hidden="true" />
                      </>
                    )}
                  </Button>
                </div>
              </div>
            </div>

            <div className="lg:col-span-6">
              <div className="relative h-full min-h-[300px] overflow-hidden rounded-2xl border border-border bg-card lg:min-h-[480px]">
                {!facilityImgFailed ? (
                  <img
                    src="/src/assets/images/ai_maintenance_facility_1796713929491.jpg"
                    alt="Smart university building engineering corridor and HVAC telemetry equipment"
                    referrerPolicy="no-referrer"
                    onError={() => setFacilityImgFailed(true)}
                    className="h-full w-full object-cover"
                  />
                ) : (
                  <div className="flex h-full min-h-[340px] flex-col items-center justify-center bg-gradient-to-br from-[#121918] to-[#0f201e] p-8 text-center">
                    <Wrench
                      className="mb-3 size-10 text-teal-400"
                      aria-hidden="true"
                    />
                    <div className="font-heading text-lg font-semibold text-foreground">
                      Smart Facility Telemetry Corridor
                    </div>
                  </div>
                )}

                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#091312]/85 via-[#091312]/15 to-transparent"
                />

                <div className="absolute right-4 bottom-4 left-4 rounded-xl border border-white/10 bg-[#091312]/85 p-4 backdrop-blur-md">
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                    <span className="font-medium text-teal-300">
                      Selected Signal · {activeSignal.id}
                    </span>
                    <span className="font-mono text-zinc-300 tabular-nums">
                      {activeSignal.building}
                    </span>
                  </div>
                  <p className="mt-1 text-xs text-zinc-300">
                    {activeSignal.anomaly}
                  </p>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Demo Statistics & Final CTA Section */}
        <section
          id="impact"
          data-page="analytics"
          className="border-b border-border bg-background py-16 lg:py-24"
        >
          <div className="mx-auto max-w-7xl space-y-12 px-4 sm:px-6 lg:px-8">
            <div className="max-w-2xl space-y-3">
              <p className="text-xs font-medium text-teal-400">
                Measured Campus Impact
              </p>
              <h2 className="font-heading text-2xl font-semibold tracking-tight text-foreground sm:text-3xl text-balance">
                Operational benchmarks built for campus-wide scale.
              </h2>
            </div>

            <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-4">
              {DEMO_STATISTICS.map((stat, idx) => (
                <motion.div
                  key={stat.label}
                  initial={{ opacity: 0, y: 10 }}
                  whileInView={{ opacity: 1, y: 0 }}
                  viewport={{ once: true, amount: 0.25 }}
                  transition={{
                    duration: 0.2,
                    delay: idx * 0.05,
                    ease: TRANSITION_CURVE,
                  }}
                  className="flex flex-col justify-between gap-3 rounded-xl border border-border bg-card p-6 transition-colors duration-200 hover:border-teal-500/40"
                >
                  <div className="font-heading text-3xl font-bold tracking-tight text-teal-400 tabular-nums sm:text-4xl">
                    {stat.value}
                  </div>
                  <div className="space-y-1">
                    <div className="text-sm font-semibold text-foreground">
                      {stat.label}
                    </div>
                    <p className="text-xs leading-relaxed text-muted-foreground">
                      {stat.detail}
                    </p>
                  </div>
                </motion.div>
              ))}
            </div>

            {/* Conversion Banner */}
            <div className="flex flex-col justify-between gap-6 rounded-2xl border border-teal-500/20 bg-gradient-to-br from-[#1b1216] to-[#121c1a] p-8 md:flex-row md:items-center">
              <div className="max-w-xl space-y-2">
                <h3 className="font-heading text-xl font-semibold text-white sm:text-2xl text-balance">
                  Ready to test live campus triage and facility dispatch?
                </h3>
                <p className="text-sm text-zinc-300">
                  Submit a sample report to watch automated routing in action,
                  or open the full operations dashboard.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-3 shrink-0">
                <Button
                  type="button"
                  size="lg"
                  onClick={onReportIssue}
                  className="h-11 gap-2 bg-teal-500 px-5 text-sm font-semibold text-slate-950 hover:bg-teal-400 whitespace-nowrap shrink-0"
                >
                  <span>Report an Issue</span>
                  <ArrowRight className="size-4" aria-hidden="true" />
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  size="lg"
                  onClick={onExploreDashboard}
                  className="h-11 border-white/20 bg-white/5 px-5 text-sm font-medium text-white hover:border-teal-400/50 hover:bg-white/10 whitespace-nowrap shrink-0"
                >
                  Explore Dashboard
                </Button>
              </div>
            </div>
          </div>
        </section>

        {/* Quiet Footer */}
        <footer data-page="design-system" className="bg-background py-10">
          <div className="mx-auto flex max-w-7xl flex-col justify-between gap-6 px-4 sm:px-6 md:flex-row md:items-center lg:px-8">
            <div className="space-y-1">
              <div className="font-heading text-base font-bold tracking-tight text-foreground">
                CampusCare <span className="text-teal-400">AI</span>
              </div>
              <p className="text-xs text-muted-foreground">
                Intelligent campus wellness, incident reporting, and predictive
                facilities operations.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-6 text-xs text-muted-foreground">
              <a href="#features" className="hover:text-foreground transition-colors">
                Features
              </a>
              <a href="#how-it-works" className="hover:text-foreground transition-colors">
                How It Works
              </a>
              <a href="#ai-maintenance" className="hover:text-foreground transition-colors">
                AI Maintenance
              </a>
              <button
                type="button"
                onClick={onReportIssue}
                className="hover:text-teal-700 dark:hover:text-teal-300 transition-colors"
              >
                Report an Issue
              </button>
              <button
                type="button"
                onClick={onExploreDashboard}
                className="text-teal-700 dark:text-teal-400 hover:text-teal-600 dark:hover:text-teal-300 transition-colors"
              >
                Explore Dashboard
              </button>
            </div>
          </div>

          <div className="mx-auto mt-8 flex max-w-7xl flex-col justify-between gap-2 border-t border-border px-4 pt-6 text-xs text-slate-500 sm:flex-row sm:px-6 lg:px-8">
            <span>© 2026 CampusCare AI Operations Platform</span>
            <span>Memorial Union · Suite 210 · University Operations Grid</span>
          </div>
        </footer>
      </div>
    </MotionConfig>
  );
}
