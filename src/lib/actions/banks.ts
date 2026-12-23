"use server";

import { prisma } from "@/lib/prisma";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { revalidatePath } from "next/cache";

export async function createBank(formData: FormData) {
  const session = await getServerSession(authOptions);
  if (!session || (session.user as any).role !== "ADMIN") {
    throw new Error("Unauthorized");
  }

  const name = formData.get("name") as string;
  const type = formData.get("type") as string;

  if (!name || !type) throw new Error("Name and type are required");

  await prisma.bank.create({
    data: { name, type },
  });

  revalidatePath("/settings");
}

export async function deleteBank(id: string) {
  const session = await getServerSession(authOptions);
  if (!session || (session.user as any).role !== "ADMIN") {
    throw new Error("Unauthorized");
  }

  await prisma.bank.delete({ where: { id } });
  revalidatePath("/settings");
}

export async function getBanks() {
  const session = await getServerSession(authOptions);
  if (!session) {
    throw new Error("Unauthorized");
  }

  return await prisma.bank.findMany({
    orderBy: { name: "asc" },
  });
}
