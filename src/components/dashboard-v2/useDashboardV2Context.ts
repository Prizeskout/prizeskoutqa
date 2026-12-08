import { useEffect, useState } from "react";
import type { DashboardV2Context } from "@/server/core/dashboard-v2-context";
import { supabase } from "@/integrations/supabase/client";
import { useMerchantCredentials } from "@/lib/merchant-session";

// The scope labels (merchant, brand, location, currency, demo flag) are kept for this tab
// only, so the top bar can show them at once on the next page while they are re-checked.
// No financial figures are kept here.
const cacheKey = (merchantId: string) => `prizeskout:v2-context:${merchantId}`;

function readCachedContext(merchantId: string | null | undefined): DashboardV2Context | null {
  if (typeof window === "undefined" || !merchantId) return null;
  try {
    const raw = window.sessionStorage.getItem(cacheKey(merchantId));
    return raw ? (JSON.parse(raw) as DashboardV2Context) : null;
  } catch {
    return null;
  }
}

export function useDashboardV2Context(): DashboardV2Context | null {
  const [context, setContext] = useState<DashboardV2Context | null>(null);
  const { credentials, resolving } = useMerchantCredentials();
  useEffect(() => {
    const merchantId = credentials.merchant_id, accessCode = credentials.access_code;
    if (resolving || !merchantId || !accessCode) return;
    const cached = readCachedContext(merchantId);
    if (cached) setContext((current) => current ?? cached);
    const controller = new AbortController();
    void supabase.auth.getSession().then(({ data }) => fetch("/api/dashboard/v2/context", { headers: { "X-Merchant-Id": merchantId, "X-Access-Code": accessCode, ...(data.session?.access_token ? { Authorization: `Bearer ${data.session.access_token}` } : {}) }, cache: "no-store", signal: controller.signal }))
      .then(async (response) => {
        const body = await response.json().catch(() => ({})) as { context?: DashboardV2Context };
        if (response.ok && body.context) {
          setContext(body.context);
          try { window.sessionStorage.setItem(cacheKey(merchantId), JSON.stringify(body.context)); } catch { /* storage full or blocked */ }
        }
      })
      .catch(() => undefined);
    return () => controller.abort();
  }, [credentials.access_code, credentials.merchant_id, resolving]);
  return context;
}
