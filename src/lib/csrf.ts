/**
 * Validates Origin/Referer headers on state-mutating /api/admin/* requests
 * to defend against Cross-Site Request Forgery alongside SameSite=Lax cookies.
 */
export function verifyCsrfOrigin(request: Request): boolean {
  const method = request.method.toUpperCase();
  if (method === "GET" || method === "HEAD" || method === "OPTIONS") {
    return true;
  }

  const host = request.headers.get("x-forwarded-host") || request.headers.get("host");
  if (!host) return false;

  const origin = request.headers.get("origin");
  if (origin) {
    try {
      const originHost = new URL(origin).host;
      return originHost.toLowerCase() === host.toLowerCase();
    } catch {
      return false;
    }
  }

  const referer = request.headers.get("referer");
  if (referer) {
    try {
      const refererHost = new URL(referer).host;
      return refererHost.toLowerCase() === host.toLowerCase();
    } catch {
      return false;
    }
  }

  return false;
}

