import { beforeEach, describe, expect, it, vi } from "vitest";
import { readFileSync } from "node:fs";
import { runInNewContext } from "node:vm";
import { randomUUID } from "node:crypto";
import {
  trackingEvent,
  websiteOrigins,
  recordWebsiteEvent,
} from "./websiteTracking";
import { publicIpv4 } from "./websiteMonitor";
import { getDb } from "./db";
import { pageViews, heatmapClicks } from "../drizzle/schema";
import { analyticsRouter } from "./routers/analyticsRouter";
import type { TrpcContext } from "./_core/context";

vi.mock("./db", () => ({ getDb: vi.fn() }));

describe("FlowSites universal tracking", () => {
  beforeEach(() => vi.resetAllMocks());
  const input = {
    token: "a".repeat(48),
    path: "/services",
    sessionId: randomUUID(),
    device: "desktop" as const,
  };

  it("uses only public marketing paths and a configured HTTPS site origin", () => {
    expect(websiteOrigins("https://www.example.com/")).toEqual([
      "https://www.example.com",
      "https://example.com",
    ]);
    expect(websiteOrigins("https://localhost")).toEqual([]);
    expect(websiteOrigins("https://127.0.0.1/")).toEqual([]);
    expect(
      trackingEvent.safeParse({ ...input, path: "/admin/overview" }).success
    ).toBe(false);
    expect(
      trackingEvent.safeParse({
        ...input,
        path: "/contact?email=demo@example.com",
      }).success
    ).toBe(false);
    expect(trackingEvent.safeParse(input).success).toBe(true);
  });

  it("does not issue legacy tracking tokens to anonymous callers", async () => {
    const context = {
      req: { cookies: {}, headers: {} } as TrpcContext["req"],
      res: { setHeader: vi.fn() } as unknown as TrpcContext["res"],
      user: null,
    };
    await expect(
      analyticsRouter.createCaller(context).getToken({ projectId: 17 })
    ).rejects.toMatchObject({ code: "FORBIDDEN" });
  });

  it("does not bootstrap tracking when a site domain is unknown or ambiguous", async () => {
    const context = {
      req: {
        cookies: {},
        headers: { origin: "https://example.com" },
      } as TrpcContext["req"],
      res: { setHeader: vi.fn() } as unknown as TrpcContext["res"],
      user: null,
    };
    const selectDistinct = vi.fn(() => ({
      from: () => ({
        innerJoin: () => ({
          where: () => ({ limit: async () => [{ id: 1 }, { id: 2 }] }),
        }),
      }),
    }));
    const insert = vi.fn();
    vi.mocked(getDb).mockResolvedValue({
      selectDistinct,
      insert,
    } as unknown as Awaited<ReturnType<typeof getDb>>);
    await expect(
      analyticsRouter.createCaller(context).bootstrapWebsite()
    ).resolves.toEqual({ token: null });
    expect(insert).not.toHaveBeenCalled();
  });

  it("records scoped page views and clicks without recording contact data", async () => {
    const values = vi.fn().mockResolvedValue(undefined);
    const insert = vi.fn(() => ({ values }));
    const select = vi.fn(() => ({
      from: () => ({
        innerJoin: () => ({
          where: () => ({
            limit: async () => [{ id: 17, domain: "www.example.com" }],
          }),
        }),
      }),
    }));
    vi.mocked(getDb).mockResolvedValue({ select, insert } as unknown as Awaited<
      ReturnType<typeof getDb>
    >);
    await expect(
      recordWebsiteEvent("https://different.example.com", input)
    ).resolves.toEqual({ ok: false });
    expect(insert).not.toHaveBeenCalled();
    await expect(
      recordWebsiteEvent("https://example.com", {
        ...input,
        referrer: "https://search.example/path?private=1",
        utmCampaign: "winter",
      })
    ).resolves.toEqual({ ok: true });
    expect(insert).toHaveBeenLastCalledWith(pageViews);
    expect(values).toHaveBeenLastCalledWith(
      expect.objectContaining({
        projectId: 17,
        referrer: "https://search.example",
        utmCampaign: "winter",
      })
    );
    await expect(
      recordWebsiteEvent("https://www.example.com", {
        ...input,
        click: { x: 0.2, y: 0.4 },
      })
    ).resolves.toEqual({ ok: true });
    expect(insert).toHaveBeenLastCalledWith(heatmapClicks);
  });

  it("does not let the website monitor connect to private or reserved addresses", () => {
    for (const address of [
      "127.0.0.1",
      "10.1.2.3",
      "169.254.169.254",
      "172.16.1.2",
      "192.168.1.1",
      "100.64.0.1",
      "192.0.2.1",
      "198.51.100.1",
      "203.0.113.1",
      "224.0.0.1",
    ]) {
      expect(publicIpv4(address)).toBe(false);
    }
    expect(publicIpv4("8.8.8.8")).toBe(true);
  });

  it("does not track before consent and stops after revocation", () => {
    const fetch = vi.fn().mockResolvedValue({});
    const listeners = new Map<string, (event?: unknown) => void>();
    const storage = new Map<string, string>();
    const location = { pathname: "/", search: "?utm_campaign=winter" };
    const window = {
      addEventListener: vi.fn(),
      dispatchEvent: vi.fn(),
      scrollY: 0,
    } as Record<string, any>;
    window.top = window.self = window;
    const history = {
      pushState: () => {
        location.pathname = "/services";
      },
      replaceState: () => {},
    };
    const document = {
      currentScript: {
        dataset: { token: input.token },
        src: "https://flow-sites.com/flowsites-analytics.js",
      },
      referrer: "https://search.example/results?private=1",
      documentElement: { clientWidth: 1000, scrollHeight: 2000 },
      addEventListener: (name: string, listener: (event?: unknown) => void) =>
        listeners.set(name, listener),
    };
    runInNewContext(
      readFileSync("client/public/flowsites-analytics.js", "utf8"),
      {
        window,
        history,
        document,
        location,
        URL,
        URLSearchParams,
        Event,
        fetch,
        navigator: { userAgent: "desktop" },
        crypto: { randomUUID },
        sessionStorage: {
          getItem: (key: string) => storage.get(key),
          setItem: (key: string, value: string) => storage.set(key, value),
          removeItem: (key: string) => storage.delete(key),
        },
      }
    );
    expect(fetch).not.toHaveBeenCalled();
    window.FlowSitesAnalytics.enable({ paths: ["/", "/services"] });
    expect(fetch).toHaveBeenCalledTimes(1);
    history.pushState();
    expect(fetch).toHaveBeenCalledTimes(2);
    listeners.get("click")?.({ isTrusted: true, clientX: 200, clientY: 400 });
    expect(fetch).toHaveBeenCalledTimes(3);
    const event = JSON.parse(fetch.mock.calls[0][1].body).json;
    expect(event).toMatchObject({
      path: "/",
      referrer: "https://search.example",
      utmCampaign: "winter",
    });
    window.FlowSitesAnalytics.disable();
    listeners.get("click")?.({ isTrusted: true, clientX: 2, clientY: 3 });
    expect(fetch).toHaveBeenCalledTimes(3);
    expect(storage.size).toBe(0);
  });
});
