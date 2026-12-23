"use server";

import { prisma } from "@/lib/prisma";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { revalidatePath } from "next/cache";
import { getOrganizationSecure } from "@/lib/server/organization";
import { redirect } from "next/navigation";
import { sendSMS, replaceSmsVariables } from "@/lib/sms";
import { format } from "date-fns";
import { uploadFile } from "@/lib/storage";

const ALLOWED_EDIT_STATUSES = new Set(["DRAFT", "SENT", "CANCELLED"]);

export async function createProforma(formData: FormData) {
  const session = await getServerSession(authOptions);
  if (!session) throw new Error("Unauthorized");

  const role = (session.user as any).role;
  // Ensure the user has permission to create proformas
  if (role === "SELLER" && (session.user as any).canCreateProforma === false) {
    throw new Error("You do not have permission to create proformas. Please contact an admin.");
  }

  const customerId = formData.get("customerId") as string;
  const carUnitId = formData.get("carUnitId") as string;
  const baseAmount = parseFloat(formData.get("amount") as string);
  const paymentMethod = formData.get("paymentMethod") as string;
  const bankId = (formData.get("bankId") as string) || null;
  const advancePayment = parseFloat(formData.get("advancePayment") as string) || 0;
  const creditAmount = parseFloat(formData.get("creditAmount") as string) || 0;

  if (!customerId || !carUnitId || isNaN(baseAmount)) {
    throw new Error("Invalid input");
  }

  // Fetch Organization Settings for VAT and Expiry
  const org = await getOrganizationSecure();

  let totalPayable = baseAmount;
  const isVatEnabled = org?.isVatEnabled ?? true;
  const vatRate = org?.vatRate ?? 15.0;
  const defaultExpiryDays = org?.defaultExpiryDays ?? 15;

  if (isVatEnabled) {
    totalPayable = baseAmount * (1 + vatRate / 100);
  }

  // Calculate Expiry Date
  const expiryDate = new Date();
  expiryDate.setDate(expiryDate.getDate() + defaultExpiryDays);

  const year = new Date().getFullYear();

  const { pfNumber, customer, carUnit } = await prisma.$transaction(async (tx) => {
    const customerRecord = await tx.customer.findUnique({ where: { id: customerId } });
    if (!customerRecord) {
      throw new Error("Customer not found.");
    }

    const carUnitRecord = await tx.carUnit.findUnique({
      where: { id: carUnitId },
      include: { model: true },
    });

    if (!carUnitRecord || carUnitRecord.status !== "AVAILABLE" || carUnitRecord.isLocked) {
      throw new Error("This chassis number is unavailable, locked, reserved, or sold.");
    }

    // Generate Proforma Number atomically inside transaction
    const lastProforma = await tx.proforma.findFirst({
      where: {
        number: {
          startsWith: `PF-${year}-`,
        },
      },
      orderBy: {
        number: "desc",
      },
    });

    let nextSequence = 1;
    if (lastProforma) {
      const parts = lastProforma.number.split("-");
      const lastPart = parts[parts.length - 1];
      const lastSequence = parseInt(lastPart, 10);
      if (!isNaN(lastSequence)) {
        nextSequence = lastSequence + 1;
      }
    }

    let generatedNumber = "";
    let isUnique = false;
    while (!isUnique) {
      generatedNumber = `PF-${year}-${nextSequence.toString().padStart(4, "0")}`;
      const existing = await tx.proforma.findUnique({
        where: { number: generatedNumber },
      });
      if (!existing) {
        isUnique = true;
      } else {
        nextSequence++;
      }
    }

    await tx.proforma.create({
      data: {
        number: generatedNumber,
        customerId,
        carUnitId,
        amount: totalPayable,
        paymentMethod,
        bankId,
        advancePayment: paymentMethod === "CREDIT" ? advancePayment : totalPayable,
        creditAmount: paymentMethod === "CREDIT" ? creditAmount : 0,
        status: "DRAFT",
        expiryDate,
        createdById: (session.user as any).id,
      },
    });

    // Reserve car unit atomically with proforma creation
    await tx.carUnit.update({
      where: { id: carUnitId },
      data: { status: "RESERVED" },
    });

    return {
      pfNumber: generatedNumber,
      customer: customerRecord,
      carUnit: carUnitRecord,
    };
  });

  // Send SMS Notification after commit (non-blocking)
  if (org?.isSmsEnabled && customer.phone) {
    try {
      const template = await prisma.smsTemplate.findUnique({
        where: { name: "PROFORMA_CREATED" },
      });

      if (template && template.isActive) {
        const message = replaceSmsVariables(template.content, {
          CustomerName: customer.name.split(" - ")[0],
          ProformaNumber: pfNumber,
          CarModel: carUnit.model.name,
          Amount: totalPayable.toLocaleString(),
          ExpiryDate: format(expiryDate, "MMM dd, yyyy"),
        });
        await sendSMS(customer.phone, message);
      }
    } catch (err) {
      console.error("Proforma SMS notification failed:", err);
    }
  }

  revalidatePath("/proformas");
  revalidatePath("/cars");
  revalidatePath("/dashboard");
  redirect("/proformas");
}

