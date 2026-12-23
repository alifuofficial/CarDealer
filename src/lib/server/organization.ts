import { prisma } from "@/lib/prisma";

/**
 * Server-only helper to retrieve organization settings including secrets.
 * Must NEVER be exported from a "use server" module.
 */
export async function getOrganizationSecure() {
  return await prisma.organization.findUnique({
    where: { id: "singleton" },
  });
}
