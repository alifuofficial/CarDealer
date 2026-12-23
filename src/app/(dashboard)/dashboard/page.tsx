import { prisma } from "@/lib/prisma";
import {
  Car,
  Users,
  TrendingUp,
  AlertCircle,
  ArrowRight,
  Package,
  Calendar,
  Activity,
} from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import Link from "next/link";
import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";
import { InventoryChart, StatusDistributionChart } from "@/components/dashboard-charts";
import { AdminDashboard } from "@/components/admin-dashboard";
import { AccountantDashboard } from "@/components/accountant-dashboard";
import { SellerDashboard } from "@/components/seller-dashboard";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";

async function getSellerStats(userId: string) {
  const [myProformasCount, myPaidProformasCount, myTotalSalesResult, availableInventory] = await Promise.all([
    prisma.proforma.count({ where: { createdById: userId } }),
    prisma.proforma.count({ where: { createdById: userId, status: "PAID" } }),
    prisma.proforma.aggregate({
      where: { createdById: userId, status: "PAID" },
      _sum: { amount: true }
    }),
    prisma.carUnit.count({ where: { status: "AVAILABLE" } }),
  ]);

  const recentMyProformas = await prisma.proforma.findMany({
    where: { createdById: userId },
    include: { customer: true, carUnit: { include: { model: true } } },
    orderBy: { createdAt: "desc" },
    take: 5
  });

  return {
    myProformasCount,
    myPaidProformasCount,
    myTotalSales: myTotalSalesResult._sum.amount || 0,
    availableInventory,
    recentMyProformas
  };
}

async function getAdminStats() {
  const [totalCars, availableCars, totalCustomers, totalUsers] = await Promise.all([
    prisma.carUnit.count(),
    prisma.carUnit.count({ where: { status: "AVAILABLE" } }),
    prisma.customer.count(),
    prisma.user.count(),
  ]);

  const recentCars = await prisma.carUnit.findMany({
    take: 5,
    orderBy: { createdAt: "desc" },
    include: { model: true },
  });

  const recentCustomers = await prisma.customer.findMany({
    take: 5,
    orderBy: { createdAt: "desc" },
    include: { createdBy: true },
  });

  const smsStats = await prisma.smsLog.groupBy({
    by: ["status"],
    _count: { status: true },
  });

  // Fetch chart data (last 6 months)
  const chartData = [];
  for (let i = 5; i >= 0; i--) {
    const date = new Date();
    date.setMonth(date.getMonth() - i);
    const startOfMonth = new Date(date.getFullYear(), date.getMonth(), 1);
    const endOfMonth = new Date(date.getFullYear(), date.getMonth() + 1, 0);

    const [carsCount, customersCount] = await Promise.all([
      prisma.carUnit.count({ where: { createdAt: { gte: startOfMonth, lte: endOfMonth } } }),
      prisma.customer.count({ where: { createdAt: { gte: startOfMonth, lte: endOfMonth } } }),
    ]);

    chartData.push({
      name: startOfMonth.toLocaleString("default", { month: "short" }),
      cars: carsCount,
      customers: customersCount,
    });
  }

  // Fetch status distribution
  const statusCounts = await prisma.carUnit.groupBy({
    by: ["status"],
    _count: { status: true },
  });

  const statusDistribution = [
    { name: "Available", value: statusCounts.find(s => s.status === "AVAILABLE")?._count.status || 0, color: "#3b82f6" },
    { name: "Reserved", value: statusCounts.find(s => s.status === "RESERVED")?._count.status || 0, color: "#6366f1" },
    { name: "Sold", value: statusCounts.find(s => s.status === "SOLD")?._count.status || 0, color: "#f43f5e" },
  ];

  // Daily customer onboarding by user (last 30 days in Africa/Addis_Ababa, UTC+3)
  const dateKeyFormatter = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Africa/Addis_Ababa",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  });
  const dateLabelFormatter = new Intl.DateTimeFormat("en-US", {
    timeZone: "Africa/Addis_Ababa",
    month: "short",
    day: "numeric",
  });

  const now = new Date();
  const days: { date: string; label: string }[] = [];
  for (let i = 29; i >= 0; i--) {
    const d = new Date(now.getTime() - i * 86400000);
    days.push({
      date: dateKeyFormatter.format(d),
      label: dateLabelFormatter.format(d),
    });
  }

  const todayKey = days[days.length - 1].date;
  const last7Keys = new Set(days.slice(-7).map((d) => d.date));
  const last14Keys = new Set(days.slice(-14).map((d) => d.date));
  const last30Keys = new Set(days.map((d) => d.date));

  const thirtyOneDaysAgo = new Date(now.getTime() - 31 * 86400000);
  const recentOnboardingCustomers = await prisma.customer.findMany({
    where: { createdAt: { gte: thirtyOneDaysAgo } },
    select: {
      createdAt: true,
      createdById: true,
      createdBy: { select: { id: true, name: true, role: true } },
    },
  });

  const userStatsMap = new Map<
    string,
    {
      id: string;
      name: string;
      role: string;
      todayCount: number;
      last7Count: number;
      last14Count: number;
      last30Count: number;
      byDay: Map<string, number>;
    }
  >();

  for (const c of recentOnboardingCustomers) {
    const key = dateKeyFormatter.format(new Date(c.createdAt));
    if (!last30Keys.has(key)) continue;

    const uid = c.createdById;
    if (!userStatsMap.has(uid)) {
      userStatsMap.set(uid, {
        id: uid,
        name: c.createdBy?.name || "Unknown",
        role: c.createdBy?.role || "USER",
        todayCount: 0,
        last7Count: 0,
        last14Count: 0,
        last30Count: 0,
        byDay: new Map(),
      });
    }

    const entry = userStatsMap.get(uid)!;
    entry.last30Count += 1;
    if (last14Keys.has(key)) entry.last14Count += 1;
    if (last7Keys.has(key)) entry.last7Count += 1;
    if (key === todayKey) entry.todayCount += 1;
    entry.byDay.set(key, (entry.byDay.get(key) || 0) + 1);
  }

  const palette = [
    "#2563eb",
    "#10b981",
    "#f59e0b",
    "#8b5cf6",
    "#f43f5e",
    "#06b6d4",
    "#ec4899",
    "#84cc16",
  ];

  const sortedUsers = Array.from(userStatsMap.values()).sort(
    (a, b) =>
      b.last30Count - a.last30Count ||
      b.todayCount - a.todayCount ||
      a.name.localeCompare(b.name)
  );

  const topUsers = sortedUsers.slice(0, 8);
  const overflowUsers = sortedUsers.slice(8);

  const onboardingUsers = topUsers.map((u, idx) => ({
    id: u.id,
    name: u.name,
    role: u.role,
    color: palette[idx % palette.length],
    todayCount: u.todayCount,
    last7Count: u.last7Count,
    last14Count: u.last14Count,
    last30Count: u.last30Count,
  }));

  const othersByDay = new Map<string, number>();
  if (overflowUsers.length > 0) {
    let todayCount = 0;
    let last7Count = 0;
    let last14Count = 0;
    let last30Count = 0;
    for (const u of overflowUsers) {
      todayCount += u.todayCount;
      last7Count += u.last7Count;
      last14Count += u.last14Count;
      last30Count += u.last30Count;
      for (const [dayKey, count] of u.byDay.entries()) {
        othersByDay.set(dayKey, (othersByDay.get(dayKey) || 0) + count);
      }
    }
    onboardingUsers.push({
      id: "others",
      name: "Others",
      role: "TEAM",
      color: "#94a3b8",
      todayCount,
      last7Count,
      last14Count,
      last30Count,
    });
  }

  const dailyOnboarding = days.map(({ date, label }) => {
    const row: Record<string, string | number> = { date, label, total: 0 };
    let total = 0;
    for (const u of topUsers) {
      const count = u.byDay.get(date) || 0;
      row[u.id] = count;
      total += count;
    }
    if (overflowUsers.length > 0) {
      const count = othersByDay.get(date) || 0;
      row.others = count;
      total += count;
    }
    row.total = total;
    return row as { date: string; label: string; total: number; [key: string]: string | number };
  });

  return {
    totalCars,
    availableCars,
    totalCustomers,
    totalUsers,
    recentCars,
    recentCustomers,
    chartData,
    statusDistribution,
    dailyOnboarding,
    onboardingUsers,
    smsStats: {
      success: smsStats.find((s) => s.status === "success")?._count.status || 0,
      error: smsStats.find((s) => s.status === "error")?._count.status || 0,
    }
  };
}

