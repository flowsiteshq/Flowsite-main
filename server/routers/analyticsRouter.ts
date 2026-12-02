/**
 * Analytics Router — first-party tracking for client websites.
 *
 * Public procedures:
 *   analytics.track            — called by the JS snippet on client sites
 *   analytics.getToken         — returns (or creates) the tracking token for a project
 *   analytics.getStats         — daily aggregated traffic stats
 *   analytics.getTopPages      — top pages by view count
 *   analytics.getTrafficSources — referrer breakdown
 *
 * Protected procedures:
 *   analytics.ensureToken      — admin helper to pre-create tokens
 */

import { z } from "zod";
import { publicProcedure, protectedProcedure, router } from "../_core/trpc";
import crypto from "crypto";
import { TRPCError } from "@trpc/server";
import type { TrpcContext } from "../_core/context";
import { assertStrictAdminAccess } from "../adminCommandCenterAuth";
import { recordMyDojoPageView } from "../myDojoTraffic";
import {
  recordWebsiteEvent,
  trackingEvent,
  websiteOrigins,
} from "../websiteTracking";

// ── helpers ──────────────────────────────────────────────────────────────────

function detectDevice(ua: string): "desktop" | "mobile" | "tablet" {
  if (/tablet|ipad|playbook|silk/i.test(ua)) return "tablet";
  if (/mobile|android|iphone|ipod|blackberry|windows phone/i.test(ua))
    return "mobile";
  return "desktop";
}

function parseUtm(url: string) {
  try {
    const u = new URL(url.startsWith("http") ? url : `https://x.com${url}`);
    return {
      utmSource: u.searchParams.get("utm_source") ?? undefined,
      utmMedium: u.searchParams.get("utm_medium") ?? undefined,
      utmCampaign: u.searchParams.get("utm_campaign") ?? undefined,
    };
  } catch {
    return {};
  }
}

export async function getOrCreateToken(projectId: number): Promise<string> {
  const { getDb } = await import("../db");
  const { analyticsTokens } = await import("../../drizzle/schema");
  const { eq } = await import("drizzle-orm");
  const db = await getDb();
  if (!db) throw new Error("DB unavailable");

  const existing = await db
    .select()
    .from(analyticsTokens)
    .where(eq(analyticsTokens.projectId, projectId))
    .limit(1);

  if (existing.length > 0) return existing[0].token;

  const token = crypto.randomBytes(24).toString("hex");
  await db
    .insert(analyticsTokens)
    .values({ projectId, token })
    .onDuplicateKeyUpdate({ set: { projectId } });
  const [created] = await db
    .select({ token: analyticsTokens.token })
    .from(analyticsTokens)
    .where(eq(analyticsTokens.projectId, projectId))
    .limit(1);
  if (!created) throw new Error("Tracking setup unavailable");
  return created.token;
}

async function assertProjectAccess(ctx: TrpcContext, projectId: number) {
  try {
    await assertStrictAdminAccess(ctx);
    return;
  } catch (error) {
    if (!(error instanceof TRPCError) || error.code !== "FORBIDDEN")
      throw error;
  }
  if (!ctx.user?.openId) throw new TRPCError({ code: "FORBIDDEN" });
  const { getDb } = await import("../db");
  const { clientProjects, clientAccounts } = await import(
    "../../drizzle/schema"
  );
  const { and, eq, isNull } = await import("drizzle-orm");
  const db = await getDb();
  if (!db) throw new TRPCError({ code: "SERVICE_UNAVAILABLE" });
  const [project] = await db
    .select({ id: clientProjects.id })
    .from(clientProjects)
    .where(
      and(
        eq(clientProjects.id, projectId),
        eq(clientProjects.clientOpenId, ctx.user.openId),
        isNull(clientProjects.portalAccessRevokedAt)
      )
    )
    .limit(1);
  if (project) return;
  const [account] = await db
    .select({ id: clientAccounts.id })
    .from(clientAccounts)
    .innerJoin(clientProjects, eq(clientAccounts.projectId, clientProjects.id))
    .where(
      and(
        eq(clientAccounts.projectId, projectId),
        eq(clientAccounts.clientOpenId, ctx.user.openId),
        isNull(clientAccounts.removedAt),
        isNull(clientProjects.portalAccessRevokedAt)
      )
    )
    .limit(1);
  if (!account) throw new TRPCError({ code: "FORBIDDEN" });
}

// ── router ───────────────────────────────────────────────────────────────────

