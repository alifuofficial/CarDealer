import React from "react";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { redirect } from "next/navigation";
import { getOrganization } from "@/lib/actions/organization";
import { SettingsClient } from "@/components/settings-client";
import { getBanks } from "@/lib/actions/banks";
import { getCompanyAccounts } from "@/lib/actions/accounts";
import { getSmsTemplates } from "@/lib/actions/marketing";

// Force dynamic rendering to ensure fresh data after deployment
export const dynamic = "force-dynamic";
export const revalidate = 0;

export default async function SettingsPage() {
  const session = await getServerSession(authOptions);
  if (!session) {
    redirect("/login");
  }

  const isAdmin = (session.user as any)?.role === "ADMIN";

  const [organization, banks, companyAccounts, smsTemplates] = await Promise.all([
    getOrganization(),
    isAdmin ? getBanks() : Promise.resolve([]),
    isAdmin ? getCompanyAccounts() : Promise.resolve([]),
    isAdmin ? getSmsTemplates() : Promise.resolve([]),
  ]);

  return (
    <SettingsClient
      organization={organization}
      banks={banks}
      companyAccounts={companyAccounts}
      smsTemplates={smsTemplates}
    />
  );
}