async function getAccountantStats() {
  const [paidCount, pendingCount, totalRevenueResult] = await Promise.all([
    prisma.proforma.count({ where: { status: "PAID" } }),
    prisma.proforma.count({ where: { status: "UNDER_REVIEW" } }),
    prisma.proforma.aggregate({
      where: { status: "PAID" },
      _sum: { amount: true }
    })
  ]);

  const underReviewProformas = await prisma.$queryRaw<any[]>`
    SELECT 
      p.*, 
      c.name as "customerName",
      m.name as "modelName"
    FROM Proforma p
    LEFT JOIN Customer c ON p.customerId = c.id
    LEFT JOIN CarUnit cu ON p.carUnitId = cu.id
    LEFT JOIN CarModel m ON cu.modelId = m.id
    WHERE p.status = 'UNDER_REVIEW'
    ORDER BY p.createdAt DESC
    LIMIT 10
  `.then(raw => raw.map(r => ({
    ...r,
    customer: { name: r.customerName },
    carUnit: { model: { name: r.modelName } }
  })));

  const recentPaidProformas = await prisma.proforma.findMany({
    where: { status: "PAID" },
    include: { customer: true },
    orderBy: { updatedAt: "desc" },
    take: 5
  });

  return {
    totalRevenue: totalRevenueResult._sum.amount || 0,
    pendingCount,
    paidCount,
    underReviewProformas,
    recentPaidProformas
  };
}

export default async function DashboardPage() {
  const session = await getServerSession(authOptions);
  const role = (session?.user as any)?.role;
  const userId = (session?.user as any)?.id;

  if (role === "ACCOUNTANT") {
    const stats = await getAccountantStats();
    return <AccountantDashboard stats={stats} />;
  }

  if (role === "SELLER") {
    const stats = await getSellerStats(userId);
    return <SellerDashboard stats={stats} />;
  }

  const stats = await getAdminStats();
  return <AdminDashboard stats={stats} />;
}
