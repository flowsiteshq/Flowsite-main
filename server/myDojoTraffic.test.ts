import { beforeEach, describe, expect, it, vi } from "vitest";
import { recordMyDojoPageView } from "./myDojoTraffic";
import { getDb } from "./db";

vi.mock("./db", () => ({ getDb: vi.fn() }));

describe("MyDojo website traffic", () => {
  beforeEach(() => vi.resetAllMocks());
  const input = { path: "/", sessionId: "d3abde52-6234-4ee9-bb95-0f4e24ca46e2", device: "desktop" as const };

  it("rejects unrecognized website origins and private routes", async () => {
    await expect(recordMyDojoPageView(undefined, input)).resolves.toEqual({ ok: false });
    await expect(recordMyDojoPageView("https://www.mydojoma.com", { ...input, path: "/admin" })).resolves.toEqual({ ok: false });
    expect(getDb).not.toHaveBeenCalled();
  });

  it("uses only a uniquely matched project for anonymous traffic", async () => {
    const values = vi.fn().mockResolvedValue(undefined);
    const select = vi.fn().mockReturnValue({
      from: () => ({ where: () => ({ limit: async () => [{ id: 2 }] }) }),
    });
    vi.mocked(getDb).mockResolvedValue({ select, insert: () => ({ values }) } as unknown as Awaited<ReturnType<typeof getDb>>);
    await expect(recordMyDojoPageView("https://www.mydojoma.com", input)).resolves.toEqual({ ok: true });
    expect(values).toHaveBeenCalledWith({ projectId: 2, pagePath: "/", sessionId: input.sessionId, deviceType: "desktop" });
  });
});
