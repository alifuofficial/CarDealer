"use client";

import React, { useState } from "react";
import {
  InventoryChart,
  StatusDistributionChart,
  DailyCustomerOnboardingChart,
  type DailyOnboardingRow,
  type OnboardingUser,
} from "./dashboard-charts";
import Link from "next/link";
import { Package, CheckCircle, Users, User, Calendar, AlertCircle, LayoutDashboard, ArrowUpRight } from "lucide-react";
import { cn } from "@/lib/utils";
import { formatByPreference } from "@/lib/ethiopian-calendar";
import { Badge } from "@/components/ui/badge";

type Vehicle = any;
type Customer = any;

type AdminDashboardProps = {
  stats: {
    totalCars: number;
    availableCars: number;
    totalCustomers: number;
    totalUsers: number;
    recentCars: Vehicle[];
    recentCustomers: Customer[];
    chartData: any[];
    statusDistribution: any[];
    dailyOnboarding: DailyOnboardingRow[];
    onboardingUsers: OnboardingUser[];
    smsStats: {
      success: number;
      error: number;
    };
  };
};

export function AdminDashboard({ stats }: AdminDashboardProps) {
  const {
    totalCars,
    availableCars,
    totalCustomers,
    totalUsers,
    recentCars,
    recentCustomers,
    smsStats,
    dailyOnboarding,
    onboardingUsers,
  } = stats;

  const [range, setRange] = useState<"7d" | "14d" | "30d">("7d");
  const [selectedUserId, setSelectedUserId] = useState<string | null>(null);

  const rangeDays = range === "7d" ? 7 : range === "14d" ? 14 : 30;
  const slicedOnboarding = dailyOnboarding.slice(-rangeDays);

  const getUserRangeCount = (u: OnboardingUser) =>
    range === "7d" ? u.last7Count : range === "14d" ? u.last14Count : u.last30Count;

  const leaderboardUsers = onboardingUsers
    .map((u) => ({ ...u, rangeCount: getUserRangeCount(u) }))
    .sort(
      (a, b) =>
        b.rangeCount - a.rangeCount ||
        b.todayCount - a.todayCount ||
        a.name.localeCompare(b.name)
    );

  const maxRangeCount = Math.max(1, ...leaderboardUsers.map((u) => u.rangeCount));
  const totalInRange = slicedOnboarding.reduce((sum, row) => {
    if (selectedUserId) return sum + Number(row[selectedUserId] || 0);
    return sum + row.total;
  }, 0);
  const todayRow = dailyOnboarding[dailyOnboarding.length - 1];
  const totalToday = todayRow
    ? selectedUserId
      ? Number(todayRow[selectedUserId] || 0)
      : todayRow.total
    : 0;

  return (
    <div className="max-w-7xl mx-auto space-y-4 pb-8">
      {/* High Density Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 bg-white p-3.5 sm:p-3 px-4 sm:px-5 rounded-2xl border shadow-sm">
        <div className="flex items-center gap-3">
          <div className="h-8 w-8 bg-slate-900 rounded-lg flex items-center justify-center text-white shrink-0">
            <LayoutDashboard className="h-4 w-4" />
          </div>
          <div>
            <h1 className="text-base font-black text-slate-900 uppercase tracking-tight">Executive Overview</h1>
            <p className="text-[9px] font-bold text-slate-400 uppercase tracking-widest leading-none">System Status: Nominal</p>
          </div>
        </div>
        <div className="flex items-center gap-4 sm:text-right border-t sm:border-t-0 pt-2 sm:pt-0 border-slate-100">
          <div className="flex flex-col">
            <span className="text-[9px] font-bold text-slate-400 uppercase tracking-tight">Ethiopia</span>
            <span className="text-xs font-bold text-slate-900">{formatByPreference(new Date(), "ETHIOPIAN")}</span>
          </div>
          <div className="h-6 w-px bg-slate-100" />
          <div className="flex flex-col">
            <span className="text-[9px] font-bold text-slate-400 uppercase tracking-tight">Gregorian</span>
            <span className="text-xs font-bold text-slate-900">{formatByPreference(new Date(), "GREGORIAN")}</span>
          </div>
        </div>
      </div>

      {/* High Density KPI Grid */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        {[
          { label: "Inventory", value: totalCars, icon: Package, color: "text-blue-600", bg: "bg-blue-50/50" },
          { label: "Available", value: availableCars, icon: CheckCircle, color: "text-emerald-600", bg: "bg-emerald-50/50" },
          { label: "Total Leads", value: totalCustomers, icon: Users, color: "text-indigo-600", bg: "bg-indigo-50/50" },
          { label: "Team Size", value: totalUsers, icon: User, color: "text-amber-600", bg: "bg-amber-50/50" },
        ].map((k, idx) => (
          <div key={idx} className="bg-white border rounded-2xl p-4 shadow-sm hover:shadow-md transition-shadow">
            <div className="flex items-center justify-between mb-2">
              <div className={cn("h-7 w-7 rounded-lg flex items-center justify-center", k.bg)}>
                <k.icon className={cn("h-3.5 w-3.5", k.color)} />
              </div>
              <ArrowUpRight className="h-3 w-3 text-slate-300" />
            </div>
            <p className="text-[9px] font-black text-slate-400 uppercase tracking-widest mb-1">{k.label}</p>
            <p className="text-xl font-black text-slate-900 tracking-tight">{k.value.toLocaleString()}</p>
          </div>
        ))}
      </div>

      {/* Marketing Density */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div className="bg-white border border-emerald-100 rounded-2xl p-4 flex items-center justify-between shadow-sm">
          <div className="flex items-center gap-3">
            <div className="h-8 w-8 bg-emerald-600 rounded-lg flex items-center justify-center text-white shadow-lg shadow-emerald-100">
              <CheckCircle className="h-4 w-4" />
            </div>
            <div>
              <p className="text-[9px] font-black text-slate-400 uppercase tracking-widest">SMS Deliveries</p>
              <p className="text-lg font-black text-slate-900 tracking-tight">{smsStats.success.toLocaleString()}</p>
            </div>
          </div>
          <span className="px-2 py-0.5 bg-emerald-50 text-emerald-600 rounded text-[8px] font-black uppercase">Active</span>
        </div>
        <div className="bg-white border border-rose-100 rounded-2xl p-4 flex items-center justify-between shadow-sm">
          <div className="flex items-center gap-3">
            <div className="h-8 w-8 bg-rose-600 rounded-lg flex items-center justify-center text-white shadow-lg shadow-rose-100">
              <AlertCircle className="h-4 w-4" />
            </div>
            <div>
              <p className="text-[9px] font-black text-slate-400 uppercase tracking-widest">Failed Logs</p>
              <p className="text-lg font-black text-slate-900 tracking-tight">{smsStats.error.toLocaleString()}</p>
            </div>
          </div>
          <span className="px-2 py-0.5 bg-rose-50 text-rose-600 rounded text-[8px] font-black uppercase">Review</span>
        </div>
      </div>

      {/* Analytics Panel */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <div className="lg:col-span-2 bg-white border rounded-[2rem] p-6 shadow-sm">
          <div className="flex items-center justify-between mb-4">
            <h3 className="text-[10px] font-black uppercase tracking-[0.2em] text-slate-900">Inventory Growth</h3>
            <div className="flex gap-4 text-[9px] font-bold text-slate-400 uppercase">
              <span className="flex items-center gap-1.5"><span className="h-1.5 w-3 rounded-full bg-blue-500" /> Units</span>
              <span className="flex items-center gap-1.5"><span className="h-1.5 w-3 rounded-full bg-indigo-500" /> Leads</span>
            </div>
          </div>
          <div className="h-60">
            <InventoryChart data={stats.chartData} />
          </div>
        </div>

        <div className="bg-white border rounded-[2rem] p-6 shadow-sm">
          <h3 className="text-[10px] font-black uppercase tracking-[0.2em] text-slate-900 mb-4">Stock Status</h3>
          <div className="h-48">
            <StatusDistributionChart data={stats.statusDistribution} />
          </div>
          <div className="mt-4 flex flex-wrap justify-center gap-4 pt-4 border-t border-slate-50">
            {[
              { label: "Available", color: "bg-blue-500" },
              { label: "Reserved", color: "bg-indigo-500" },
              { label: "Sold", color: "bg-rose-500" },
            ].map((s) => (
              <div key={s.label} className="flex items-center gap-1.5">
                <span className={cn("h-1.5 w-1.5 rounded-full", s.color)} />
                <span className="text-[9px] font-black uppercase tracking-widest text-slate-400">{s.label}</span>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Daily Customer Onboarding by User */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <div className="lg:col-span-2 bg-white border rounded-[2rem] p-6 shadow-sm">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 mb-4">
            <div>
              <h3 className="text-[10px] font-black uppercase tracking-[0.2em] text-slate-900">
                Daily Customer Onboarding by User
              </h3>
              <p className="text-[10px] font-bold text-slate-400 mt-1">
                {totalInRange.toLocaleString()} onboarded in last {rangeDays} days ·{" "}
                <span className="text-slate-700">{totalToday.toLocaleString()} today</span>
              </p>
            </div>
            <div className="flex items-center gap-1 bg-slate-100/80 p-1 rounded-xl w-fit border">
              {(["7d", "14d", "30d"] as const).map((opt) => (
                <button
                  key={opt}
                  type="button"
                  onClick={() => setRange(opt)}
                  className={cn(
                    "px-2.5 py-1 text-[10px] font-black uppercase tracking-wider rounded-lg transition-all",
                    range === opt
                      ? "bg-white text-slate-900 shadow-sm ring-1 ring-slate-200"
                      : "text-slate-500 hover:text-slate-800"
                  )}
                >
                  {opt.toUpperCase()}
                </button>
              ))}
            </div>
          </div>

          {onboardingUsers.length > 0 && (
            <div className="flex flex-wrap items-center gap-1.5 mb-4">
              <button
                type="button"
                onClick={() => setSelectedUserId(null)}
                className={cn(
                  "px-2.5 py-1 rounded-full text-[9px] font-black uppercase tracking-wider border transition-all",
                  selectedUserId === null
                    ? "bg-slate-900 text-white border-slate-900"
                    : "bg-white text-slate-500 border-slate-200 hover:border-slate-300"
                )}
              >
                All Users
              </button>
              {onboardingUsers.map((user) => {
                const isActive = selectedUserId === user.id;
                return (
                  <button
                    key={user.id}
                    type="button"
                    onClick={() =>
                      setSelectedUserId((prev) => (prev === user.id ? null : user.id))
                    }
                    className={cn(
                      "flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[9px] font-bold border transition-all",
                      isActive
                        ? "bg-slate-900 text-white border-slate-900"
                        : "bg-white text-slate-600 border-slate-200 hover:border-slate-300"
                    )}
                  >
                    <span
                      className="h-2 w-2 rounded-full shrink-0"
                      style={{ backgroundColor: user.color }}
                    />
                    <span>{user.name}</span>
                  </button>
                );
              })}
            </div>
          )}

          <div className="h-64">
            <DailyCustomerOnboardingChart
              data={slicedOnboarding}
              users={onboardingUsers}
              selectedUserId={selectedUserId}
            />
          </div>
        </div>

        <div className="bg-white border rounded-[2rem] p-6 shadow-sm flex flex-col">
          <div className="flex items-center justify-between mb-4">
            <h3 className="text-[10px] font-black uppercase tracking-[0.2em] text-slate-900">
              Onboarding Leaderboard
            </h3>
            <span className="text-[9px] font-black uppercase tracking-widest text-slate-400">
              {range.toUpperCase()}
            </span>
          </div>

          {leaderboardUsers.length === 0 ? (
            <div className="flex-1 flex flex-col items-center justify-center text-center py-8">
              <Users className="h-8 w-8 text-slate-200 mb-2" />
              <p className="text-xs font-bold text-slate-500">No onboarding activity yet</p>
              <p className="text-[10px] text-slate-400 mt-1">
                New customers added in the last 30 days will appear here.
              </p>
            </div>
          ) : (
            <div className="space-y-3 flex-1 overflow-y-auto pr-1">
              {leaderboardUsers.map((user) => {
                const isSelected = selectedUserId === user.id;
                const widthPct = Math.round((user.rangeCount / maxRangeCount) * 100);
                return (
                  <button
                    key={user.id}
                    type="button"
                    onClick={() =>
                      setSelectedUserId((prev) => (prev === user.id ? null : user.id))
                    }
                    className={cn(
                      "w-full text-left p-2.5 rounded-xl border transition-all",
                      isSelected
                        ? "border-slate-900 bg-slate-50 shadow-sm"
                        : "border-slate-100 hover:border-slate-200 hover:bg-slate-50/50"
                    )}
                  >
                    <div className="flex items-center justify-between gap-2 mb-1.5">
                      <div className="flex items-center gap-2 min-w-0">
                        <span
                          className="h-2.5 w-2.5 rounded-full shrink-0"
                          style={{ backgroundColor: user.color }}
                        />
                        <span className="text-xs font-bold text-slate-900 truncate">
                          {user.name}
                        </span>
                        <span className="text-[8px] font-black uppercase tracking-wider text-slate-400 bg-slate-100 px-1.5 py-0.5 rounded shrink-0">
                          {user.role}
                        </span>
                      </div>
                      <span className="text-xs font-black text-slate-900 tabular-nums shrink-0">
                        {user.rangeCount}
                      </span>
                    </div>
                    <div className="h-1.5 w-full rounded-full bg-slate-100 overflow-hidden mb-1">
                      <div
                        className="h-full rounded-full transition-all duration-300"
                        style={{
                          width: `${user.rangeCount === 0 ? 0 : Math.max(4, widthPct)}%`,
                          backgroundColor: user.color,
                        }}
                      />
                    </div>
                    <div className="flex items-center justify-between text-[9px] font-bold text-slate-400 uppercase tracking-wider">
                      <span>Today: {user.todayCount}</span>
                      <span>{rangeDays}D Total</span>
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {/* Compact Lists */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="bg-white border rounded-2xl p-5 shadow-sm overflow-hidden">
          <div className="flex items-center justify-between mb-4">
            <h4 className="text-[10px] font-black uppercase tracking-[0.2em] text-slate-900">Recent Inventory</h4>
            <Link href="/cars" className="text-[9px] font-black text-blue-600 uppercase hover:underline">View All</Link>
          </div>
          <div className="space-y-2">
            {recentCars.map((car) => (
              <div key={car.id} className="flex items-center justify-between py-2 border-b border-slate-50 last:border-0 hover:bg-slate-50/50 rounded-lg px-2 transition-colors">
                <div className="flex items-center gap-3">
                  <div className="h-7 w-7 rounded-lg bg-slate-50 flex items-center justify-center">
                    <Package className="h-3.5 w-3.5 text-slate-400" />
                  </div>
                  <div>
                    <p className="text-xs font-bold text-slate-900 leading-none">{car.model?.name ?? "Vehicle"}</p>
                    <p className="text-[9px] text-slate-400 uppercase font-bold mt-1 tracking-tighter">{car.chassisNumber}</p>
                  </div>
                </div>
                <Badge variant="outline" className="text-[8px] font-black uppercase tracking-tighter py-0">{car.status}</Badge>
              </div>
            ))}
          </div>
        </div>

        <div className="bg-white border rounded-2xl p-5 shadow-sm overflow-hidden">
          <div className="flex items-center justify-between mb-4">
            <h4 className="text-[10px] font-black uppercase tracking-[0.2em] text-slate-900">Active Leads</h4>
            <Link href="/customers" className="text-[9px] font-black text-blue-600 uppercase hover:underline">View All</Link>
          </div>
          <div className="space-y-2">
            {recentCustomers.map((c) => (
              <div key={c.id} className="flex items-center justify-between py-2 border-b border-slate-50 last:border-0 hover:bg-slate-50/50 rounded-lg px-2 transition-colors">
                <div className="flex items-center gap-3">
                  <div className="h-7 w-7 rounded-lg bg-slate-50 flex items-center justify-center">
                    <Users className="h-3.5 w-3.5 text-slate-400" />
                  </div>
                  <div>
                    <p className="text-xs font-bold text-slate-900 leading-none">{c.name.split(" - ")[0]}</p>
                    <p className="text-[9px] text-slate-400 uppercase font-bold mt-1 tracking-tighter">by {c.createdBy?.name}</p>
                  </div>
                </div>
                <span className="text-[9px] font-black uppercase text-slate-500">{c.type ?? "Lead"}</span>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
