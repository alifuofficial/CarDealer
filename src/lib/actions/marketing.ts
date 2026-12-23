"use server";

import { prisma } from "@/lib/prisma";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { sendSMS, replaceSmsVariables, type SendSmsBatchResult } from "@/lib/sms";
import { getOrganizationSecure } from "@/lib/server/organization";
import { revalidatePath } from "next/cache";

const SQLITE_IN_CHUNK_SIZE = 200;
const SMS_CONCURRENCY = 5;

async function requireAdmin() {
  const session = await getServerSession(authOptions);
  if (!session || (session.user as any).role !== "ADMIN") {
    throw new Error("Unauthorized");
  }
}

function chunkArray<T>(items: T[], size: number): T[][] {
  const chunks: T[][] = [];
  for (let i = 0; i < items.length; i += size) {
    chunks.push(items.slice(i, i + size));
  }
  return chunks;
}

export type MarketingBatchResponse =
  | {
      error: string;
    }
  | {
      sent: number;
      failed: number;
      skipped: number;
      failedIds: string[];
      sampleError?: string;
    };

export async function sendMarketingSmsBatch(
  customerIds: string[],
  message: string
): Promise<MarketingBatchResponse> {
  await requireAdmin();

  const trimmedMessage = message.trim();
  if (!trimmedMessage) {
    return { error: "Message content cannot be empty." };
  }

  const uniqueIds = Array.from(new Set(customerIds.filter(Boolean)));
  if (uniqueIds.length === 0) {
    return { error: "No recipients selected." };
  }

  const org = await getOrganizationSecure();
  if (!org?.isSmsEnabled || !org.smsApiKey) {
    return {
      error:
        "SMS gateway is disabled or missing an API key. Enable it in Settings → Notifications.",
    };
  }

  // Chunk IN queries to stay well below SQLite's 999 bind-parameter limit
  const idChunks = chunkArray(uniqueIds, SQLITE_IN_CHUNK_SIZE);
  const customers: { id: string; name: string; phone: string }[] = [];
  for (const chunk of idChunks) {
    const rows = await prisma.customer.findMany({
      where: { id: { in: chunk } },
      select: { id: true, name: true, phone: true },
    });
    customers.push(...rows);
  }

  const currentYear = new Date().getFullYear().toString();
  const logRows: {
    to: string;
    message: string;
    status: string;
    providerResponse: string;
  }[] = [];

  let sent = 0;
  let failed = 0;
  let skipped = 0;
  const failedIds: string[] = [];
  let sampleError: string | undefined;

  const customerChunks = chunkArray(customers, SMS_CONCURRENCY);
  for (const group of customerChunks) {
    const results = await Promise.all(
      group.map(async (customer) => {
        if (!customer.phone || !customer.phone.trim()) {
          return {
            customerId: customer.id,
            result: {
              ok: false,
              status: "skipped",
              to: "",
              message: trimmedMessage,
              providerResponse: "Missing phone number",
            } satisfies SendSmsBatchResult,
          };
        }

        const personalizedMessage = replaceSmsVariables(trimmedMessage, {
          CustomerName: customer.name.split(" - ")[0],
          Year: currentYear,
        });

        const result = (await sendSMS(customer.phone, personalizedMessage, {
          org,
          skipLog: true,
        })) as SendSmsBatchResult;

        return { customerId: customer.id, result };
      })
    );

    for (const { customerId, result } of results) {
      if (result.status === "success") {
        sent += 1;
        logRows.push({
          to: result.to,
          message: result.message,
          status: "success",
          providerResponse: result.providerResponse,
        });
      } else if (result.status === "skipped") {
        skipped += 1;
      } else {
        failed += 1;
        failedIds.push(customerId);
        if (!sampleError && result.providerResponse) {
          sampleError = result.providerResponse;
        }
        logRows.push({
          to: result.to || "unknown",
          message: result.message,
          status: "error",
          providerResponse: result.providerResponse,
        });
      }
    }
  }

  // Persist all logs for this batch in a single SQLite write
  if (logRows.length > 0) {
    await prisma.smsLog.createMany({ data: logRows });
  }

  return {
    sent,
    failed,
    skipped,
    failedIds,
    sampleError,
  };
}

export async function sendBulkMarketingSMS(customerIds: string[], message: string) {
  await requireAdmin();

  const chunks = chunkArray(Array.from(new Set(customerIds.filter(Boolean))), SQLITE_IN_CHUNK_SIZE);
  let totalSent = 0;
  let totalFailed = 0;
  let totalSkipped = 0;
  const allFailedIds: string[] = [];
  let sampleError: string | undefined;

  for (const chunk of chunks) {
    const res = await sendMarketingSmsBatch(chunk, message);
    if ("error" in res) {
      throw new Error(res.error);
    }
    totalSent += res.sent;
    totalFailed += res.failed;
    totalSkipped += res.skipped;
    allFailedIds.push(...res.failedIds);
    if (!sampleError && res.sampleError) {
      sampleError = res.sampleError;
    }
  }

  revalidatePath("/notify");
  return {
    success: totalFailed === 0,
    count: totalSent,
    sent: totalSent,
    failed: totalFailed,
    skipped: totalSkipped,
    failedIds: allFailedIds,
    sampleError,
  };
}

export async function getSmsTemplates() {
  await requireAdmin();

  return await prisma.smsTemplate.findMany({
    orderBy: { name: "asc" },
  });
}

export async function updateSmsTemplate(id: string, content: string, isActive?: boolean) {
  await requireAdmin();

  await prisma.smsTemplate.update({
    where: { id },
    data: {
      content,
      ...(isActive !== undefined && { isActive }),
    },
  });
  revalidatePath("/settings");
  return { success: true };
}

export async function getSMSLogs() {
  await requireAdmin();

  return await prisma.smsLog.findMany({
    orderBy: { createdAt: "desc" },
    take: 100,
  });
}

export async function getSMSStats() {
  await requireAdmin();

  const stats = await prisma.smsLog.groupBy({
    by: ["status"],
    _count: {
      status: true,
    },
  });

  return {
    success: stats.find((s) => s.status === "success")?._count.status || 0,
    error: stats.find((s) => s.status === "error")?._count.status || 0,
  };
}

export async function refreshNotifyData() {
  await requireAdmin();

  const [logs, stats] = await Promise.all([getSMSLogs(), getSMSStats()]);
  revalidatePath("/notify");
  return { logs, stats };
}
