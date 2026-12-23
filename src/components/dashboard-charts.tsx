"use client";

import {
  XAxis,
  YAxis,
  Tooltip,
  ResponsiveContainer,
  AreaChart,
  Area,
  BarChart,
  Bar,
  CartesianGrid,
  PieChart,
  Pie,
  Cell,
} from "recharts";

export type OnboardingUser = {
  id: string;
  name: string;
  role: string;
  color: string;
  todayCount: number;
  last7Count: number;
  last14Count: number;
  last30Count: number;
};

export type DailyOnboardingRow = {
  date: string;
  label: string;
  total: number;
  [key: string]: string | number;
};

const data = [
  { name: "Jan", cars: 400, customers: 240 },
  { name: "Feb", cars: 300, customers: 139 },
  { name: "Mar", cars: 500, customers: 480 },
  { name: "Apr", cars: 278, customers: 390 },
  { name: "May", cars: 489, customers: 580 },
  { name: "Jun", cars: 639, customers: 480 },
];

const statusData = [
  { name: "Available", value: 400, color: "#3b82f6" }, // Blue
  { name: "Reserved", value: 300, color: "#6366f1" },  // Indigo
  { name: "Sold", value: 200, color: "#f43f5e" },       // Rose
];

export function InventoryChart({ data }: { data: any[] }) {
  return (
    <div className="h-full w-full">
      <ResponsiveContainer width="100%" height="100%">
        <AreaChart data={data} margin={{ top: 10, right: 10, left: -20, bottom: 0 }}>
          <defs>
            <linearGradient id="colorCars" x1="0" y1="0" x2="0" y2="1">
              <stop offset="5%" stopColor="#3b82f6" stopOpacity={0.3} />
              <stop offset="95%" stopColor="#3b82f6" stopOpacity={0} />
            </linearGradient>
            <linearGradient id="colorLeads" x1="0" y1="0" x2="0" y2="1">
              <stop offset="5%" stopColor="#6366f1" stopOpacity={0.3} />
              <stop offset="95%" stopColor="#6366f1" stopOpacity={0} />
            </linearGradient>
          </defs>
          <XAxis 
            dataKey="name" 
            axisLine={false} 
            tickLine={false} 
            tick={{ fontSize: 10, fill: "#94a3b8", fontWeight: 700 }}
            dy={10}
          />
          <YAxis 
            axisLine={false} 
            tickLine={false} 
            tick={{ fontSize: 10, fill: "#94a3b8", fontWeight: 700 }}
          />
          <Tooltip 
            contentStyle={{ 
              borderRadius: "12px", 
              border: "none", 
              boxShadow: "0 10px 15px -3px rgb(0 0 0 / 0.1)",
              backgroundColor: "#ffffff",
              fontSize: "11px",
              fontWeight: "bold",
              color: "#1e293b"
            }} 
            itemStyle={{ padding: "2px 0" }}
          />
          <Area 
            type="monotone" 
            dataKey="cars" 
            stroke="#3b82f6" 
            strokeWidth={3}
            fillOpacity={1} 
            fill="url(#colorCars)" 
          />
          <Area 
            type="monotone" 
            dataKey="customers" 
            stroke="#6366f1" 
            strokeWidth={3}
            fillOpacity={1} 
            fill="url(#colorLeads)" 
          />
        </AreaChart>
      </ResponsiveContainer>
    </div>
  );
}

export function StatusDistributionChart({ data }: { data: any[] }) {
  const total = data.reduce((acc, curr) => acc + curr.value, 0);
  return (
    <div className="h-full w-full relative flex items-center justify-center">
      <ResponsiveContainer width="100%" height="100%">
        <PieChart>
          <Pie
            data={data}
            cx="50%"
            cy="50%"
            innerRadius={60}
            outerRadius={80}
            paddingAngle={8}
            dataKey="value"
          >
            {data.map((entry, index) => (
              <Cell key={`cell-${index}`} fill={entry.color} strokeWidth={0} />
            ))}
          </Pie>
          <Tooltip 
            contentStyle={{ 
              borderRadius: "12px", 
              border: "none", 
              boxShadow: "0 10px 15px -3px rgb(0 0 0 / 0.1)",
              backgroundColor: "#ffffff",
              fontSize: "11px",
              fontWeight: "bold"
            }} 
          />
        </PieChart>
      </ResponsiveContainer>
      <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none">
        <span className="text-[10px] font-bold uppercase tracking-widest text-slate-400">Total</span>
        <span className="text-xl font-bold text-slate-900">{total}</span>
      </div>
    </div>
  );
}