export async function updateProforma(id: string, formData: FormData) {
  const session = await getServerSession(authOptions);
  if (!session || (session.user as any).role !== "ADMIN") {
    throw new Error("Unauthorized");
  }

  const existing = await prisma.proforma.findUnique({
    where: { id },
    select: { status: true },
  });

  if (!existing) {
    throw new Error("Proforma not found");
  }

  if (existing.status === "PAID" || existing.status === "UNDER_REVIEW") {
    throw new Error("This proforma is finalized or under review and cannot be edited.");
  }

  const amount = parseFloat(formData.get("amount") as string);
  const paymentMethod = formData.get("paymentMethod") as string;
  const bankId = (formData.get("bankId") as string) || null;
  const advancePayment = parseFloat(formData.get("advancePayment") as string) || 0;
  const creditAmount = parseFloat(formData.get("creditAmount") as string) || 0;
  const rawStatus = (formData.get("status") as string) || existing.status;

  if (isNaN(amount)) {
    throw new Error("Invalid amount");
  }

  if (!ALLOWED_EDIT_STATUSES.has(rawStatus)) {
    throw new Error("Invalid status update. Use payment review to mark a proforma as paid.");
  }

  const org = await getOrganizationSecure();
  const vatRate = org?.vatRate ?? 15.0;
  const isVatEnabled = org?.isVatEnabled ?? true;

  let totalPayable = amount;
  if (isVatEnabled) {
    totalPayable = amount * (1 + vatRate / 100);
  }

  await prisma.proforma.update({
    where: { id },
    data: {
      amount: totalPayable,
      paymentMethod,
      bankId,
      advancePayment: paymentMethod === "CREDIT" ? advancePayment : totalPayable,
      creditAmount: paymentMethod === "CREDIT" ? creditAmount : 0,
      status: rawStatus,
    },
  });

  revalidatePath("/proformas");
  return { success: true };
}

export async function deleteProforma(id: string) {
  const session = await getServerSession(authOptions);
  if (!session || (session.user as any).role !== "ADMIN") {
    throw new Error("Unauthorized");
  }

  const proforma = await prisma.proforma.findUnique({
    where: { id },
    select: { carUnitId: true, status: true },
  });

  if (!proforma) throw new Error("Proforma not found");

  if (proforma.status === "PAID" || proforma.status === "UNDER_REVIEW") {
    throw new Error("This proforma is finalized or under review and cannot be deleted.");
  }

  await prisma.$transaction([
    prisma.carUnit.update({
      where: { id: proforma.carUnitId },
      data: { status: "AVAILABLE" },
    }),
    prisma.proforma.delete({
      where: { id },
    }),
  ]);

  revalidatePath("/proformas");
  revalidatePath("/cars");
  revalidatePath("/dashboard");
  return { success: true };
}

export async function submitPayment(id: string, formData: FormData) {
  const session = await getServerSession(authOptions);
  const role = (session?.user as any)?.role;
  if (!session || !["ADMIN", "ACCOUNTANT", "SELLER"].includes(role)) {
    throw new Error("Unauthorized");
  }

  const existing = await prisma.proforma.findUnique({
    where: { id },
    select: { status: true },
  });

  if (!existing) {
    throw new Error("Proforma not found");
  }

  if (existing.status === "PAID" || existing.status === "UNDER_REVIEW") {
    throw new Error("This proforma is already paid or under review.");
  }

  const senderName = formData.get("senderName") as string;
  const transactionId = formData.get("transactionId") as string;
  const receivingAccountId = formData.get("receivingAccountId") as string;
  const receiptFile = formData.get("receiptFile") as File;
  const paymentType = (formData.get("paymentType") as "ADVANCE" | "INSTITUTION") || "ADVANCE";

  if (!senderName || !transactionId || !receivingAccountId) {
    throw new Error("Missing required payment details");
  }

  let receiptUrl = "UPLOADED_RECEIPT_PLACEHOLDER";

  if (receiptFile && receiptFile.size > 0) {
    receiptUrl = await uploadFile(receiptFile, `receipt-${id}-${paymentType.toLowerCase()}`);
  }

  const updateData: any = {
    status: "UNDER_REVIEW",
    updatedAt: new Date(),
  };

  if (paymentType === "ADVANCE") {
    updateData.paymentSenderName = senderName;
    updateData.paymentTransactionId = transactionId;
    updateData.paymentReceiptUrl = receiptUrl;
    updateData.receivingAccountId = receivingAccountId;
  } else {
    updateData.institutionSenderName = senderName;
    updateData.institutionTransactionId = transactionId;
    updateData.institutionReceiptUrl = receiptUrl;
    updateData.institutionReceivingAccountId = receivingAccountId;
  }

  const updatedProforma = await prisma.proforma.update({
    where: { id },
    data: updateData,
  });

  // Notify Accountants/Admins about the new submission
  try {
    const template = await prisma.smsTemplate.findUnique({
      where: { name: "PAYMENT_SUBMITTED" },
    });

    if (template?.isActive) {
      const accountants = await prisma.user.findMany({
        where: {
          role: { in: ["ADMIN", "ACCOUNTANT"] },
          phone: { not: null, notIn: [""] },
        },
        select: { phone: true, name: true },
      });

      if (accountants.length > 0) {
        // Fetch receiving bank name
        const companyAccount = await prisma.companyAccount.findUnique({
          where: { id: receivingAccountId },
        });
        const bankName = companyAccount?.bankName || "Unknown Bank";

        const message = replaceSmsVariables(template.content, {
          ProformaNumber: updatedProforma.number,
          Amount: updatedProforma.amount.toLocaleString(),
          Bank: bankName,
          Sender: senderName,
        });

        await Promise.allSettled(
          accountants.map((acc) => {
            if (acc.phone) return sendSMS(acc.phone, message);
            return Promise.resolve();
          })
        );
      }
    }
  } catch (err) {
    console.error("Accountant notification failed:", err);
  }

  revalidatePath("/proformas");
  revalidatePath("/dashboard");
  revalidatePath("/reports");
  return { success: true };
}

