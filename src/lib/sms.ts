import { prisma } from "./prisma";
import { getOrganizationSecure } from "./server/organization";

export type SendSmsOptions = {
  org?: { isSmsEnabled: boolean; smsApiKey: string } | null;
  skipLog?: boolean;
};

export type SendSmsBatchResult = {
  ok: boolean;
  status: "success" | "error" | "skipped";
  to: string;
  message: string;
  providerResponse: string;
  data?: any;
};

/**
 * Normalizes an Ethiopian phone number to 251... digits-only format.
 */
export function normalizeEthiopianMsisdn(to: string): string {
  const digits = to.replace(/\D/g, "");
  if (!digits) return "";
  if (digits.startsWith("0")) {
    return "251" + digits.substring(1);
  }
  if (!digits.startsWith("251")) {
    return "251" + digits;
  }
  return digits;
}

/**
 * Sends an SMS using SMSEthiopia.et API
 * @param to Recipient phone number (e.g. 251911234567)
 * @param text Message content
 * @param options Optional cached org settings and skipLog flag for high-volume batching
 */
export async function sendSMS(
  to: string,
  text: string,
  options?: SendSmsOptions
) {
  const org = options && "org" in options ? options.org : await getOrganizationSecure();
  const msisdn = normalizeEthiopianMsisdn(to);

  if (!org?.isSmsEnabled || !org.smsApiKey) {
    console.log("SMS skipped: Not enabled or missing API key");
    if (options?.skipLog) {
      return {
        ok: false,
        status: "skipped",
        to: msisdn,
        message: text,
        providerResponse: "SMS not enabled or missing API key",
      } satisfies SendSmsBatchResult;
    }
    return { status: "skipped", message: "SMS not enabled" };
  }

  if (!msisdn) {
    if (options?.skipLog) {
      return {
        ok: false,
        status: "skipped",
        to: "",
        message: text,
        providerResponse: "Invalid or empty phone number",
      } satisfies SendSmsBatchResult;
    }
    return { status: "error", message: "Invalid phone number" };
  }

  try {
    const response = await fetch("https://smsethiopia.et/api/sms/send", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        KEY: org.smsApiKey,
      },
      body: JSON.stringify({
        msisdn,
        text,
      }),
      signal: AbortSignal.timeout(15000),
    });

    let data: any = {};
    const textResponse = await response.text();
    try {
      data = JSON.parse(textResponse);
    } catch {
      data = { raw: textResponse };
    }

    // Robust status check: some providers use "success", some "sent", or just 200 OK
    const statusStr = (data.status || "").toString().toLowerCase();
    const isSuccess =
      statusStr === "success" ||
      statusStr === "sent" ||
      (response.ok && statusStr !== "error" && statusStr !== "failed");

    const providerResponse = textResponse
      ? textResponse.substring(0, 500)
      : `HTTP ${response.status} ${response.statusText}`;

    if (options?.skipLog) {
      return {
        ok: isSuccess,
        status: isSuccess ? "success" : "error",
        to: msisdn,
        message: text,
        providerResponse,
        data,
      } satisfies SendSmsBatchResult;
    }

    await prisma.smsLog.create({
      data: {
        to: msisdn,
        message: text,
        status: isSuccess ? "success" : "error",
        providerResponse,
      },
    });

    return data;
  } catch (error) {
    console.error("SMS Ethiopia Error:", error);
    const providerResponse =
      error instanceof Error ? error.message.substring(0, 500) : "Unknown fetch error";

    if (options?.skipLog) {
      return {
        ok: false,
        status: "error",
        to: msisdn,
        message: text,
        providerResponse,
      } satisfies SendSmsBatchResult;
    }

    await prisma.smsLog.create({
      data: {
        to: msisdn,
        message: text,
        status: "error",
        providerResponse,
      },
    });

    throw error;
  }
}

/**
 * Replaces placeholders in SMS templates with actual data
 */
export function replaceSmsVariables(template: string, variables: Record<string, string>) {
  let result = template;
  for (const [key, value] of Object.entries(variables)) {
    // Replace both [Key] and [key] formats
    result = result.replace(new RegExp(`\\[${key}\\]`, "gi"), value || "");
  }
  return result;
}
