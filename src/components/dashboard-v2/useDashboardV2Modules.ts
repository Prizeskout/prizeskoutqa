import { useEffect, useState } from "react";
import type { DashboardV2OrderModule, DashboardV2PromotionModule } from "@/server/core/dashboard-v2-modules";
import type { DashboardV2PlatformDemoPayload } from "@/server/core/dashboard-v2-platform-demo";
import { dashboardV2WindowQuery, useDashboardV2Window } from "./useDashboardV2Period";
import { useMerchantCredentials } from "@/lib/merchant-session";

// The controlled demonstration payload never changes between pages, so it is kept for
// this tab and shown at once on the next page. Live order and promotion records are not kept.
export const PLATFORM_DEMO_CACHED = "prizeskout:platform-demo-cached";
const demoKey = (merchantId: string) => `prizeskout:v2-platform-demo:${merchantId}`;
export function readCachedDemo(merchantId: string | null | undefined): DashboardV2PlatformDemoPayload | null {
  if (typeof window === "undefined" || !merchantId) return null;
  try { const raw = window.sessionStorage.getItem(demoKey(merchantId)); return raw ? JSON.parse(raw) as DashboardV2PlatformDemoPayload : null; } catch { return null; }
}

export function useDashboardV2Modules() {
  const query = dashboardV2WindowQuery(useDashboardV2Window());
  const { credentials, resolving } = useMerchantCredentials();
  const [value, setValue] = useState<{ loading: boolean; order: DashboardV2OrderModule | null; promotions: DashboardV2PromotionModule | null; platformDemo: DashboardV2PlatformDemoPayload | null }>({ loading: true, order: null, promotions: null, platformDemo: null });
  useEffect(() => { const merchantId = credentials.merchant_id, accessCode = credentials.access_code; if (resolving) return; if (!merchantId || !accessCode) { setValue({ loading: false, order: null, promotions: null, platformDemo: null }); return; } const cachedDemo = readCachedDemo(merchantId); if (cachedDemo) setValue((current) => current.platformDemo ? current : { ...current, platformDemo: cachedDemo }); const controller = new AbortController(); void fetch(`/api/dashboard/v2/modules?${query}`, { headers: { "X-Merchant-Id": merchantId, "X-Access-Code": accessCode }, cache: "no-store", signal: controller.signal }).then(async (response) => { const body = await response.json() as { order_automation?: DashboardV2OrderModule; promotions?: DashboardV2PromotionModule; platform_demo?: DashboardV2PlatformDemoPayload }; if (!response.ok) throw new Error(); setValue({ loading: false, order: body.order_automation ?? null, promotions: body.promotions ?? null, platformDemo: body.platform_demo ?? null }); try { if (body.platform_demo) { window.sessionStorage.setItem(demoKey(merchantId), JSON.stringify(body.platform_demo)); window.dispatchEvent(new Event(PLATFORM_DEMO_CACHED)); } else window.sessionStorage.removeItem(demoKey(merchantId)); } catch { /* storage full or blocked */ } }).catch(() => { if (!controller.signal.aborted) setValue({ loading: false, order: null, promotions: null, platformDemo: null }); }); return () => controller.abort(); }, [credentials.access_code, credentials.merchant_id, query, resolving]);
  return value;
}
