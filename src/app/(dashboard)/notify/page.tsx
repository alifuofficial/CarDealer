import { prisma } from "@/lib/prisma";
import { getSMSLogs, getSmsTemplates } from "@/lib/actions/marketing";
import { NotifyClient } from "./notify-client";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { redirect } from "next/navigation";

export default async function NotifyPage() {
  const session = await getServerSession(authOptions);
  if (!session || (session.user as any).role !== "ADMIN") {
    redirect("/dashboard");
  }

  const [customers, logs, templates] = await Promise.all([
    prisma.customer.findMany({
      orderBy: { name: "asc" },
    }),
    getSMSLogs(),
    getSmsTemplates(),
  ]);

  return <NotifyClient customers={customers} initialLogs={logs} templates={templates} />;
}
