import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ComposedChart,
  Line,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { DataCard } from '@/src/components/shared/DataCard';
import type {
  BuildingMetric,
  CategoryMetric,
  ResolutionPerformancePoint,
  WeeklyTrendPoint,
} from '@/src/lib/dashboardMetrics';

interface DashboardChartsProps {
  categoryData: CategoryMetric[];
  buildingData: BuildingMetric[];
  weeklyTrends: WeeklyTrendPoint[];
  resolutionPerformance: ResolutionPerformancePoint[];
  selectedCategory: string;
  onSelectCategory: (category: string) => void;
  selectedBuilding: string;
  onSelectBuilding: (building: string) => void;
}

const CHART_AXIS_TICK = { fill: '#94a3b8', fontSize: 11 };
const CHART_GRID_STROKE = 'rgba(148, 163, 184, 0.12)';

interface TooltipEntry {
  name?: string;
  value?: number | string;
  color?: string;
}

function CustomChartTooltip({
  active,
  payload,
  label,
  unit = '',
}: {
  active?: boolean;
  payload?: TooltipEntry[];
  label?: string;
  unit?: string;
}) {
  if (!active || !payload || payload.length === 0) return null;

  return (
    <div className="rounded-lg border border-border bg-popover/95 px-3 py-2 text-xs shadow-lg backdrop-blur-md">
      <div className="mb-1.5 font-heading font-semibold text-foreground">
        {label}
      </div>
      <div className="space-y-1">
        {payload.map((entry, idx) => (
          <div
            key={`${entry.name}-${idx}`}
            className="flex items-center justify-between gap-4 tabular-nums"
          >
            <span className="inline-flex items-center gap-1.5 text-muted-foreground">
              <span
                className="size-2 rounded-xs shrink-0"
                style={{ backgroundColor: entry.color || '#14b8a6' }}
              />
              <span>{entry.name}</span>
            </span>
            <span className="font-mono font-medium text-foreground">
              {entry.value}
              {unit}
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}

export function DashboardCharts({
  categoryData,
  buildingData,
  weeklyTrends,
  resolutionPerformance,
  selectedCategory,
  onSelectCategory,
  selectedBuilding,
  onSelectBuilding,
}: DashboardChartsProps) {
  return (
    <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
      {/* 1. Issues by Category */}
      <DataCard
        title="Issues by Category"
        subtitle="Click any category bar to filter the recent reports ledger below"
        action={
          selectedCategory !== 'all' ? (
            <button
              type="button"
              onClick={() => onSelectCategory('all')}
              className="text-xs font-medium text-teal-700 hover:text-teal-600 dark:text-teal-400 dark:hover:text-teal-300"
            >
              Clear ({selectedCategory})
            </button>
          ) : undefined
        }
      >
        <div className="h-[250px] w-full">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart
              data={categoryData}
              layout="vertical"
              margin={{ top: 4, right: 16, left: 8, bottom: 4 }}
            >
              <CartesianGrid
                strokeDasharray="3 3"
                stroke={CHART_GRID_STROKE}
                horizontal={false}
              />
              <XAxis
                type="number"
                allowDecimals={false}
                tick={CHART_AXIS_TICK}
                axisLine={false}
                tickLine={false}
              />
              <YAxis
                type="category"
                dataKey="shortLabel"
                width={98}
                tick={CHART_AXIS_TICK}
                axisLine={false}
                tickLine={false}
              />
              <Tooltip
                cursor={{ fill: 'rgba(20, 184, 166, 0.08)' }}
                content={<CustomChartTooltip />}
              />
              <Bar
                dataKey="active"
                name="Active"
                stackId="cat"
                radius={[0, 0, 0, 0]}
                className="cursor-pointer"
                onClick={(data) => {
                  const cat = (data as unknown as CategoryMetric)?.category;
                  if (cat) {
                    onSelectCategory(selectedCategory === cat ? 'all' : cat);
                  }
                }}
              >
                {categoryData.map((entry) => (
                  <Cell
                    key={entry.category}
                    fill={
                      selectedCategory === 'all' ||
                      selectedCategory === entry.category
                        ? '#14b8a6'
                        : 'rgba(20, 184, 166, 0.25)'
                    }
                  />
                ))}
              </Bar>
              <Bar
                dataKey="resolved"
                name="Resolved"
                stackId="cat"
                radius={[0, 4, 4, 0]}
                className="cursor-pointer"
                onClick={(data) => {
                  const cat = (data as unknown as CategoryMetric)?.category;
                  if (cat) {
                    onSelectCategory(selectedCategory === cat ? 'all' : cat);
                  }
                }}
              >
                {categoryData.map((entry) => (
                  <Cell
                    key={entry.category}
                    fill={
                      selectedCategory === 'all' ||
                      selectedCategory === entry.category
                        ? '#38bdf8'
                        : 'rgba(56, 189, 248, 0.22)'
                    }
                  />
                ))}
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        </div>
      </DataCard>

      {/* 2. Issues by Campus Building */}
      <DataCard
        title="Issues by Campus Building"
        subtitle="Click a building column to isolate reports from that facility"
        action={
          selectedBuilding !== 'all' ? (
            <button
              type="button"
              onClick={() => onSelectBuilding('all')}
              className="text-xs font-medium text-teal-700 hover:text-teal-600 dark:text-teal-400 dark:hover:text-teal-300"
            >
              Clear ({selectedBuilding})
            </button>
          ) : undefined
        }
      >
        <div className="h-[250px] w-full">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart
              data={buildingData}
              margin={{ top: 8, right: 12, left: -14, bottom: 4 }}
            >
              <CartesianGrid
                strokeDasharray="3 3"
                stroke={CHART_GRID_STROKE}
                vertical={false}
              />
              <XAxis
                dataKey="shortBuilding"
                tick={CHART_AXIS_TICK}
                axisLine={false}
                tickLine={false}
              />
              <YAxis
                allowDecimals={false}
                tick={CHART_AXIS_TICK}
                axisLine={false}
                tickLine={false}
              />
              <Tooltip
                cursor={{ fill: 'rgba(20, 184, 166, 0.08)' }}
                content={<CustomChartTooltip />}
              />
              <Bar
                dataKey="pending"
                name="Pending"
                stackId="bld"
                fill="#f59e0b"
                className="cursor-pointer"
                onClick={(data) => {
                  const bld = (data as unknown as BuildingMetric)?.building;
                  if (bld) {
                    onSelectBuilding(selectedBuilding === bld ? 'all' : bld);
                  }
                }}
              />
              <Bar
                dataKey="inProgress"
                name="In Progress"
                stackId="bld"
                fill="#14b8a6"
                className="cursor-pointer"
                onClick={(data) => {
                  const bld = (data as unknown as BuildingMetric)?.building;
                  if (bld) {
                    onSelectBuilding(selectedBuilding === bld ? 'all' : bld);
                  }
                }}
              />
              <Bar
                dataKey="resolved"
                name="Resolved"
                stackId="bld"
                fill="#38bdf8"
                radius={[4, 4, 0, 0]}
                className="cursor-pointer"
                onClick={(data) => {
                  const bld = (data as unknown as BuildingMetric)?.building;
                  if (bld) {
                    onSelectBuilding(selectedBuilding === bld ? 'all' : bld);
                  }
                }}
              />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </DataCard>

      {/* 3. Weekly Issue Trends */}
      <DataCard
        title="Weekly Intake & Resolution Trends"
        subtitle="7-day rolling intake volume compared against completed resolutions"
      >
        <div className="h-[250px] w-full">
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart
              data={weeklyTrends}
              margin={{ top: 10, right: 14, left: -14, bottom: 4 }}
            >
              <defs>
                <linearGradient id="tealAreaGrad" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor="#14b8a6" stopOpacity={0.35} />
                  <stop offset="95%" stopColor="#14b8a6" stopOpacity={0.02} />
                </linearGradient>
                <linearGradient id="skyAreaGrad" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor="#38bdf8" stopOpacity={0.28} />
                  <stop offset="95%" stopColor="#38bdf8" stopOpacity={0.02} />
                </linearGradient>
              </defs>
              <CartesianGrid
                strokeDasharray="3 3"
                stroke={CHART_GRID_STROKE}
                vertical={false}
              />
              <XAxis
                dataKey="day"
                tick={CHART_AXIS_TICK}
                axisLine={false}
                tickLine={false}
              />
              <YAxis
                allowDecimals={false}
                tick={CHART_AXIS_TICK}
                axisLine={false}
                tickLine={false}
              />
              <Tooltip content={<CustomChartTooltip />} />
              <Area
                type="monotone"
                dataKey="reported"
                name="Reported"
                stroke="#14b8a6"
                strokeWidth={2}
                fill="url(#tealAreaGrad)"
              />
              <Area
                type="monotone"
                dataKey="resolved"
                name="Resolved"
                stroke="#38bdf8"
                strokeWidth={2}
                fill="url(#skyAreaGrad)"
              />
            </AreaChart>
          </ResponsiveContainer>
        </div>
      </DataCard>

      {/* 4. Resolution Performance vs SLA Target */}
      <DataCard
        title="Resolution Performance & SLA Compliance"
        subtitle="Average minutes to resolution against the 75-minute campus SLA target"
      >
        <div className="h-[250px] w-full">
          <ResponsiveContainer width="100%" height="100%">
            <ComposedChart
              data={resolutionPerformance}
              margin={{ top: 10, right: 14, left: -14, bottom: 4 }}
            >
              <CartesianGrid
                strokeDasharray="3 3"
                stroke={CHART_GRID_STROKE}
                vertical={false}
              />
              <XAxis
                dataKey="day"
                tick={CHART_AXIS_TICK}
                axisLine={false}
                tickLine={false}
              />
              <YAxis
                yAxisId="left"
                tick={CHART_AXIS_TICK}
                axisLine={false}
                tickLine={false}
              />
              <YAxis
                yAxisId="right"
                orientation="right"
                domain={[70, 100]}
                hide
              />
              <Tooltip content={<CustomChartTooltip />} />
              <Bar
                yAxisId="left"
                dataKey="avgMinutes"
                name="Avg Resolution (min)"
                fill="#14b8a6"
                radius={[4, 4, 0, 0]}
                barSize={24}
              />
              <Line
                yAxisId="left"
                type="monotone"
                dataKey="slaTargetMin"
                name="SLA Target (min)"
                stroke="#f59e0b"
                strokeDasharray="4 4"
                strokeWidth={2}
                dot={false}
              />
              <Line
                yAxisId="right"
                type="monotone"
                dataKey="slaCompliance"
                name="SLA Compliance (%)"
                stroke="#38bdf8"
                strokeWidth={2}
                dot={{ r: 3, fill: '#38bdf8' }}
              />
            </ComposedChart>
          </ResponsiveContainer>
        </div>
      </DataCard>
    </div>
  );
}
