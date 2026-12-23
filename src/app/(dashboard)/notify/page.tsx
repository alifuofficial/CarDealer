import { prisma } from "@/lib/prisma";
import { getSMSLogs, getSMSStats, getSmsTemplates } from "@/lib/actions/marketing";
import { NotifyClient } from "./notify-client";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { redirect } from "next/navigation";

export default async function NotifyPage() {
  const session = await getServerSession(authOptions);
  if (!session || (session.user as any).role !== "ADMIN") {
    redirect("/dashboard");
  }

  const [customers, logs, templates, stats, org] = await Promise.all([
    prisma.customer.findMany({
      select: {
        id: true,
        name: true,
        phone: true,
        type: true,
      },
      orderBy: { name: "asc" },
    }),
    getSMSLogs(),
    getSmsTemplates(),
    getSMSStats(),
    prisma.organization.findUnique({
      where: { id: "singleton" },
      select: { isSmsEnabled: true, smsApiKey: true },
    }),
  ]);

  const isSmsConfigured = Boolean(org?.isSmsEnabled && org?.smsApiKey);

  return (
    <NotifyClient
      customers={customers}
      initialLogs={logs}
      templates={templates}
      initialStats={stats}
      isSmsConfigured={isSmsConfigured}
    />
  );
}
