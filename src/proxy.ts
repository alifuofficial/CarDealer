import { withAuth } from "next-auth/middleware";
import { NextResponse } from "next/server";

/**
 * Stitch Next.js Proxy Middleware
 * Handles global authentication and role-based access control.
 */
export default withAuth(
  function middleware(req) {
    const token = req.nextauth.token;
    const pathname = req.nextUrl.pathname;
    const role = token?.role as string | undefined;

    const isAdminOnly =
      pathname.startsWith("/users") ||
      pathname.startsWith("/cars") ||
      pathname.startsWith("/notify");

    // Enforce ADMIN role for admin-only sections
    if (isAdminOnly && role !== "ADMIN") {
      return NextResponse.redirect(new URL("/dashboard", req.url));
    }

    return NextResponse.next();
  },
  {
    callbacks: {
      authorized: ({ token }) => !!token,
    },
    pages: {
      signIn: "/login",
    },
  }
);

export const config = {
  matcher: [
    "/dashboard/:path*",
    "/customers/:path*",
    "/proformas",
    "/proformas/((?!verify).*)",
    "/reports/:path*",
    "/settings/:path*",
    "/cars/:path*",
    "/users/:path*",
    "/notify/:path*",
    "/api/((?!auth|uploads).*)",
  ],
};
