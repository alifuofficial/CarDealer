"use server";

import crypto from "crypto";
import { prisma } from "@/lib/prisma";
import { sendSMS } from "@/lib/sms";
import { sendEmail } from "@/lib/server/email";
import bcrypt from "bcryptjs";

const GENERIC_OTP_MESSAGE = "If an account exists, an OTP has been sent.";

export async function requestOtp(identifier: string) {
  const trimmedIdentifier = identifier.trim();
  if (!trimmedIdentifier) {
    return { success: true, message: GENERIC_OTP_MESSAGE };
  }

  // identifier can be email or phone
  const user = await prisma.user.findFirst({
    where: {
      OR: [
        { email: trimmedIdentifier },
        { phone: trimmedIdentifier },
      ],
    },
  });

  if (!user) {
    // Do not reveal whether the user exists
    return { success: true, message: GENERIC_OTP_MESSAGE };
  }

  const now = new Date();

  // Delete expired OTPs for this user
  await prisma.otp.deleteMany({
    where: {
      userId: user.id,
      expiresAt: { lte: now },
    },
  });

  // Simple 60-second cooldown to prevent OTP spam
  const recentOtp = await prisma.otp.findFirst({
    where: {
      userId: user.id,
      createdAt: { gt: new Date(now.getTime() - 60 * 1000) },
    },
    orderBy: { createdAt: "desc" },
  });

  if (recentOtp) {
    return { success: true, message: GENERIC_OTP_MESSAGE };
  }

  // Generate cryptographically secure 6-digit OTP
  const code = crypto.randomInt(100000, 1000000).toString();
  const expiresAt = new Date(now.getTime() + 10 * 60 * 1000); // 10 minutes expiry

  // Determine type
  const type = trimmedIdentifier.includes("@") ? "EMAIL" : "SMS";

  // Store OTP
  await prisma.otp.create({
    data: {
      userId: user.id,
      code,
      type,
      expiresAt,
    },
  });

  // Send OTP
  if (type === "EMAIL") {
    await sendEmail({
      to: user.email,
      subject: "Your Password Reset OTP",
      text: `Your OTP is: ${code}. It expires in 10 minutes.`,
      html: `
        <div style="font-family: sans-serif; padding: 20px; max-width: 400px; border: 1px solid #eee; border-radius: 12px;">
          <h2 style="color: #1e293b; margin-bottom: 8px;">Reset Password</h2>
          <p style="color: #64748b; font-size: 14px; margin-bottom: 24px;">Use the following code to reset your password. Valid for 10 minutes.</p>
          <div style="background: #f8fafc; padding: 16px; border-radius: 8px; text-align: center;">
            <span style="font-family: monospace; font-size: 32px; font-weight: 800; letter-spacing: 4px; color: #2563eb;">${code}</span>
          </div>
          <p style="color: #94a3b8; font-size: 11px; margin-top: 24px; text-align: center;">If you didn't request this, please ignore this email.</p>
        </div>
      `,
    });
  } else {
    // Send SMS
    if (user.phone) {
      await sendSMS(user.phone, `Your Soreti Car Dealer password reset OTP is: ${code}. Valid for 10 mins.`);
    }
  }

  return { success: true, message: GENERIC_OTP_MESSAGE };
}

export async function verifyOtpAndResetPassword(
  identifier: string,
  code: string,
  newPassword: string
) {
  const trimmedIdentifier = identifier.trim();
  const trimmedCode = code.trim();

  if (!trimmedIdentifier || !trimmedCode) {
    throw new Error("Invalid or expired OTP");
  }

  if (!newPassword || newPassword.length < 6) {
    throw new Error("Password must be at least 6 characters");
  }

  const user = await prisma.user.findFirst({
    where: {
      OR: [
        { email: trimmedIdentifier },
        { phone: trimmedIdentifier },
      ],
    },
  });

  if (!user) {
    throw new Error("Invalid or expired OTP");
  }

  const latestOtp = await prisma.otp.findFirst({
    where: {
      userId: user.id,
      expiresAt: { gt: new Date() },
    },
    orderBy: { createdAt: "desc" },
  });

  if (!latestOtp || latestOtp.code !== trimmedCode) {
    throw new Error("Invalid or expired OTP");
  }

  // Hash new password
  const hashedPassword = await bcrypt.hash(newPassword, 10);

  // Update user and clear all OTPs atomically
  await prisma.$transaction([
    prisma.user.update({
      where: { id: user.id },
      data: { password: hashedPassword },
    }),
    prisma.otp.deleteMany({
      where: { userId: user.id },
    }),
  ]);

  return { success: true };
}