export async function getProforma(id: string) {
  const session = await getServerSession(authOptions);
  if (!session) throw new Error("Unauthorized");

  return await prisma.proforma.findUnique({
    where: { id },
    include: {
      customer: true,
      carUnit: {
        include: {
          model: true,
        },
      },
      bank: true,
      createdBy: true,
    },
  });
}

export async function approvePayment(id: string) {
  const session = await getServerSession(authOptions);
  const role = (session?.user as any)?.role;

  if (role !== "ADMIN" && role !== "ACCOUNTANT") {
    throw new Error("Unauthorized: Only accountants or admins can approve payments");
  }

  const proforma = await prisma.proforma.findUnique({
    where: { id },
    include: {
      customer: true,
      carUnit: {
        include: {
          model: true,
        },
      },
    },
  });
  if (!proforma) throw new Error("Proforma not found");

  let nextStatus: string;
  if (!proforma.isAdvancePaid) {
    // Approve Customer Advance
    nextStatus = proforma.paymentMethod === "CASH" ? "PAID" : "SENT";
    const ops: any[] = [
      prisma.proforma.update({
        where: { id },
        data: {
          status: nextStatus,
          isAdvancePaid: true,
          paymentVerifiedAt: new Date(),
        },
      }),
    ];
    if (nextStatus === "PAID") {
      ops.push(
        prisma.carUnit.update({
          where: { id: proforma.carUnitId },
          data: { status: "SOLD" },
        })
      );
    }
    await prisma.$transaction(ops);
  } else {
    // Approve Institutional Credit
    nextStatus = "PAID";
    await prisma.$transaction([
      prisma.proforma.update({
        where: { id },
        data: {
          status: "PAID",
          isCreditPaid: true,
          institutionVerifiedAt: new Date(),
        },
      }),
      prisma.carUnit.update({
        where: { id: proforma.carUnitId },
        data: { status: "SOLD" },
      }),
    ]);
  }

  // Send PROFORMA_PAID SMS notification after final payment (non-blocking)
  if (nextStatus === "PAID" && proforma.customer?.phone) {
    try {
      const org = await getOrganizationSecure();
      if (org?.isSmsEnabled) {
        const template = await prisma.smsTemplate.findUnique({
          where: { name: "PROFORMA_PAID" },
        });
        if (template?.isActive) {
          const message = replaceSmsVariables(template.content, {
            CustomerName: proforma.customer.name.split(" - ")[0],
            ProformaNumber: proforma.number,
            CarModel: proforma.carUnit?.model?.name || "",
            Amount: proforma.amount.toLocaleString(),
          });
          await sendSMS(proforma.customer.phone, message);
        }
      }
    } catch (err) {
      console.error("PROFORMA_PAID SMS notification failed:", err);
    }
  }

  revalidatePath("/proformas");
  revalidatePath("/cars");
  revalidatePath("/dashboard");
  revalidatePath("/reports");
}

export async function rejectPayment(id: string) {
  const session = await getServerSession(authOptions);
  const role = (session?.user as any)?.role;

  if (role !== "ADMIN" && role !== "ACCOUNTANT") {
    throw new Error("Unauthorized: Only accountants or admins can reject payments");
  }

  const proforma = await prisma.proforma.findUnique({ where: { id } });
  if (!proforma) throw new Error("Proforma not found");

  if (!proforma.isAdvancePaid) {
    // Reject Customer Advance
    await prisma.proforma.update({
      where: { id },
      data: {
        status: "REJECTED",
        paymentSenderName: null,
        paymentTransactionId: null,
        paymentReceiptUrl: null,
        receivingAccountId: null,
      },
    });
  } else {
    // Reject Institutional Credit
    await prisma.proforma.update({
      where: { id },
      data: {
        status: "REJECTED",
        institutionSenderName: null,
        institutionTransactionId: null,
        institutionReceiptUrl: null,
        institutionReceivingAccountId: null,
      },
    });
  }

  revalidatePath("/proformas");
  revalidatePath("/dashboard");
  revalidatePath("/reports");
}