export function DailyCustomerOnboardingChart({
  data,
  users,
  selectedUserId,
}: {
  data: DailyOnboardingRow[];
  users: OnboardingUser[];
  selectedUserId: string | null;
}) {
  const visibleUsers = selectedUserId
    ? users.filter((u) => u.id === selectedUserId)
    : users;

  const hasData =
    visibleUsers.length > 0 &&
    data.some((row) =>
      visibleUsers.some((u) => Number(row[u.id] || 0) > 0)
    );

  if (!hasData) {
    return (
      <div className="h-full w-full flex flex-col items-center justify-center rounded-2xl border border-dashed border-slate-200 bg-slate-50/40 text-center p-6">
        <p className="text-xs font-bold text-slate-500">
          No customer onboarding recorded in this period
        </p>
        <p className="text-[10px] font-medium text-slate-400 mt-1">
          Try expanding the date range or selecting a different team member.
        </p>
      </div>
    );
  }

  return (
    <div className="h-full w-full">
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={data} margin={{ top: 10, right: 10, left: -20, bottom: 0 }}>
          <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#f1f5f9" />
          <XAxis
            dataKey="label"
            axisLine={false}
            tickLine={false}
            tick={{ fontSize: 10, fill: "#94a3b8", fontWeight: 700 }}
            dy={8}
            minTickGap={12}
          />
          <YAxis
            allowDecimals={false}
            axisLine={false}
            tickLine={false}
            tick={{ fontSize: 10, fill: "#94a3b8", fontWeight: 700 }}
          />
          <Tooltip
            cursor={{ fill: "#f8fafc" }}
            content={({ active, payload, label }) => {
              if (!active || !payload || payload.length === 0) return null;
              const nonZero = payload.filter((entry) => Number(entry.value || 0) > 0);
              const total = payload.reduce(
                (sum, entry) => sum + Number(entry.value || 0),
                0
              );
              return (
                <div className="rounded-xl border border-slate-100 bg-white p-3 shadow-lg min-w-[160px]">
                  <div className="flex items-center justify-between gap-4 border-b border-slate-100 pb-1.5 mb-1.5">
                    <span className="text-[10px] font-black uppercase tracking-wider text-slate-500">
                      {label}
                    </span>
                    <span className="text-[10px] font-black text-slate-900">
                      {total} {total === 1 ? "lead" : "leads"}
                    </span>
                  </div>
                  {nonZero.length === 0 ? (
                    <p className="text-[10px] font-medium text-slate-400">No onboardings</p>
                  ) : (
                    <div className="space-y-1">
                      {nonZero
                        .slice()
                        .sort((a, b) => Number(b.value || 0) - Number(a.value || 0))
                        .map((entry) => (
                          <div
                            key={String(entry.dataKey)}
                            className="flex items-center justify-between gap-3 text-[11px]"
                          >
                            <span className="flex items-center gap-1.5 font-semibold text-slate-700 truncate">
                              <span
                                className="h-2 w-2 rounded-full shrink-0"
                                style={{ backgroundColor: entry.color }}
                              />
                              <span className="truncate max-w-[120px]">{entry.name}</span>
                            </span>
                            <span className="font-black text-slate-900 tabular-nums">
                              {entry.value}
                            </span>
                          </div>
                        ))}
                    </div>
                  )}
                </div>
              );
            }}
          />
          {visibleUsers.map((user, idx) => (
            <Bar
              key={user.id}
              dataKey={user.id}
              name={user.name}
              stackId="onboarding"
              fill={user.color}
              radius={idx === visibleUsers.length - 1 ? [6, 6, 0, 0] : [0, 0, 0, 0]}
              maxBarSize={36}
            />
          ))}
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}
