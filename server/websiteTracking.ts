import { and, eq, isNull } from "drizzle-orm";
import { z } from "zod";
import {
  analyticsTokens,
  clientProjects,
  pageViews,
  heatmapClicks,
} from "../drizzle/schema";
import { getDb } from "./db";

export function websiteOrigins(domain: string | null) {
  if (!domain) return [];
  try {
    const site = new URL(domain.includes("://") ? domain : `https://${domain}`);
    if (
      site.protocol !== "https:" ||
      site.username ||
      site.password ||
      site.port ||
      !/^(?:[a-z0-9](?:[a-z0-9-]*[a-z0-9])?\.)+[a-z]{2,}$/i.test(site.hostname)
    )
      return [];
    const host = site.hostname.toLowerCase();
    return [
      `https://${host}`,
      `https://${host.startsWith("www.") ? host.slice(4) : "www." + host}`,
    ];
  } catch {
    return [];
  }
}

export const publicPath = z
  .string()
  .max(150)
  .refine(
    path =>
      path === "/" ||
      (path.startsWith("/") &&
        path
          .slice(1)
          .split("/")
          .every(
            segment =>
              /^[a-z][a-z0-9-]{0,49}$/i.test(segment) &&
              !/^(admin|account|accounts|dashboard|member|members|staff|checkout|payment|payments|pay|login|logout|sign-in|sign-up|reset|invite|portal|api|private|enroll|registration|profile|settings)(-|$)/i.test(
                segment
              )
          ))
  );
const campaignLabel = z
  .string()
  .max(100)
  .regex(/^[a-z0-9 _.-]+$/i)
  .optional();
export const trackingEvent = z.object({
  token: z.string().regex(/^[a-f0-9]{48}$/),
  path: publicPath,
  sessionId: z.string().uuid(),
  device: z.enum(["desktop", "mobile", "tablet"]),
  utmSource: campaignLabel,
  utmMedium: campaignLabel,
  utmCampaign: campaignLabel,
  referrer: z.string().max(255).url().optional(),
  click: z
    .object({ x: z.number().min(0).max(1), y: z.number().min(0).max(1) })
    .optional(),
});

type TrackingEvent = z.infer<typeof trackingEvent>;
const windowCounts = new Map<number, number>();
let minute = -1;

export async function recordWebsiteEvent(
  origin: string | undefined,
  event: TrackingEvent
) {
  if (!origin) return { ok: false };
  const db = await getDb();
  if (!db) return { ok: false };
  const [site] = await db
    .select({ id: clientProjects.id, domain: clientProjects.websiteDomain })
    .from(analyticsTokens)
    .innerJoin(clientProjects, eq(analyticsTokens.projectId, clientProjects.id))
    .where(
      and(
        eq(analyticsTokens.token, event.token),
        isNull(clientProjects.portalAccessRevokedAt)
      )
    )
    .limit(1);
  if (!site || !websiteOrigins(site.domain).includes(origin))
    return { ok: false };
  const currentMinute = Math.floor(Date.now() / 60000);
  if (currentMinute !== minute) {
    minute = currentMinute;
    windowCounts.clear();
  }
  const previous = windowCounts.get(site.id) ?? 0;
  if (previous >= 1200) return { ok: false };
  windowCounts.set(site.id, previous + 1);

  if (event.click) {
    await db.insert(heatmapClicks).values({
      projectId: site.id,
      pagePath: event.path,
      xPct: event.click.x,
      yPct: event.click.y,
      sessionId: event.sessionId,
      deviceType: event.device,
    });
  } else {
    const referrer = event.referrer ? new URL(event.referrer) : null;
    await db.insert(pageViews).values({
      projectId: site.id,
      pagePath: event.path,
      sessionId: event.sessionId,
      deviceType: event.device,
      referrer:
        referrer && ["https:", "http:"].includes(referrer.protocol)
          ? referrer.origin
          : null,
      utmSource: event.utmSource ?? null,
      utmMedium: event.utmMedium ?? null,
      utmCampaign: event.utmCampaign ?? null,
    });
  }
  return { ok: true };
}
