"use server";

import { prisma } from "@/lib/prisma";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import bcrypt from "bcryptjs";
import { revalidatePath } from "next/cache";

export async function createUser(formData: FormData) {
  const session = await getServerSession(authOptions);
  if (!session || (session.user as any).role !== "ADMIN") {
    throw new Error("Unauthorized");
  }

  const name = formData.get("name") as string;
  const email = formData.get("email") as string;
  const password = formData.get("password") as string;
  const role = formData.get("role") as string;
  const phone = formData.get("phone") as string;
  const canCreateProforma = formData.get("canCreateProforma") !== "false";
  const canCreateCustomer = formData.get("canCreateCustomer") !== "false";

  if (!name || !email || !password || !role) {
    throw new Error("Invalid input");
  }

  const passwordHash = await bcrypt.hash(password, 10);

  try {
    await prisma.user.create({
      data: {
        name,
        email,
        password: passwordHash,
        role,
        phone: phone?.trim() || null,
        canCreateProforma,
        canCreateCustomer,
      },
    });
  } catch (error: any) {
    if (error.code === 'P2002') {
      const target = error.meta?.target || [];
      if (target.includes('email')) throw new Error("This email is already registered.");
      if (target.includes('phone')) throw new Error("This phone number is already linked to an account.");
      throw new Error("Email or Phone already in use.");
    }
    throw error;
  }

  revalidatePath("/users");
}

export async function updateUserPermissions(id: string, canCreateProforma: boolean, canCreateCustomer: boolean) {
  const session = await getServerSession(authOptions);
  if (!session || (session.user as any).role !== "ADMIN") {
    throw new Error("Unauthorized");
  }

  await prisma.user.update({
    where: { id },
    data: {
      canCreateProforma,
      canCreateCustomer,
    },
  });

  revalidatePath("/users");
  return { success: true };
}

export async function updateUser(id: string, formData: FormData) {
  const session = await getServerSession(authOptions);
  if (!session || (session.user as any).role !== "ADMIN") {
    throw new Error("Unauthorized");
  }

  const name = formData.get("name") as string;
  const email = formData.get("email") as string;
  const role = formData.get("role") as string;
  const password = formData.get("password") as string;
  const phone = formData.get("phone") as string;

  const data: any = { name, email, role, phone: phone?.trim() || null };

  if (password && password.trim().length > 0) {
    data.password = await bcrypt.hash(password, 10);
  }

  try {
    await prisma.user.update({
      where: { id },
      data,
    });
  } catch (error: any) {
    if (error.code === 'P2002') {
      const target = error.meta?.target || [];
      if (target.includes('email')) throw new Error("This email is already registered to another user.");
      if (target.includes('phone')) throw new Error("This phone number is already linked to another user.");
      throw new Error("Email or Phone already in use.");
    }
    throw error;
  }

  revalidatePath("/users");
  return { success: true };
}

export async function deleteUser(id: string): Promise<
  | { success: true; reassignedCustomers: number; reassignedProformas: number }
  | { error: string }
> {
  const session = await getServerSession(authOptions);
  if (!session || (session.user as any).role !== "ADMIN") {
    return { error: "Unauthorized" };
  }

  const currentAdminId = (session.user as any).id;

  // Prevent self-deletion
  if (currentAdminId === id) {
    return { error: "You cannot delete your own account." };
  }

  try {
    const targetUser = await prisma.user.findUnique({
      where: { id },
      select: { id: true },
    });

    if (!targetUser) {
      return { error: "User not found." };
    }

    const { reassignedCustomers, reassignedProformas } = await prisma.$transaction(async (tx) => {
      const customersResult = await tx.customer.updateMany({
        where: { createdById: id },
        data: { createdById: currentAdminId },
      });

      const proformasResult = await tx.proforma.updateMany({
        where: { createdById: id },
        data: { createdById: currentAdminId },
      });

      await tx.otp.deleteMany({
        where: { userId: id },
      });

      await tx.user.delete({
        where: { id },
      });

      return {
        reassignedCustomers: customersResult.count,
        reassignedProformas: proformasResult.count,
      };
    });

    revalidatePath("/users");
    revalidatePath("/customers");
    revalidatePath("/proformas");
    revalidatePath("/dashboard");

    return {
      success: true,
      reassignedCustomers,
      reassignedProformas,
    };
  } catch (error) {
    console.error("Delete user error:", error);
    return { error: "Failed to delete user. Please try again." };
  }
}