export const analyticsRouter = router({
  bootstrapWebsite: publicProcedure.query(async ({ ctx }) => {
    const origin = ctx.req.headers.origin;
    if (!origin || !websiteOrigins(origin).includes(origin))
      return { token: null };
    ctx.res.setHeader("Cache-Control", "private, no-store");
    const { getDb } = await import("../db");
    const { clientProjects, clientAccounts } = await import(
      "../../drizzle/schema"
    );
    const { and, eq, inArray, isNull } = await import("drizzle-orm");
    const db = await getDb();
    if (!db) return { token: null };
    const domains = websiteOrigins(origin).flatMap(site => [
      site,
      site + "/",
      new URL(site).hostname,
      new URL(site).hostname + "/",
    ]);
    const rows = await db
      .selectDistinct({ id: clientProjects.id })
      .from(clientProjects)
      .innerJoin(
        clientAccounts,
        eq(clientAccounts.projectId, clientProjects.id)
      )
      .where(
        and(
          inArray(clientProjects.websiteDomain, domains),
          isNull(clientProjects.portalAccessRevokedAt),
          isNull(clientAccounts.removedAt)
        )
      )
      .limit(2);
    if (rows.length !== 1) return { token: null };
    return { token: await getOrCreateToken(rows[0].id) };
  }),

  trackWebsite: publicProcedure
    .input(trackingEvent)
    .mutation(async ({ ctx, input }) =>
      recordWebsiteEvent(ctx.req.headers.origin, input)
    ),
  trackMyDojo: publicProcedure
    .input(
      z.object({
        path: z.string().max(100),
        sessionId: z.string().uuid(),
        device: z.enum(["desktop", "mobile", "tablet"]),
      })
    )
    .mutation(async ({ ctx, input }) =>
      recordMyDojoPageView(ctx.req.headers.origin, input)
    ),

  /**
   * Called by the JS snippet on the client's website.
   * Resolves the project from the token and inserts a page_view row.
   */
  track: publicProcedure
    .input(
      z.object({
        token: z.string().min(1),
        path: z.string().max(500).default("/"),
        sessionId: z.string().max(64),
        referrer: z.string().max(500).optional(),
        userAgent: z.string().max(500).optional(),
        href: z.string().max(1000).optional(),
      })
    )
    .mutation(async ({ input }) => {
      const { getDb } = await import("../db");
      const { pageViews, analyticsTokens } = await import(
        "../../drizzle/schema"
      );
      const { eq } = await import("drizzle-orm");
      const db = await getDb();
      if (!db) return { ok: false };

      // Resolve project from token
      const tokenRow = await db
        .select()
        .from(analyticsTokens)
        .where(eq(analyticsTokens.token, input.token))
        .limit(1);

      if (tokenRow.length === 0) return { ok: false };

      const projectId = tokenRow[0].projectId;
      const deviceType = detectDevice(input.userAgent ?? "");
      const utmParams = parseUtm(input.href ?? input.path);

      await db.insert(pageViews).values({
        projectId,
        pagePath: input.path,
        sessionId: input.sessionId,
        referrer: input.referrer ?? null,
        deviceType,
        utmSource: utmParams.utmSource ?? null,
        utmMedium: utmParams.utmMedium ?? null,
        utmCampaign: utmParams.utmCampaign ?? null,
      });

      return { ok: true };
    }),

  /**
   * Returns (or creates) the tracking token for a project.
   */
  getToken: publicProcedure
    .input(z.object({ projectId: z.number() }))
    .query(async ({ ctx, input }) => {
      await assertProjectAccess(ctx, input.projectId);
      ctx.res.setHeader("Cache-Control", "private, no-store");
      const token = await getOrCreateToken(input.projectId);
      return { token };
    }),

  /**
   * Returns daily aggregated stats for a project over the last N days.
   * Used to power the Traffic Overview chart.
   */
  getStats: publicProcedure
    .input(
      z.object({
        projectId: z.number(),
        days: z.number().min(7).max(365).default(30),
      })
    )
    .query(async ({ ctx, input }) => {
      await assertProjectAccess(ctx, input.projectId);
      ctx.res.setHeader("Cache-Control", "private, no-store");
      const { getDb } = await import("../db");
      const { pageViews } = await import("../../drizzle/schema");
      const { and, gte, sql, count } = await import("drizzle-orm");
      const db = await getDb();
      if (!db) return { daily: [], totalViews: 0, totalVisitors: 0 };

      const since = new Date();
      since.setDate(since.getDate() - input.days);

      const rows = await db
        .select({
          day: sql<string>`DATE_FORMAT(${pageViews.createdAt}, '%Y-%m-%d')`.as(
            "day"
          ),
          views: count(pageViews.id).as("views"),
          visitors: sql<number>`COUNT(DISTINCT ${pageViews.sessionId})`.as(
            "visitors"
          ),
        })
        .from(pageViews)
        .where(
          and(
            sql`${pageViews.projectId} = ${input.projectId}`,
            gte(pageViews.createdAt, since)
          )
        )
        .groupBy(sql`${sql.identifier("day")}`)
        .orderBy(sql`${sql.identifier("day")}`);

      const totals = await db
        .select({
          totalViews: count(pageViews.id),
          totalVisitors: sql<number>`COUNT(DISTINCT ${pageViews.sessionId})`,
        })
        .from(pageViews)
        .where(
          and(
            sql`${pageViews.projectId} = ${input.projectId}`,
            gte(pageViews.createdAt, since)
          )
        );

      return {
        daily: rows.map(r => ({
          day: String(r.day),
          views: Number(r.views),
          visitors: Number(r.visitors),
        })),
        totalViews: Number(totals[0]?.totalViews ?? 0),
        totalVisitors: Number(totals[0]?.totalVisitors ?? 0),
      };
    }),

  /**
   * Returns top pages by view count for a project.
   */
  getTopPages: publicProcedure
    .input(
      z.object({
        projectId: z.number(),
        days: z.number().min(7).max(365).default(30),
        limit: z.number().min(1).max(20).default(5),
      })
    )
    .query(async ({ ctx, input }) => {
      await assertProjectAccess(ctx, input.projectId);
      ctx.res.setHeader("Cache-Control", "private, no-store");
      const { getDb } = await import("../db");
      const { pageViews } = await import("../../drizzle/schema");
      const { and, gte, sql, count, desc } = await import("drizzle-orm");
      const db = await getDb();
      if (!db) return [];

      const since = new Date();
      since.setDate(since.getDate() - input.days);

      const rows = await db
        .select({
          path: pageViews.pagePath,
          views: count(pageViews.id).as("views"),
          visitors: sql<number>`COUNT(DISTINCT ${pageViews.sessionId})`.as(
            "visitors"
          ),
        })
        .from(pageViews)
        .where(
          and(
            sql`${pageViews.projectId} = ${input.projectId}`,
            gte(pageViews.createdAt, since)
          )
        )
        .groupBy(pageViews.pagePath)
        .orderBy(desc(count(pageViews.id)))
        .limit(input.limit);

      return rows.map(r => ({
        path: r.path,
        views: Number(r.views),
        visitors: Number(r.visitors),
      }));
    }),

  /**
   * Returns traffic source breakdown (referrer domains) for a project.
   */
  getTrafficSources: publicProcedure
    .input(
      z.object({
        projectId: z.number(),
        days: z.number().min(7).max(365).default(30),
      })
    )
    .query(async ({ ctx, input }) => {
      await assertProjectAccess(ctx, input.projectId);
      ctx.res.setHeader("Cache-Control", "private, no-store");
      const { getDb } = await import("../db");
      const { pageViews } = await import("../../drizzle/schema");
      const { and, gte, sql, count, desc } = await import("drizzle-orm");
      const db = await getDb();
      if (!db) return [];

      const since = new Date();
      since.setDate(since.getDate() - input.days);

      const rows = await db
        .select({
          referrer: pageViews.referrer,
          views: count(pageViews.id).as("views"),
        })
        .from(pageViews)
        .where(
          and(
            sql`${pageViews.projectId} = ${input.projectId}`,
            gte(pageViews.createdAt, since)
          )
        )
        .groupBy(pageViews.referrer)
        .orderBy(desc(count(pageViews.id)))
        .limit(10);

      // Bucket into source categories
      const buckets: Record<string, number> = {
        Direct: 0,
        Google: 0,
        Facebook: 0,
        Instagram: 0,
        Other: 0,
      };

      for (const r of rows) {
        const ref = r.referrer ?? "";
        const n = Number(r.views);
        if (!ref) buckets["Direct"] += n;
        else if (/google/i.test(ref)) buckets["Google"] += n;
        else if (/facebook|fb\.com/i.test(ref)) buckets["Facebook"] += n;
        else if (/instagram/i.test(ref)) buckets["Instagram"] += n;
        else buckets["Other"] += n;
      }

      return Object.entries(buckets)
        .filter(([, v]) => v > 0)
        .map(([label, value]) => ({ label, value }));
    }),

  /**
   * Admin: ensure a token exists for a project (called on admin dashboard load).
   */
  ensureToken: protectedProcedure
    .input(z.object({ projectId: z.number() }))
    .mutation(async ({ ctx, input }) => {
      await assertStrictAdminAccess(ctx);
      const token = await getOrCreateToken(input.projectId);
      return { token };
    }),
});
