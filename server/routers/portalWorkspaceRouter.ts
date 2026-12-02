import { createHash, randomBytes, timingSafeEqual } from "node:crypto";
import {
  and,
  asc,
  count,
  desc,
  eq,
  gt,
  gte,
  isNotNull,
  inArray,
  isNull,
  sql,
} from "drizzle-orm";
import { TRPCError } from "@trpc/server";
import { Resend } from "resend";
import { z } from "zod";
import {
  analyticsTokens,
  clientAccounts,
  clientPortalSessions,
  clientProjects,
  heatmapClicks,
  pageViews,
  portalLeadIngestKeys,
  portalLeadEvents,
  portalTeamMembers,
  portalWebsiteLeads,
  portalWebsiteChecks,
} from "../../drizzle/schema";
import { getDb } from "../db";
import { checkMyDojoSite } from "../myDojoTraffic";
import { websiteOrigins } from "../websiteTracking";
import { getOrCreateToken } from "./analyticsRouter";
import { assertStrictAdminAccess } from "../adminCommandCenterAuth";
import type { TrpcContext } from "../_core/context";
import { ENV } from "../_core/env";
import { publicProcedure, router } from "../_core/trpc";

const teamCookie = "flowsites_team_viewer";
const inviteLifetime = 7 * 86400000;
const sessionLifetime = 30 * 86400000;
const secret = () => randomBytes(32).toString("hex");
const hash = (value: string) =>
  createHash("sha256").update(value).digest("hex");
const id = z.number().int().positive();
const email = z.string().trim().max(254).email().toLowerCase();
const contactStatus = z.enum(["new", "contacted", "closed"]);
const scope = z.object({
  projectId: id.optional(),
  teamProjectId: id.optional(),
  previewAccountId: id.optional(),
});
type Scope = z.infer<typeof scope>;

async function database() {
  const db = await getDb();
  if (!db)
    throw new TRPCError({
      code: "SERVICE_UNAVAILABLE",
      message: "Portal storage is unavailable.",
    });
  return db;
}

async function resolveProject(
  ctx: TrpcContext,
  input: Scope,
  ownerOnly = false
) {
  if (input.previewAccountId !== undefined) {
    if (ownerOnly) throw new TRPCError({ code: "FORBIDDEN" });
    await assertStrictAdminAccess(ctx);
  }
  const db = await database();
  const active = isNull(clientProjects.portalAccessRevokedAt);
  if (input.previewAccountId !== undefined) {
    const [account] = await db
      .select({ projectId: clientAccounts.projectId })
      .from(clientAccounts)
      .where(
        and(
          eq(clientAccounts.id, input.previewAccountId),
          isNull(clientAccounts.removedAt)
        )
      )
      .limit(1);
    if (account?.projectId) {
      const [project] = await db
        .select()
        .from(clientProjects)
        .where(and(eq(clientProjects.id, account.projectId), active))
        .limit(1);
      if (project) return { db, project, role: "preview" as const };
    }
    throw new TRPCError({
      code: "NOT_FOUND",
      message: "No dashboard is linked to this account.",
    });
  }

  if (input.projectId !== undefined) {
    const token = ctx.req.cookies?.client_portal_session;
    const [session] = token
      ? await db
          .select({ email: clientPortalSessions.clientEmail })
          .from(clientPortalSessions)
          .where(
            and(
              eq(clientPortalSessions.sessionToken, token),
              gt(clientPortalSessions.expiresAt, new Date())
            )
          )
          .limit(1)
      : [];
    const owner = session
      ? eq(clientProjects.clientEmail, session.email)
      : ctx.user
        ? eq(clientProjects.clientOpenId, ctx.user.openId)
        : undefined;
    if (owner) {
      const [project] = await db
        .select()
        .from(clientProjects)
        .where(and(eq(clientProjects.id, input.projectId), owner, active))
        .limit(1);
      if (project) return { db, project, role: "owner" as const };
    }
  } else if (!ownerOnly) {
    const token = ctx.req.cookies?.[teamCookie];
    if (typeof token === "string") {
      const [member] = await db
        .select({ projectId: portalTeamMembers.projectId })
        .from(portalTeamMembers)
        .where(
          and(
            eq(portalTeamMembers.sessionHash, hash(token)),
            gt(portalTeamMembers.sessionExpiresAt, new Date())
          )
        )
        .limit(1);
      if (
        member &&
        (input.teamProjectId === undefined ||
          input.teamProjectId === member.projectId)
      ) {
        const [project] = await db
          .select()
          .from(clientProjects)
          .where(and(eq(clientProjects.id, member.projectId), active))
          .limit(1);
        if (project) return { db, project, role: "viewer" as const };
      }
    }
  }
  throw new TRPCError({
    code: "FORBIDDEN",
    message: "You do not have access to this workspace.",
  });
}

