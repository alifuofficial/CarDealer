"use client";

import React from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useSession } from "next-auth/react";
import {
  BarChart3,
  FileText,
  LayoutDashboard,
  Menu,
  Plus,
  Settings,
  Users,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { useSidebar } from "@/components/ui/sidebar";
import { NewCustomerDialog } from "@/app/(dashboard)/customers/new-customer-dialog";

export function MobileBottomNav() {
  const { data: session } = useSession();
  const pathname = usePathname();
  const { setOpenMobile } = useSidebar();

  const role = (session?.user as any)?.role as string | undefined;
  const canCreateCustomer =
    role === "ADMIN" ||
    (role === "SELLER" && (session?.user as any)?.canCreateCustomer !== false);

  const isDashboard = pathname === "/dashboard";
  const isCustomers = pathname === "/customers" || pathname.startsWith("/customers/");
  const isReports = pathname === "/reports" || pathname.startsWith("/reports/");
  const isProformas = pathname === "/proformas" || pathname.startsWith("/proformas/");
  const isSettings = pathname === "/settings";

  return (
    <nav
      aria-label="Mobile navigation"
      className="fixed bottom-0 inset-x-0 z-40 border-t border-slate-200/90 bg-white/95 backdrop-blur-md pb-[env(safe-area-inset-bottom)] md:hidden shadow-[0_-4px_20px_rgba(15,23,42,0.06)]"
    >
      <div className="grid grid-cols-5 h-16 items-center px-1">
        {/* Home */}
        <Link
          href="/dashboard"
          className={cn(
            "flex flex-col items-center justify-center gap-1 py-1.5 rounded-xl transition-colors",
            isDashboard ? "text-blue-600 font-bold" : "text-slate-500 active:bg-slate-100"
          )}
        >
          <LayoutDashboard className="h-5 w-5" />
          <span className="text-[10px] leading-none">Home</span>
        </Link>

        {/* Customers (ADMIN/SELLER) or Reports (ACCOUNTANT) */}
        {role === "ACCOUNTANT" ? (
          <Link
            href="/reports"
            className={cn(
              "flex flex-col items-center justify-center gap-1 py-1.5 rounded-xl transition-colors",
              isReports ? "text-blue-600 font-bold" : "text-slate-500 active:bg-slate-100"
            )}
          >
            <BarChart3 className="h-5 w-5" />
            <span className="text-[10px] leading-none">Reports</span>
          </Link>
        ) : (
          <Link
            href="/customers"
            className={cn(
              "flex flex-col items-center justify-center gap-1 py-1.5 rounded-xl transition-colors",
              isCustomers ? "text-blue-600 font-bold" : "text-slate-500 active:bg-slate-100"
            )}
          >
            <Users className="h-5 w-5" />
            <span className="text-[10px] leading-none">Customers</span>
          </Link>
        )}

        {/* Center Primary Action */}
        <div className="flex flex-col items-center justify-center">
          {canCreateCustomer ? (
            <NewCustomerDialog
              trigger={
                <button
                  type="button"
                  aria-label="Add Customer"
                  className="flex flex-col items-center justify-center gap-0.5 -mt-4"
                >
                  <span className="flex h-12 w-12 items-center justify-center rounded-full bg-blue-600 text-white shadow-lg shadow-blue-600/30 ring-4 ring-white active:scale-95 transition-transform">
                    <Plus className="h-6 w-6" />
                  </span>
                  <span className="text-[10px] font-bold text-blue-600 leading-none">
                    Add
                  </span>
                </button>
              }
            />
          ) : (
            <Link
              href="/settings"
              className={cn(
                "flex flex-col items-center justify-center gap-1 py-1.5 rounded-xl transition-colors",
                isSettings ? "text-blue-600 font-bold" : "text-slate-500 active:bg-slate-100"
              )}
            >
              <Settings className="h-5 w-5" />
              <span className="text-[10px] leading-none">Settings</span>
            </Link>
          )}
        </div>

        {/* Proformas */}
        <Link
          href="/proformas"
          className={cn(
            "flex flex-col items-center justify-center gap-1 py-1.5 rounded-xl transition-colors",
            isProformas ? "text-blue-600 font-bold" : "text-slate-500 active:bg-slate-100"
          )}
        >
          <FileText className="h-5 w-5" />
          <span className="text-[10px] leading-none">Proformas</span>
        </Link>

        {/* Menu Drawer */}
        <button
          type="button"
          onClick={() => setOpenMobile(true)}
          className="flex flex-col items-center justify-center gap-1 py-1.5 rounded-xl text-slate-500 active:bg-slate-100 transition-colors"
        >
          <Menu className="h-5 w-5" />
          <span className="text-[10px] leading-none">Menu</span>
        </button>
      </div>
    </nav>
  );
}
