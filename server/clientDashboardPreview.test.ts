import { beforeEach, describe, expect, it, vi } from "vitest";
import { MySqlDialect } from "drizzle-orm/mysql-core";
import type { SQL } from "drizzle-orm";
import type { TrpcContext } from "./_core/context";
import { getDb } from "./db";
import { clientPortalRouter } from "./routers/clientPortalRouter";

vi.mock("./db", () => ({ getDb: vi.fn() }));

function context(isAdmin = false): TrpcContext {
  return {
    req: { cookies: {}, headers: {} } as TrpcContext["req"],
    res: { setHeader: vi.fn() } as unknown as TrpcContext["res"],
    user: isAdmin ? ({ role: "admin", openId: "admin" } as TrpcContext["user"]) : null,
  };
}

describe("admin client dashboard preview", () => {
  beforeEach(() => vi.resetAllMocks());

  it("rejects signed-out and client-session requests before looking up account data", async () => {
    const ctx = context();
    ctx.req.cookies = { client_portal_session: "client-session" };
    const caller = clientPortalRouter.createCaller(ctx);
    await expect(caller.getAdminDashboardPreview({ accountId: 42 })).rejects.toMatchObject({ code: "FORBIDDEN" });
    expect(getDb).not.toHaveBeenCalled();
  });

  it("returns a not-found error when the selected account has no available project", async () => {
    const select = vi.fn().mockReturnValue({
      from: () => ({
        innerJoin: () => ({
          where: () => ({ limit: async () => [] }),
        }),
      }),
    });
    vi.mocked(getDb).mockResolvedValue({ select } as unknown as Awaited<ReturnType<typeof getDb>>);
    const caller = clientPortalRouter.createCaller(context(true));
    await expect(caller.getAdminDashboardPreview({ accountId: 42 })).rejects.toMatchObject({ code: "NOT_FOUND" });
    expect(select).toHaveBeenCalledTimes(1);
  });

  it("scopes project activity and invoices to the selected account without writes", async () => {
    const dialect = new MySqlDialect();
    const filters: unknown[][] = [];
    const project = { id: 17, websiteDomain: null, status: "maintenance" };
    const select = vi.fn().mockImplementationOnce(() => ({
      from: () => ({
        innerJoin: () => ({
          where: (condition: SQL) => {
            filters.push(dialect.sqlToQuery(condition).params);
            return { limit: async () => [{ project, websiteUrl: null }] };
          },
        }),
      }),
    })).mockImplementation(() => ({
      from: () => ({
        where: (condition: SQL) => {
          filters.push(dialect.sqlToQuery(condition).params);
          return Object.assign(Promise.resolve([]), {
            orderBy: () => Object.assign(Promise.resolve([]), { limit: async () => [] }),
          });
        },
      }),
    }));
    const update = vi.fn();
    vi.mocked(getDb).mockResolvedValue({ select, update } as unknown as Awaited<ReturnType<typeof getDb>>);
    const caller = clientPortalRouter.createCaller(context(true));
    const preview = await caller.getAdminDashboardPreview({ accountId: 42 });

    expect(preview.project).toEqual({ ...project, accessToken: null });
    expect(filters.slice(0, 5)).toEqual([[42], [17], [17], [17], [42]]);
    expect(filters.slice(5).map(params => params[0])).toEqual([17, 17]);
    expect(update).not.toHaveBeenCalled();
  });
});