function privateResponse(ctx: TrpcContext) {
  ctx.res.setHeader("Cache-Control", "private, no-store");
}

async function sendTeamAccessLink(
  emailAddress: string,
  projectId: number,
  token: string,
  returning: boolean
) {
  const result = await new Resend(process.env.RESEND_API_KEY).emails.send({
    from: ENV.emailFromAddress,
    to: emailAddress,
    subject: returning
      ? "Your FlowSites team sign-in link"
      : "Your FlowSites team invitation",
    text: `Open your FlowSites team workspace. This link expires in ${returning ? "15 minutes" : "7 days"}: https://flow-sites.com/portal/team-view?workspace=${projectId}#${token}`,
  });
  if (result.error) throw new Error(result.error.message);
}

async function getTrackingStatus(ctx: TrpcContext, accountId: number) {
  const { db, project } = await resolveProject(ctx, {
    previewAccountId: accountId,
  });
  privateResponse(ctx);
  const [[token], [lastVisit], [lastClick], [lastLead], [leadKey]] =
    await Promise.all([
      db
        .select({ token: analyticsTokens.token })
        .from(analyticsTokens)
        .where(eq(analyticsTokens.projectId, project.id))
        .limit(1),
      db
        .select({ recordedAt: pageViews.createdAt })
        .from(pageViews)
        .where(eq(pageViews.projectId, project.id))
        .orderBy(desc(pageViews.createdAt))
        .limit(1),
      db
        .select({ recordedAt: heatmapClicks.createdAt })
        .from(heatmapClicks)
        .where(eq(heatmapClicks.projectId, project.id))
        .orderBy(desc(heatmapClicks.createdAt))
        .limit(1),
      db
        .select({ recordedAt: portalWebsiteLeads.createdAt })
        .from(portalWebsiteLeads)
        .where(eq(portalWebsiteLeads.projectId, project.id))
        .orderBy(desc(portalWebsiteLeads.createdAt))
        .limit(1),
      db
        .select({ projectId: portalLeadIngestKeys.projectId })
        .from(portalLeadIngestKeys)
        .where(eq(portalLeadIngestKeys.projectId, project.id))
        .limit(1),
    ]);
  return {
    domain: project.websiteDomain,
    origins: websiteOrigins(project.websiteDomain),
    token: token?.token ?? null,
    lastVisit: lastVisit?.recordedAt ?? null,
    lastClick: lastClick?.recordedAt ?? null,
    lastLead: lastLead?.recordedAt ?? null,
    hasLeadKey: !!leadKey,
  };
}

async function rotateLeadKey(
  db: Awaited<ReturnType<typeof database>>,
  projectId: number
) {
  const integrationKey = secret();
  const keyHash = hash(integrationKey);
  await db
    .insert(portalLeadIngestKeys)
    .values({ projectId, keyHash })
    .onDuplicateKeyUpdate({ set: { keyHash } });
  return { integrationKey };
}

