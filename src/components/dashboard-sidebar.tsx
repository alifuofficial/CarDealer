"use client";

import {
  LayoutDashboard,
  Car,
  Users,
  UserPlus,
  PlusCircle,
  LogOut,
  Settings,
  FileText,
  Shield,
  Bell,
  BarChart3,
  Plus,
} from "lucide-react";
import { useSession, signOut } from "next-auth/react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { cn } from "@/lib/utils";
import { useOrganization } from "@/components/organization-provider";
import { NewCustomerDialog } from "@/app/(dashboard)/customers/new-customer-dialog";
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarHeader,
  SidebarMenu,
  SidebarMenuItem,
  SidebarMenuButton,
  SidebarGroup,
  SidebarGroupLabel,
  SidebarGroupContent,
  useSidebar,
} from "@/components/ui/sidebar";

type NavItem = {
  title: string;
  href: string;
  icon: React.ComponentType<{ className?: string }>;
  roles: string[];
  matchPrefix?: boolean;
  requiresCreateCustomer?: boolean;
};

type NavGroup = {
  label: string;
  items: NavItem[];
};

const NAV_GROUPS: NavGroup[] = [
  {
    label: "Overview",
    items: [
      {
        title: "Dashboard",
        href: "/dashboard",
        icon: LayoutDashboard,
        roles: ["ADMIN", "SELLER", "ACCOUNTANT"],
      },
    ],
  },
  {
    label: "Sales & CRM",
    items: [
      {
        title: "Customers",
        href: "/customers",
        icon: Users,
        roles: ["ADMIN", "SELLER"],
      },
      {
        title: "Quick Add",
        href: "/customers/create",
        icon: UserPlus,
        roles: ["ADMIN", "SELLER"],
        requiresCreateCustomer: true,
      },
      {
        title: "Proformas",
        href: "/proformas",
        icon: FileText,
        roles: ["ADMIN", "SELLER", "ACCOUNTANT"],
        matchPrefix: true,
      },
    ],
  },
  {
    label: "Inventory",
    items: [
      {
        title: "Car Inventory",
        href: "/cars",
        icon: Car,
        roles: ["ADMIN"],
      },
      {
        title: "Import Cars",
        href: "/cars/import",
        icon: PlusCircle,
        roles: ["ADMIN"],
      },
    ],
  },
  {
    label: "Analytics & Outreach",
    items: [
      {
        title: "Reports",
        href: "/reports",
        icon: BarChart3,
        roles: ["ADMIN", "ACCOUNTANT"],
      },
      {
        title: "SMS & Notify",
        href: "/notify",
        icon: Bell,
        roles: ["ADMIN"],
      },
    ],
  },
  {
    label: "Administration",
    items: [
      {
        title: "Users",
        href: "/users",
        icon: Shield,
        roles: ["ADMIN"],
      },
      {
        title: "Settings",
        href: "/settings",
        icon: Settings,
        roles: ["ADMIN", "SELLER", "ACCOUNTANT"],
      },
    ],
  },
];

