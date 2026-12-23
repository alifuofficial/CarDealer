"use client";

import React, { useEffect, useRef, useState } from "react";
import { Building2, CheckCircle2, Loader2, Phone, Plus, User } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { createCustomer } from "@/lib/actions/customers";
import { toast } from "sonner";
import { cn } from "@/lib/utils";

export type CreatedCustomerSummary = {
  name: string;
  phone: string;
  type: "INDIVIDUAL" | "BUSINESS";
  createdAt: string;
};

export function formatEthiopianPhone(raw: string): string {
  const digits = raw.trim().replace(/\D/g, "");
  if (!digits) return "";
  if (digits.startsWith("0")) {
    return "251" + digits.slice(1);
  }
  if (digits.startsWith("251")) {
    return digits;
  }
  return "251" + digits;
}

export function isValidEthiopianMobile(normalized: string): boolean {
  return /^251[79]\d{8}$/.test(normalized);
}

interface CustomerFormProps {
  onSuccess?: (customer: CreatedCustomerSummary, mode: "done" | "another") => void;
  showSaveAndAnother?: boolean;
  submitLabel?: string;
}

export function CustomerForm({
  onSuccess,
  showSaveAndAnother = true,
  submitLabel = "Save Customer",
}: CustomerFormProps) {
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [type, setType] = useState<"INDIVIDUAL" | "BUSINESS">("INDIVIDUAL");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submitMode, setSubmitMode] = useState<"done" | "another">("done");

  const nameInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    nameInputRef.current?.focus();
  }, []);

  const normalizedPhone = formatEthiopianPhone(phone);
  const isPhoneValid = isValidEthiopianMobile(normalizedPhone);

  async function submitWithMode(mode: "done" | "another") {
    const trimmedName = name.trim();
    if (!trimmedName) {
      toast.error("Please enter the customer name.");
      nameInputRef.current?.focus();
      return;
    }
    if (!phone.trim()) {
      toast.error("Please enter the customer phone number.");
      return;
    }

    setSubmitMode(mode);
    setIsSubmitting(true);

    try {
      const formData = new FormData();
      formData.append("name", trimmedName);
      formData.append("phone", phone.trim());
      formData.append("type", type);

      const res = await createCustomer(formData);
      if (res?.error) {
        toast.error(res.error);
        return;
      }

      if (res?.success) {
        const summary: CreatedCustomerSummary = {
          name: trimmedName,
          phone: normalizedPhone,
          type,
          createdAt: new Date().toLocaleTimeString([], {
            hour: "2-digit",
            minute: "2-digit",
          }),
        };

        toast.success(`Customer "${trimmedName}" added`);

        if (mode === "another") {
          setName("");
          setPhone("");
          setTimeout(() => {
            nameInputRef.current?.focus();
          }, 0);
        }

        onSuccess?.(summary, mode);
      }
    } catch (error: any) {
      toast.error(error?.message || "An unexpected error occurred");
    } finally {
      setIsSubmitting(false);
    }
  }

  function handleFormSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    void submitWithMode("done");
  }

  return (
    <form onSubmit={handleFormSubmit} className="space-y-5">
      {/* Name */}
      <div className="space-y-1.5">
        <Label
          htmlFor="customer-name"
          className="text-[11px] font-bold uppercase tracking-wider text-slate-500"
        >
          Customer Name
        </Label>
        <div className="relative">
          <User className="absolute left-3 top-4 sm:top-3 h-4 w-4 text-slate-400" />
          <Input
            ref={nameInputRef}
            id="customer-name"
            name="name"
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="e.g. Abdi Mohammed or Soreti PLC"
            className="h-12 sm:h-10 pl-9 text-base sm:text-sm font-medium"
            disabled={isSubmitting}
            autoFocus
            required
          />
        </div>
      </div>

      {/* Phone */}
      <div className="space-y-1.5">
        <Label
          htmlFor="customer-phone"
          className="text-[11px] font-bold uppercase tracking-wider text-slate-500"
        >
          Phone Number
        </Label>
        <div className="flex rounded-md shadow-xs">
          <span className="inline-flex items-center gap-1 rounded-l-md border border-r-0 border-input bg-slate-50 px-3 text-xs font-bold text-slate-600">
            <Phone className="h-3.5 w-3.5 text-slate-400" />
            +251
          </span>
          <Input
            id="customer-phone"
            name="phone"
            type="tel"
            inputMode="tel"
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
            placeholder="0911 234 567 or 07..."
            className="h-12 sm:h-10 rounded-l-none text-base sm:text-sm font-medium"
            disabled={isSubmitting}
            required
          />
        </div>
        {phone.trim().length > 0 && (
          <div className="flex flex-wrap items-center justify-between gap-1 text-[11px] font-medium pt-0.5">
            <span className="text-slate-500">
              Saved as:{" "}
              <span className="font-mono font-bold text-slate-800">
                {normalizedPhone}
              </span>
            </span>
            {isPhoneValid ? (
              <span className="inline-flex items-center gap-1 text-emerald-600 font-semibold">
                <CheckCircle2 className="h-3 w-3" /> Valid mobile
              </span>
            ) : (
              <span className="text-amber-600">
                Expected 9 digits after 251 (e.g. 09... or 07...)
              </span>
            )}
          </div>
        )}
      </div>

      {/* 1-Tap Customer Type */}
      <div className="space-y-1.5">
        <Label className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
          Customer Type
        </Label>
        <div className="grid grid-cols-2 gap-3">
          <button
            type="button"
            disabled={isSubmitting}
            onClick={() => setType("INDIVIDUAL")}
            className={cn(
              "flex items-center gap-2.5 rounded-xl border p-3.5 sm:p-3 text-left transition-all",
              type === "INDIVIDUAL"
                ? "border-blue-600 bg-blue-50/70 text-blue-700 ring-1 ring-blue-600/20"
                : "border-slate-200 bg-white text-slate-600 hover:border-slate-300 hover:bg-slate-50"
            )}
          >
            <div
              className={cn(
                "flex h-8 w-8 shrink-0 items-center justify-center rounded-lg",
                type === "INDIVIDUAL"
                  ? "bg-blue-600 text-white"
                  : "bg-slate-100 text-slate-500"
              )}
            >
              <User className="h-4 w-4" />
            </div>
            <div>
              <p className="text-xs font-bold leading-none">Individual</p>
              <p className="text-[10px] opacity-75 mt-1">Personal buyer</p>
            </div>
          </button>

          <button
            type="button"
            disabled={isSubmitting}
            onClick={() => setType("BUSINESS")}
            className={cn(
              "flex items-center gap-2.5 rounded-xl border p-3.5 sm:p-3 text-left transition-all",
              type === "BUSINESS"
                ? "border-blue-600 bg-blue-50/70 text-blue-700 ring-1 ring-blue-600/20"
                : "border-slate-200 bg-white text-slate-600 hover:border-slate-300 hover:bg-slate-50"
            )}
          >
            <div
              className={cn(
                "flex h-8 w-8 shrink-0 items-center justify-center rounded-lg",
                type === "BUSINESS"
                  ? "bg-blue-600 text-white"
                  : "bg-slate-100 text-slate-500"
              )}
            >
              <Building2 className="h-4 w-4" />
            </div>
            <div>
              <p className="text-xs font-bold leading-none">Business</p>
              <p className="text-[10px] opacity-75 mt-1">Company / Fleet</p>
            </div>
          </button>
        </div>
      </div>

      {/* Actions */}
      <div className={cn("pt-2 flex flex-col gap-2.5", showSaveAndAnother && "sm:flex-row")}>
        <Button
          type="submit"
          disabled={isSubmitting}
          className="h-12 sm:h-10 flex-1 bg-blue-600 text-xs font-bold uppercase tracking-wider text-white hover:bg-blue-700 shadow-sm"
        >
          {isSubmitting && submitMode === "done" ? (
            <>
              <Loader2 className="mr-2 h-4 w-4 animate-spin" />
              Saving...
            </>
          ) : (
            submitLabel
          )}
        </Button>

        {showSaveAndAnother && (
          <Button
            type="button"
            variant="outline"
            disabled={isSubmitting}
            onClick={() => void submitWithMode("another")}
            className="h-12 sm:h-10 flex-1 border-slate-200 text-xs font-bold uppercase tracking-wider text-slate-700 hover:bg-slate-50"
          >
            {isSubmitting && submitMode === "another" ? (
              <>
                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                Saving...
              </>
            ) : (
              <>
                <Plus className="mr-1.5 h-3.5 w-3.5" />
                Save & Add Another
              </>
            )}
          </Button>
        )}
      </div>
    </form>
  );
}
