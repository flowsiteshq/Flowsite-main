import { resolve4 } from "node:dns/promises";
import { request } from "node:https";
import { and, eq, isNull, isNotNull, asc } from "drizzle-orm";
import {
  clientAccounts,
  clientProjects,
  portalWebsiteChecks,
} from "../drizzle/schema";
import { getDb } from "./db";
import { websiteOrigins } from "./websiteTracking";

const interval = 15 * 60 * 1000;

// Only connect to a public IPv4 address on HTTPS. DNS results are pinned to the
// connection, redirects are never followed, and TLS checks still use the hostname.
export function publicIpv4(address: string) {
  const parts = address.split(".").map(Number);
  if (
    parts.length !== 4 ||
    parts.some(n => !Number.isInteger(n) || n < 0 || n > 255)
  )
    return false;
  const [a, b, c] = parts;
  if (a === 0 || a === 10 || a === 127 || a >= 224) return false;
  if (a === 100 && b >= 64 && b <= 127) return false;
  if ((a === 169 && b === 254) || (a === 172 && b >= 16 && b <= 31))
    return false;
  if (
    a === 192 &&
    (b === 168 || b === 0 || b === 88 || (b === 52 && c === 193))
  )
    return false;
  if (a === 198 && (b === 18 || b === 19 || (b === 51 && c === 100)))
    return false;
  if (a === 203 && b === 0 && c === 113) return false;
  return true;
}

async function checkSite(
  origin: string
): Promise<{ reachable: number; statusCode: number | null } | null> {
  const hostname = new URL(origin).hostname;
  let addresses: string[];
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    addresses = await Promise.race([
      resolve4(hostname),
      new Promise<never>((_, reject) => {
        timer = setTimeout(() => reject(new Error("DNS timeout")), 3500);
      }),
    ]);
  } catch {
    return { reachable: 0, statusCode: null };
  } finally {
    clearTimeout(timer);
  }
  if (!addresses.length || addresses.some(address => !publicIpv4(address)))
    return null;
  return new Promise(resolve => {
    const req = request(
      {
        hostname: addresses[0],
        servername: hostname,
        port: 443,
        path: "/",
        method: "HEAD",
        headers: {
          Host: hostname,
          "User-Agent": "FlowSites-Website-Monitor/1.0",
        },
        rejectUnauthorized: true,
      },
      res => {
        res.resume();
        const statusCode = res.statusCode ?? null;
        clearTimeout(deadline);
        resolve({
          reachable: statusCode && statusCode < 400 ? 1 : 0,
          statusCode,
        });
      }
    );
    const deadline = setTimeout(() => req.destroy(), 6000);
    req.on("error", () => {
      clearTimeout(deadline);
      resolve({ reachable: 0, statusCode: null });
    });
    req.end();
  });
}

let active = false;
let cursor = 0;
async function runChecks() {
  if (active) return;
  active = true;
  try {
    const db = await getDb();
    if (!db) return;
    const checkedAt = new Date(Math.floor(Date.now() / interval) * interval);
    const projects = await db
      .selectDistinct({
        id: clientProjects.id,
        domain: clientProjects.websiteDomain,
      })
      .from(clientProjects)
      .innerJoin(
        clientAccounts,
        eq(clientAccounts.projectId, clientProjects.id)
      )
      .where(
        and(
          isNull(clientProjects.portalAccessRevokedAt),
          isNull(clientAccounts.removedAt),
          isNotNull(clientProjects.websiteDomain)
        )
      )
      .orderBy(asc(clientProjects.id));
    if (!projects.length) return;
    const batch = projects.slice(cursor, cursor + 100);
    cursor =
      cursor + batch.length >= projects.length ? 0 : cursor + batch.length;
    for (let offset = 0; offset < batch.length; offset += 5) {
      await Promise.allSettled(
        batch.slice(offset, offset + 5).map(async project => {
          const [origin] = websiteOrigins(project.domain);
          if (!origin) return;
          const [existing] = await db
            .select({ id: portalWebsiteChecks.id })
            .from(portalWebsiteChecks)
            .where(
              and(
                eq(portalWebsiteChecks.projectId, project.id),
                eq(portalWebsiteChecks.checkedAt, checkedAt)
              )
            )
            .limit(1);
          if (existing) return;
          const response = await checkSite(origin);
          if (!response) return;
          await db
            .insert(portalWebsiteChecks)
            .values({ projectId: project.id, checkedAt, ...response })
            .onDuplicateKeyUpdate({ set: { checkedAt } });
        })
      );
    }
  } catch {
    console.error("[website monitor] Check cycle unavailable");
  } finally {
    active = false;
  }
}

export function startWebsiteMonitor() {
  if (process.env.NODE_ENV !== "production") return;
  void runChecks();
  setInterval(() => void runChecks(), interval).unref();
}