export const portalWorkspaceRouter = router({
  trackingStatus: publicProcedure
    .input(z.object({ accountId: id }))
    .query(async ({ ctx, input }) => getTrackingStatus(ctx, input.accountId)),
  configureTracking: publicProcedure
    .input(z.object({ accountId: id }))
    .mutation(async ({ ctx, input }) => {
      const { project } = await resolveProject(ctx, {
        previewAccountId: input.accountId,
      });
      privateResponse(ctx);
      if (!websiteOrigins(project.websiteDomain).length)
        throw new TRPCError({
          code: "BAD_REQUEST",
          message: "Set the project's public HTTPS domain first.",
        });
      return { token: await getOrCreateToken(project.id) };
    }),
  adminRotateLeadKey: publicProcedure
    .input(z.object({ accountId: id }))
    .mutation(async ({ ctx, input }) => {
      const { db, project } = await resolveProject(ctx, {
        previewAccountId: input.accountId,
      });
      privateResponse(ctx);
      return rotateLeadKey(db, project.id);
    }),

  overview: publicProcedure
    .input(
      scope.extend({
        days: z.union([z.literal(7), z.literal(30), z.literal(90)]).default(30),
      })
    )
    .query(async ({ ctx, input }) => {
      const { db, project, role } = await resolveProject(ctx, input);
      privateResponse(ctx);
      const since = new Date();
      since.setUTCHours(0, 0, 0, 0);
      since.setUTCDate(since.getUTCDate() - input.days + 1);
      const views = and(
        eq(pageViews.projectId, project.id),
        gte(pageViews.createdAt, since)
      );
      const day = sql<string>`DATE_FORMAT(${pageViews.createdAt}, '%Y-%m-%d')`;
      const leadFilter = and(
        eq(portalWebsiteLeads.projectId, project.id),
        gte(portalWebsiteLeads.createdAt, since)
      );
      const [traffic, leadsResult, campaignsResult, activityResult] =
        await Promise.allSettled([
          Promise.all([
            db
              .select({ date: day.as("day"), views: count() })
              .from(pageViews)
              .where(views)
              .groupBy(sql`${sql.identifier("day")}`)
              .orderBy(sql`${sql.identifier("day")}`),
            db
              .select({
                views: count(),
                sessions: sql<number>`COUNT(DISTINCT ${pageViews.sessionId})`,
              })
              .from(pageViews)
              .where(views),
          ]),
          db
            .select({ total: count() })
            .from(portalWebsiteLeads)
            .where(leadFilter),
          db
            .select({
              name: pageViews.utmCampaign,
              source: pageViews.utmSource,
              views: count(),
              sessions: sql<number>`COUNT(DISTINCT ${pageViews.sessionId})`,
            })
            .from(pageViews)
            .where(and(views, isNotNull(pageViews.utmCampaign)))
            .groupBy(pageViews.utmCampaign, pageViews.utmSource)
            .orderBy(desc(count()))
            .limit(50),
          db
            .select({
              id: portalWebsiteLeads.id,
              name: portalWebsiteLeads.name,
              createdAt: portalWebsiteLeads.createdAt,
            })
            .from(portalWebsiteLeads)
            .where(leadFilter)
            .orderBy(desc(portalWebsiteLeads.createdAt))
            .limit(4),
        ]);
      for (const [source, result] of Object.entries({
        traffic,
        leads: leadsResult,
        campaigns: campaignsResult,
        activity: activityResult,
      })) {
        if (result.status === "rejected") {
          const failure = result.reason;
          console.error(
            "[portal workspace] Overview data source failed",
            source,
            failure?.cause?.code ?? failure?.code ?? "unknown"
          );
        }
      }
      const healthFilter = and(
        eq(portalWebsiteChecks.projectId, project.id),
        gte(portalWebsiteChecks.checkedAt, since)
      );
      const monitorData = await Promise.all([
        db
          .select({
            checks: count(),
            passed: sql<number>`COALESCE(SUM(${portalWebsiteChecks.reachable}),0)`,
          })
          .from(portalWebsiteChecks)
          .where(healthFilter),
        db
          .select({
            reachable: portalWebsiteChecks.reachable,
            checkedAt: portalWebsiteChecks.checkedAt,
          })
          .from(portalWebsiteChecks)
          .where(eq(portalWebsiteChecks.projectId, project.id))
          .orderBy(desc(portalWebsiteChecks.checkedAt))
          .limit(1),
      ]).catch(() => null);
      const quality = monitorData?.[0][0];
      const lastCheck = monitorData?.[1][0];
      const [daily, [totals]] =
        traffic.status === "fulfilled" ? traffic.value : [[], []];
      const byDate = new Map(daily.map(row => [row.date, Number(row.views)]));
      return {
        businessName: project.businessName,
        projectId: project.id,
        websiteDomain: project.websiteDomain,
        previewUrl: project.previewUrl,
        role,
        siteCheck: lastCheck?.checkedAt
          ? {
              reachable: lastCheck.reachable === 1,
              checkedAt: lastCheck.checkedAt.toISOString(),
            }
          : await checkMyDojoSite(project.websiteDomain ?? null),
        observedUptime:
          quality && Number(quality.checks) > 0
            ? (Number(quality.passed) * 100) / Number(quality.checks)
            : null,
        uptimeCheckCount: Number(quality?.checks ?? 0),
        daily: Array.from({ length: input.days }, (_, offset) => {
          const date = new Date(since.getTime() + offset * 86400000)
            .toISOString()
            .slice(0, 10);
          return { date, views: byDate.get(date) ?? 0 };
        }),
        views:
          traffic.status === "fulfilled" ? Number(totals?.views ?? 0) : null,
        sessions:
          traffic.status === "fulfilled" ? Number(totals?.sessions ?? 0) : null,
        leads:
          leadsResult.status === "fulfilled"
            ? Number(leadsResult.value[0]?.total ?? 0)
            : null,
        campaigns:
          campaignsResult.status === "fulfilled"
            ? campaignsResult.value.map(row => ({
                ...row,
                views: Number(row.views),
                sessions: Number(row.sessions),
              }))
            : null,
        activity:
          activityResult.status === "fulfilled" ? activityResult.value : null,
      };
    }),

  leads: publicProcedure
    .input(scope.extend({ before: id.optional() }))
    .query(async ({ ctx, input }) => {
      const { db, project } = await resolveProject(ctx, input);
      privateResponse(ctx);
      return db
        .select({
          id: portalWebsiteLeads.id,
          name: portalWebsiteLeads.name,
          email: portalWebsiteLeads.email,
          phone: portalWebsiteLeads.phone,
          source: portalWebsiteLeads.source,
          status: portalWebsiteLeads.status,
          message: portalWebsiteLeads.message,
          createdAt: portalWebsiteLeads.createdAt,
        })
        .from(portalWebsiteLeads)
        .where(
          and(
            eq(portalWebsiteLeads.projectId, project.id),
            input.before === undefined
              ? undefined
              : sql`${portalWebsiteLeads.id} < ${input.before}`
          )
        )
        .orderBy(desc(portalWebsiteLeads.id))
        .limit(51);
    }),

  setLeadStatus: publicProcedure
    .input(z.object({ projectId: id, leadId: id, status: contactStatus }))
    .mutation(async ({ ctx, input }) => {
      const { db, project } = await resolveProject(ctx, input, true);
      await db
        .update(portalWebsiteLeads)
        .set({ status: input.status })
        .where(
          and(
            eq(portalWebsiteLeads.id, input.leadId),
            eq(portalWebsiteLeads.projectId, project.id)
          )
        );
    }),

  rotateLeadIngestKey: publicProcedure
    .input(z.object({ projectId: id }))
    .mutation(async ({ ctx, input }) => {
      const { db, project } = await resolveProject(ctx, input, true);
      privateResponse(ctx);
      return rotateLeadKey(db, project.id);
    }),

  submitWebsiteLead: publicProcedure
    .input(
      z
        .object({
          integrationKey: z.string().regex(/^[a-f0-9]{64}$/),
          eventId: z
            .string()
            .regex(/^[a-zA-Z0-9:_-]{1,120}$/)
            .optional(),
          name: z.string().trim().min(1).max(150),
          email: email.optional(),
          phone: z.string().trim().min(3).max(40).optional(),
          source: z.string().trim().min(1).max(120).default("Website form"),
          message: z.string().trim().max(3000).optional(),
        })
        .refine(input => input.email || input.phone, {
          message: "Include an email address or phone number.",
        })
    )
    .mutation(async ({ input }) => {
      const db = await database();
      let [tracking] = await db
        .select({ projectId: portalLeadIngestKeys.projectId })
        .from(portalLeadIngestKeys)
        .innerJoin(
          clientProjects,
          eq(portalLeadIngestKeys.projectId, clientProjects.id)
        )
        .where(
          and(
            eq(portalLeadIngestKeys.keyHash, hash(input.integrationKey)),
            isNull(clientProjects.portalAccessRevokedAt)
          )
        )
        .limit(1);
      // Optional dedicated connector for the company-owned MyDojo website.
      const myDojoKey = process.env.MYDOJO_PORTAL_LEAD_KEY;
      if (
        !tracking &&
        myDojoKey &&
        timingSafeEqual(
          Buffer.from(hash(input.integrationKey)),
          Buffer.from(hash(myDojoKey))
        )
      ) {
        const domains = websiteOrigins("https://www.mydojoma.com").flatMap(
          site => [
            site,
            site + "/",
            new URL(site).hostname,
            new URL(site).hostname + "/",
          ]
        );
        const projects = await db
          .selectDistinct({ projectId: clientProjects.id })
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
        if (projects.length === 1) tracking = projects[0];
      }
      if (!tracking)
        throw new TRPCError({
          code: "NOT_FOUND",
          message: "Website tracking is unavailable.",
        });
      const values = {
        projectId: tracking.projectId,
        name: input.name,
        email: input.email,
        phone: input.phone,
        source: input.source,
        message: input.message,
      };
      if (input.eventId) {
        await db.transaction(async tx => {
          const [event] = await tx
            .insert(portalLeadEvents)
            .ignore()
            .values({ projectId: values.projectId, eventId: input.eventId! });
          if (event.affectedRows)
            await tx.insert(portalWebsiteLeads).values(values);
        });
      } else await db.insert(portalWebsiteLeads).values(values);
      return { received: true };
    }),

  health: publicProcedure.input(scope).query(async ({ ctx, input }) => {
    const { db, project } = await resolveProject(ctx, input);
    privateResponse(ctx);
    const [account] = await db
      .select({ websiteUrl: clientAccounts.websiteUrl })
      .from(clientAccounts)
      .where(
        and(
          eq(clientAccounts.projectId, project.id),
          isNull(clientAccounts.removedAt)
        )
      )
      .limit(1);
    const { getProjectAnalytics } = await import("./clientPortalRouter");
    return getProjectAnalytics(
      db,
      project,
      account?.websiteUrl ?? project.previewUrl
    );
  }),

  heatmap: publicProcedure
    .input(
      scope.extend({
        pagePath: z.string().max(500),
        days: z.number().int().min(1).max(365),
        device: z.enum(["all", "desktop", "mobile", "tablet"]).default("all"),
      })
    )
    .query(async ({ ctx, input }) => {
      const { db, project } = await resolveProject(ctx, input);
      privateResponse(ctx);
      const filter = and(
        eq(heatmapClicks.projectId, project.id),
        gte(
          heatmapClicks.createdAt,
          new Date(Date.now() - input.days * 86400000)
        )
      );
      const selected = and(
        filter,
        eq(heatmapClicks.pagePath, input.pagePath),
        input.device === "all"
          ? undefined
          : eq(heatmapClicks.deviceType, input.device)
      );
      const [clicks, pages, [total], [lastClick], [lastView]] =
        await Promise.all([
          db
            .select({
              xPct: heatmapClicks.xPct,
              yPct: heatmapClicks.yPct,
              deviceType: heatmapClicks.deviceType,
            })
            .from(heatmapClicks)
            .where(selected)
            .orderBy(desc(heatmapClicks.createdAt))
            .limit(5000),
          db
            .select({ pagePath: heatmapClicks.pagePath, count: count() })
            .from(heatmapClicks)
            .where(filter)
            .groupBy(heatmapClicks.pagePath)
            .orderBy(desc(count()))
            .limit(100),
          db.select({ total: count() }).from(heatmapClicks).where(selected),
          db
            .select({ recordedAt: heatmapClicks.createdAt })
            .from(heatmapClicks)
            .where(eq(heatmapClicks.projectId, project.id))
            .orderBy(desc(heatmapClicks.createdAt))
            .limit(1),
          db
            .select({ recordedAt: pageViews.createdAt })
            .from(pageViews)
            .where(eq(pageViews.projectId, project.id))
            .orderBy(desc(pageViews.createdAt))
            .limit(1),
        ]);
      const websiteUrl = project.websiteDomain
        ? /^https?:\/\//i.test(project.websiteDomain)
          ? project.websiteDomain
          : `https://${project.websiteDomain}`
        : project.previewUrl;
      return {
        clicks,
        pages,
        totalClicks: Number(total?.total ?? 0),
        lastClick: lastClick?.recordedAt ?? null,
        lastView: lastView?.recordedAt ?? null,
        websiteUrl,
      };
    }),

  team: publicProcedure.input(scope).query(async ({ ctx, input }) => {
    const { db, project, role } = await resolveProject(ctx, input);
    if (role === "viewer") throw new TRPCError({ code: "FORBIDDEN" });
    privateResponse(ctx);
    const members = await db
      .select({
        id: portalTeamMembers.id,
        email: portalTeamMembers.email,
        acceptedAt: portalTeamMembers.acceptedAt,
        inviteExpiresAt: portalTeamMembers.inviteExpiresAt,
        sessionExpiresAt: portalTeamMembers.sessionExpiresAt,
      })
      .from(portalTeamMembers)
      .where(eq(portalTeamMembers.projectId, project.id))
      .orderBy(asc(portalTeamMembers.createdAt));
    return { owner: project.clientEmail, members };
  }),

  invite: publicProcedure
    .input(z.object({ projectId: id, email }))
    .mutation(async ({ ctx, input }) => {
      const { db, project } = await resolveProject(ctx, input, true);
      if (input.email === project.clientEmail.trim().toLowerCase()) {
        throw new TRPCError({
          code: "CONFLICT",
          message: "This email already owns the workspace.",
        });
      }
      if (!process.env.RESEND_API_KEY)
        throw new TRPCError({
          code: "SERVICE_UNAVAILABLE",
          message: "Invitation email is unavailable.",
        });
      const token = secret();
      const inviteHash = hash(token);
      const inviteExpiresAt = new Date(Date.now() + inviteLifetime);
      const [existing] = await db
        .select()
        .from(portalTeamMembers)
        .where(
          and(
            eq(portalTeamMembers.projectId, project.id),
            eq(portalTeamMembers.email, input.email)
          )
        )
        .limit(1);
      if (existing)
        throw new TRPCError({
          code: "CONFLICT",
          message:
            "This email already has a team entry. Remove an expired entry before inviting again.",
        });
      await db.insert(portalTeamMembers).values({
        projectId: project.id,
        email: input.email,
        inviteHash,
        inviteExpiresAt,
      });
      try {
        await sendTeamAccessLink(input.email, project.id, token, false);
      } catch {
        await db
          .delete(portalTeamMembers)
          .where(eq(portalTeamMembers.inviteHash, inviteHash));
        throw new TRPCError({
          code: "SERVICE_UNAVAILABLE",
          message: "The invitation email could not be sent. Try again.",
        });
      }
      return { sent: true };
    }),

  requestTeamSignIn: publicProcedure
    .input(z.object({ projectId: id, email }))
    .mutation(async ({ input }) => {
      const db = await database();
      const response = { requested: true };
      if (!process.env.RESEND_API_KEY) return response;
      const [member] = await db
        .select({ id: portalTeamMembers.id })
        .from(portalTeamMembers)
        .innerJoin(
          clientProjects,
          eq(portalTeamMembers.projectId, clientProjects.id)
        )
        .where(
          and(
            eq(portalTeamMembers.projectId, input.projectId),
            eq(portalTeamMembers.email, input.email),
            isNotNull(portalTeamMembers.acceptedAt),
            isNull(clientProjects.portalAccessRevokedAt)
          )
        )
        .limit(1);
      if (!member) return response;
      const token = secret();
      const inviteHash = hash(token);
      const now = Date.now();
      const [result] = await db
        .update(portalTeamMembers)
        .set({ inviteHash, inviteExpiresAt: new Date(now + 900000) })
        .where(
          and(
            eq(portalTeamMembers.id, member.id),
            sql`(${portalTeamMembers.inviteExpiresAt} IS NULL OR ${portalTeamMembers.inviteExpiresAt} <= ${new Date(now + 840000)})`
          )
        );
      if (result.affectedRows) {
        try {
          await sendTeamAccessLink(input.email, input.projectId, token, true);
        } catch {
          await db
            .update(portalTeamMembers)
            .set({ inviteHash: null, inviteExpiresAt: null })
            .where(eq(portalTeamMembers.inviteHash, inviteHash));
        }
      }
      return response;
    }),

  acceptInvite: publicProcedure
    .input(z.object({ token: z.string().regex(/^[a-f0-9]{64}$/) }))
    .mutation(async ({ ctx, input }) => {
      const db = await database();
      const now = new Date();
      const token = secret();
      const invite = and(
        eq(portalTeamMembers.inviteHash, hash(input.token)),
        gt(portalTeamMembers.inviteExpiresAt, now)
      );
      const [member] = await db
        .select({
          id: portalTeamMembers.id,
          projectId: portalTeamMembers.projectId,
        })
        .from(portalTeamMembers)
        .innerJoin(
          clientProjects,
          eq(portalTeamMembers.projectId, clientProjects.id)
        )
        .where(and(invite, isNull(clientProjects.portalAccessRevokedAt)))
        .limit(1);
      if (!member)
        throw new TRPCError({
          code: "NOT_FOUND",
          message: "This invitation is invalid or expired.",
        });
      const [result] = await db
        .update(portalTeamMembers)
        .set({
          inviteHash: null,
          inviteExpiresAt: null,
          acceptedAt: now,
          sessionHash: hash(token),
          sessionExpiresAt: new Date(now.getTime() + sessionLifetime),
        })
        .where(and(eq(portalTeamMembers.id, member.id), invite));
      if (!result.affectedRows)
        throw new TRPCError({
          code: "CONFLICT",
          message: "This invitation has already been used.",
        });
      ctx.res.cookie(teamCookie, token, {
        httpOnly: true,
        secure: process.env.NODE_ENV === "production",
        sameSite: "lax",
        maxAge: sessionLifetime,
        path: "/",
      });
      return { accepted: true, projectId: member.projectId };
    }),

  removeMember: publicProcedure
    .input(z.object({ projectId: id, memberId: id }))
    .mutation(async ({ ctx, input }) => {
      const { db, project } = await resolveProject(ctx, input, true);
      await db
        .delete(portalTeamMembers)
        .where(
          and(
            eq(portalTeamMembers.id, input.memberId),
            eq(portalTeamMembers.projectId, project.id)
          )
        );
    }),

  leaveSession: publicProcedure.mutation(async ({ ctx }) => {
    const token = ctx.req.cookies?.[teamCookie];
    if (typeof token === "string") {
      const db = await database();
      await db
        .update(portalTeamMembers)
        .set({ sessionHash: null, sessionExpiresAt: null })
        .where(eq(portalTeamMembers.sessionHash, hash(token)));
    }
    ctx.res.clearCookie(teamCookie, { path: "/" });
  }),
});
