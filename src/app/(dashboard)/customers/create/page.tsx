"use client";

import React, { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowLeft, Building2, CheckCircle2, Phone, User, UserPlus, Users } from "lucide-react";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { buttonVariants } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import {
  CustomerForm,
  type CreatedCustomerSummary,
} from "@/components/customer-form";

export default function CreateCustomerPage() {
  const router = useRouter();
  const [recentAdded, setRecentAdded] = useState<CreatedCustomerSummary[]>([]);

  return (
    <div className="max-w-5xl mx-auto space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-black tracking-tight text-slate-900">
            Quick Add Customers
          </h1>
          <p className="text-sm font-medium text-slate-500">
            Register walk-in or phone leads rapidly — use Save &amp; Add Another for back-to-back entry.
          </p>
        </div>
        <Link
          href="/customers"
          className={cn(
            buttonVariants({ variant: "outline", size: "sm" }),
            "h-9 gap-1.5 text-xs font-bold w-fit"
          )}
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          View All Customers
        </Link>
      </div>

      {/* Two-Column Rapid Entry Layout */}
      <div className="grid grid-cols-1 lg:grid-cols-5 gap-6">
        <Card className="lg:col-span-3 border shadow-sm">
          <CardHeader className="pb-4">
            <div className="flex items-center gap-2 text-blue-600">
              <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-blue-50">
                <UserPlus className="h-4 w-4" />
              </div>
              <div>
                <CardTitle className="text-base font-bold text-slate-900">
                  Customer Details
                </CardTitle>
                <CardDescription className="text-xs">
                  Ethiopian phone numbers are automatically formatted to 251...
                </CardDescription>
              </div>
            </div>
          </CardHeader>
          <CardContent>
            <CustomerForm
              showSaveAndAnother={true}
              onSuccess={(customer, mode) => {
                setRecentAdded((prev) => [customer, ...prev]);
                router.refresh();
                if (mode === "done") {
                  router.push("/customers");
                }
              }}
            />
          </CardContent>
        </Card>

        <Card className="lg:col-span-2 border shadow-sm flex flex-col">
          <CardHeader className="pb-3">
            <div className="flex items-center justify-between">
              <CardTitle className="text-sm font-bold text-slate-900 flex items-center gap-2">
                <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                Added This Session
              </CardTitle>
              <Badge variant="secondary" className="text-[10px] font-black">
                {recentAdded.length}
              </Badge>
            </div>
            <CardDescription className="text-xs">
              Live log of leads saved during this session.
            </CardDescription>
          </CardHeader>
          <CardContent className="flex-1">
            {recentAdded.length === 0 ? (
              <div className="h-full min-h-[180px] flex flex-col items-center justify-center rounded-xl border border-dashed border-slate-200 bg-slate-50/50 p-6 text-center">
                <Users className="h-8 w-8 text-slate-300 mb-2" />
                <p className="text-xs font-bold text-slate-600">
                  Ready for rapid entry
                </p>
                <p className="text-[11px] text-slate-400 mt-1 max-w-[220px]">
                  Tip: Click <span className="font-semibold text-slate-600">Save &amp; Add Another</span> to stay on this screen and add multiple leads in seconds.
                </p>
              </div>
            ) : (
              <div className="space-y-2.5 max-h-[340px] overflow-y-auto pr-1">
                {recentAdded.map((c, idx) => (
                  <div
                    key={`${c.phone}-${idx}`}
                    className="flex items-center justify-between gap-3 rounded-xl border border-slate-100 bg-slate-50/60 p-3"
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-white border border-slate-200 text-slate-600">
                        {c.type === "BUSINESS" ? (
                          <Building2 className="h-3.5 w-3.5" />
                        ) : (
                          <User className="h-3.5 w-3.5" />
                        )}
                      </div>
                      <div className="min-w-0">
                        <p className="text-xs font-bold text-slate-900 truncate">
                          {c.name}
                        </p>
                        <p className="text-[10px] font-mono font-medium text-slate-500 flex items-center gap-1 mt-0.5">
                          <Phone className="h-2.5 w-2.5" />
                          {c.phone}
                        </p>
                      </div>
                    </div>
                    <div className="text-right shrink-0">
                      <Badge
                        variant="outline"
                        className="text-[9px] font-bold uppercase px-1.5 py-0"
                      >
                        {c.type}
                      </Badge>
                      <p className="text-[9px] text-slate-400 mt-1">
                        {c.createdAt}
                      </p>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