export function DashboardSidebar() {
  const { data: session } = useSession();
  const { state, isMobile, setOpenMobile } = useSidebar();
  const { organization } = useOrganization();
  const pathname = usePathname();

  const role = (session?.user as any)?.role as string | undefined;
  const canCreateCustomer =
    role === "ADMIN" ||
    (role === "SELLER" && (session?.user as any)?.canCreateCustomer !== false);

  const isCollapsed = state === "collapsed";
  const userName = session?.user?.name || "User";
  const initials = userName
    .split(" ")
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase())
    .join("");

  const visibleGroups = NAV_GROUPS.map((group) => ({
    ...group,
    items: group.items.filter((item) => {
      if (!role || !item.roles.includes(role)) return false;
      if (item.requiresCreateCustomer && !canCreateCustomer) return false;
      return true;
    }),
  })).filter((group) => group.items.length > 0);

  return (
    <Sidebar variant="inset" collapsible="icon" className="border-r border-slate-200/80 bg-white">
      <SidebarHeader className="gap-3 p-3">
        {/* Brand */}
        <Link
          href="/dashboard"
          onClick={() => {
            if (isMobile) setOpenMobile(false);
          }}
          className={cn(
            "flex items-center gap-2.5 rounded-xl px-1.5 py-1 transition-colors hover:bg-slate-50",
            isCollapsed && "justify-center px-0"
          )}
        >
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-slate-900 text-white shadow-sm overflow-hidden">
            {organization?.logoUrl ? (
              <img
                src={organization.logoUrl}
                alt="Logo"
                className="h-full w-full object-contain p-1"
              />
            ) : (
              <Car className="h-4.5 w-4.5" />
            )}
          </div>
          {!isCollapsed && (
            <div className="min-w-0">
              <p className="truncate text-sm font-black tracking-tight text-slate-900 uppercase leading-none">
                {organization?.siteTitle || "CarDealer"}
              </p>
              <p className="mt-1 text-[10px] font-bold uppercase tracking-widest text-slate-400 leading-none">
                Dealership Portal
              </p>
            </div>
          )}
        </Link>

        {/* Primary Quick-Add Customer CTA */}
        {canCreateCustomer && (
          <NewCustomerDialog
            trigger={
              <button
                type="button"
                title="Add Customer"
                className={cn(
                  "flex items-center justify-center gap-2 rounded-xl bg-blue-600 text-white font-bold shadow-sm shadow-blue-200 transition-all hover:bg-blue-700 active:scale-[0.98]",
                  isCollapsed ? "mx-auto h-9 w-9" : "h-10 w-full px-3 text-xs uppercase tracking-wider"
                )}
              >
                <Plus className="h-4 w-4 shrink-0" />
                {!isCollapsed && <span>Add Customer</span>}
              </button>
            }
          />
        )}
      </SidebarHeader>

      <SidebarContent className="px-2 py-1 gap-1">
        {visibleGroups.map((group) => (
          <SidebarGroup key={group.label} className="py-1.5">
            {!isCollapsed && (
              <SidebarGroupLabel className="px-2.5 text-[10px] font-black uppercase tracking-[0.18em] text-slate-400 mb-0.5">
                {group.label}
              </SidebarGroupLabel>
            )}
            <SidebarGroupContent>
              <SidebarMenu className="gap-0.5">
                {group.items.map((item) => {
                  const isActive = item.matchPrefix
                    ? pathname === item.href || pathname.startsWith(item.href + "/")
                    : pathname === item.href;

                  return (
                    <SidebarMenuItem key={item.href}>
                      <SidebarMenuButton
                        render={
                          <Link
                            href={item.href}
                            onClick={() => {
                              if (isMobile) setOpenMobile(false);
                            }}
                          >
                            <item.icon className="h-4 w-4 shrink-0" />
                            {!isCollapsed && (
                              <span className="text-xs font-semibold truncate">
                                {item.title}
                              </span>
                            )}
                          </Link>
                        }
                        isActive={isActive}
                        tooltip={item.title}
                        className={cn(
                          "h-9 rounded-xl px-2.5 transition-all",
                          isActive
                            ? "bg-blue-600 text-white shadow-sm shadow-blue-200 hover:bg-blue-600 hover:text-white data-[active=true]:bg-blue-600 data-[active=true]:text-white"
                            : "text-slate-600 hover:bg-slate-100 hover:text-slate-900"
                        )}
                      />
                    </SidebarMenuItem>
                  );
                })}
              </SidebarMenu>
            </SidebarGroupContent>
          </SidebarGroup>
        ))}
      </SidebarContent>

      <SidebarFooter className="border-t border-slate-100 p-3 gap-2">
        {!isCollapsed && (
          <div className="flex items-center gap-2.5 rounded-xl bg-slate-50 p-2 border border-slate-100">
            <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-blue-50 text-blue-700 text-[11px] font-black border border-blue-100">
              {initials || "U"}
            </div>
            <div className="min-w-0 flex-1">
              <p className="truncate text-xs font-bold text-slate-900 leading-none">
                {userName}
              </p>
              <span className="mt-1 inline-block rounded bg-white px-1.5 py-0.5 text-[9px] font-black uppercase tracking-wider text-slate-500 border border-slate-200/70 leading-none">
                {role || "USER"}
              </span>
            </div>
          </div>
        )}
        <SidebarMenu>
          <SidebarMenuItem>
            <SidebarMenuButton
              tooltip="Logout"
              onClick={() => signOut({ callbackUrl: "/login" })}
              className="h-9 rounded-xl px-2.5 text-red-600 hover:bg-red-50 hover:text-red-700 font-semibold"
            >
              <LogOut className="h-4 w-4 shrink-0" />
              {!isCollapsed && <span className="text-xs">Logout</span>}
            </SidebarMenuButton>
          </SidebarMenuItem>
        </SidebarMenu>
      </SidebarFooter>
    </Sidebar>
  );
}
