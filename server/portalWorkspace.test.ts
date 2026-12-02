import { createHash } from "node:crypto";
import type { SQL } from "drizzle-orm";
import { MySqlDialect } from "drizzle-orm/mysql-core";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { TrpcContext } from "./_core/context";
import { getDb } from "./db";
import { portalWorkspaceRouter } from "./routers/portalWorkspaceRouter";
import {
  clientProjects,
  heatmapClicks,
  portalTeamMembers,
  pageViews,
  portalWebsiteLeads,
} from "../drizzle/schema";

vi.mock("./db", () => ({ getDb: vi.fn() }));

function context(cookies: Record<string, string> = {}): TrpcContext {
  return {
    req: { cookies, headers: {} } as TrpcContext["req"],
    res: {
      setHeader: vi.fn(),
      cookie: vi.fn(),
    } as unknown as TrpcContext["res"],
    user: null,
  };
}

function installDb(db: object) {
  vi.mocked(getDb).mockResolvedValue(db as Awaited<ReturnType<typeof getDb>>);
}

describe("client portal workspace authorization", () => {
  beforeEach(() => vi.resetAllMocks());

  it("rejects an account preview before database reads when the caller has no admin session", async () => {
    await expect(
      portalWorkspaceRouter
        .createCaller(context())
        .leads({ previewAccountId: 42 })
    ).rejects.toMatchObject({ code: "FORBIDDEN" });
    expect(getDb).not.toHaveBeenCalled();
  });

  it("keeps viewer queries within the invited project and denies owner actions", async () => {
    const dialect = new MySqlDialect();
    const filters: Map<unknown, unknown[]> = new Map();
    const select = vi.fn(() => ({
      from: (table: unknown) => ({
        where: (condition: SQL) => {
          filters.set(table, dialect.sqlToQuery(condition).params);
          return {
            limit: async () =>
              table === portalTeamMembers ? [{ projectId: 17 }] : [{ id: 17 }],
            orderBy: () => ({
              limit: async () => [{ id: 12, name: "Demo inquiry" }],
            }),
          };
        },
      }),
    }));
    const update = vi.fn();
    installDb({ select, update });
    const caller = portalWorkspaceRouter.createCaller(
      context({ flowsites_team_viewer: "viewer-secret" })
    );

    await expect(caller.leads({ teamProjectId: 17 })).resolves.toEqual([
      { id: 12, name: "Demo inquiry" },
    ]);
    expect(filters.get(portalTeamMembers)?.[0]).toBe(
      createHash("sha256").update("viewer-secret").digest("hex")
    );
    expect(filters.get(clientProjects)).toEqual([17]);
    expect(filters.get(portalWebsiteLeads)).toEqual([17]);
    await expect(caller.leads({ teamProjectId: 18 })).rejects.toMatchObject({
      code: "FORBIDDEN",
    });
    await expect(
      caller.setLeadStatus({ projectId: 17, leadId: 12, status: "closed" })
    ).rejects.toMatchObject({ code: "FORBIDDEN" });
    expect(update).not.toHaveBeenCalled();
  });

  it("filters heatmap clicks by device before applying the sample cap", async () => {
    const dialect = new MySqlDialect();
    const filters: unknown[][] = [];
    const recordedAt = new Date();
    const select = vi.fn((fields?: Record<string, unknown>) => ({
      from: (table: unknown) => ({
        where: (condition: SQL) => {
          if (table === heatmapClicks)
            filters.push(dialect.sqlToQuery(condition).params);
          const rows =
            table === portalTeamMembers
              ? [{ projectId: 17 }]
              : table === clientProjects
                ? [{ id: 17, websiteDomain: "example.com" }]
                : fields?.total
                  ? [{ total: 8000 }]
                  : fields?.xPct
                    ? [{ xPct: 0.5, yPct: 0.5, deviceType: "mobile" }]
                    : fields?.pagePath
                      ? [{ pagePath: "/services", count: 9000 }]
                      : [{ recordedAt }];
          const result = Promise.resolve(rows);
          const ordered = () => ({ limit: () => result });
          return Object.assign(result, {
            limit: () => result,
            orderBy: ordered,
            groupBy: () => ({ orderBy: ordered }),
          });
        },
      }),
    }));
    installDb({ select });
    const caller = portalWorkspaceRouter.createCaller(
      context({ flowsites_team_viewer: "viewer-secret" })
    );
    await expect(
      caller.heatmap({
        teamProjectId: 17,
        pagePath: "/services",
        days: 30,
        device: "mobile",
      })
    ).resolves.toMatchObject({
      clicks: [{ xPct: 0.5, yPct: 0.5, deviceType: "mobile" }],
      totalClicks: 8000,
      pages: [{ pagePath: "/services", count: 9000 }],
      lastClick: recordedAt,
      lastView: recordedAt,
    });
    expect(filters.filter(params => params.includes("mobile"))).toHaveLength(2);
    expect(filters.every(params => params.includes(17))).toBe(true);
  });

  it("keeps Overview usable when traffic queries fail", async () => {
    const activity = [{ id: 12, name: "Demo inquiry", createdAt: new Date() }];
    const select = vi.fn((fields?: Record<string, unknown>) => ({
      from: (table: unknown) => ({
        where: () => {
          const rows =
            table === portalTeamMembers
              ? [{ projectId: 17 }]
              : table === clientProjects
                ? [
                    {
                      id: 17,
                      businessName: "Demo site",
                      websiteDomain: "example.com",
                    },
                  ]
                : fields?.total
                  ? [{ total: 1 }]
                  : activity;
          const result =
            table === pageViews
              ? Promise.reject(
                  Object.assign(new Error("SQL details"), {
                    code: "ER_NO_SUCH_TABLE",
                  })
                )
              : Promise.resolve(rows);
          const ordered = () => Object.assign(result, { limit: () => result });
          return Object.assign(result, {
            groupBy: () => ({ orderBy: ordered }),
            orderBy: ordered,
            limit: () => result,
          });
        },
      }),
    }));
    installDb({ select });
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    try {
      const caller = portalWorkspaceRouter.createCaller(
        context({ flowsites_team_viewer: "viewer-secret" })
      );
      await expect(
        caller.overview({ teamProjectId: 17 })
      ).resolves.toMatchObject({
        businessName: "Demo site",
        websiteDomain: "example.com",
        views: null,
        sessions: null,
        leads: 1,
        campaigns: null,
        activity,
      });
      expect(log.mock.calls.flat()).not.toContain("SQL details");
    } finally {
      log.mockRestore();
    }
  });

  it("does not issue a viewer cookie if an invitation was concurrently consumed", async () => {
    const select = vi.fn(() => ({
      from: () => ({
        innerJoin: () => ({
          where: () => ({ limit: async () => [{ id: 3, projectId: 17 }] }),
        }),
      }),
    }));
    const update = vi.fn(() => ({
      set: () => ({ where: async () => [{ affectedRows: 0 }] }),
    }));
    installDb({ select, update });
    const ctx = context();
    await expect(
      portalWorkspaceRouter
        .createCaller(ctx)
        .acceptInvite({ token: "a".repeat(64) })
    ).rejects.toMatchObject({ code: "CONFLICT" });
    expect(ctx.res.cookie).not.toHaveBeenCalled();
  });
});
