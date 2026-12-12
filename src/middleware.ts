import { NextResponse, type NextRequest } from "next/server";
import { SESSION_COOKIE_NAME } from "@/lib/constants";

/**
 * Ultra-thin Edge Middleware (<0.2ms CPU, ZERO D1 queries):
 * 1. Enforces X-Robots-Tag: noindex, nofollow on /admin/* and /api/*
 * 2. Fast-redirects unauthenticated /admin/* navigation when session cookie is missing or expired.
 *    Full HMAC + D1 session check runs in /admin/layout.tsx & /api/admin/* handlers.
 */
export function middleware(request: NextRequest) {
  const { pathname } = request.nextUrl;

  if (pathname.startsWith("/api/")) {
    const response = NextResponse.next();
    response.headers.set("X-Robots-Tag", "noindex, nofollow");
    return response;
  }

  if (pathname.startsWith("/admin")) {
    if (!pathname.startsWith("/admin/login")) {
      const token = request.cookies.get(SESSION_COOKIE_NAME)?.value;
      if (!token) {
        const loginUrl = new URL("/admin/login", request.url);
        loginUrl.searchParams.set("next", pathname);
        return NextResponse.redirect(loginUrl);
      }

      const parts = token.split(".");
      const expiresAt = parts.length === 3 ? Number(parts[1]) : 0;
      const nowSec = Math.floor(Date.now() / 1000);
      if (!Number.isInteger(expiresAt) || expiresAt <= nowSec) {
        const loginUrl = new URL("/admin/login", request.url);
        return NextResponse.redirect(loginUrl);
      }
    }

    const response = NextResponse.next();
    response.headers.set("X-Robots-Tag", "noindex, nofollow");
    return response;
  }

  return NextResponse.next();
}

export const config = {
  matcher: ["/admin/:path*", "/api/:path*"],
};

