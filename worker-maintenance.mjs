const safeMethods = new Set(["GET", "HEAD", "OPTIONS"]);
const mutationRoots = [
  "/api/development",
  "/development",
  "/register",
  "/sign-in",
  "/account",
  "/settings",
  "/broker",
  "/paper",
  "/paper-trades",
  "/execution",
  "/expert",
  "/admin"
];

function under(path, root) {
  return path === root || path.startsWith(root + "/");
}

function decodedPath(request) {
  try {
    return decodeURIComponent(new URL(request.url).pathname);
  } catch {
    return null;
  }
}

function maintenanceEnabled(value) {
  if (value === undefined) return false;
  const normalized = String(value).trim();
  return normalized !== "" && normalized !== "false";
}

export function isMaintenanceMutation(request) {
  if (safeMethods.has(request.method.toUpperCase())) {
    return false;
  }
  const path = decodedPath(request);
  if (path === null) {
    return true;
  }
  return mutationRoots.some((root) => under(path, root));
}

/**
 * Cloudflare runtime maintenance boundary.
 *
 * Missing/blank/exact-lowercase "false" leaves requests unchanged.
 * Any other configured value is fail-closed for unsafe private mutations.
 */
export function checkWorkerMaintenance(request, env) {
  if (!isMaintenanceMutation(request)) return null;
  if (!maintenanceEnabled(env?.NIVEDGE_MAINTENANCE_MODE)) return null;

  return Response.json(
    { error: "maintenance_mode" },
    {
      status: 503,
      headers: {
        "Cache-Control": "private, no-store",
        "Retry-After": "60",
        "Vary": "Cookie",
        "X-Content-Type-Options": "nosniff"
      }
    }
  );
}
