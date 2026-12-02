import { and, inArray, isNull } from "drizzle-orm";
import { clientProjects, pageViews } from "../drizzle/schema";
import { getDb } from "./db";

export const myDojoOrigins = [
  "https://www.mydojoma.com",
  "https://mydojoma.com",
];
const domains = myDojoOrigins.flatMap(origin => [
  origin,
  origin + "/",
  new URL(origin).hostname,
  new URL(origin).hostname + "/",
]);

// Collect public marketing pages only. No account, enrollment, payment or member identifiers.
const publicPages = new Set([
  "/",
  "/kids-martial-arts",
  "/adult-kickboxing",
  "/programs",
  "/programs/kickboxing",
  "/homeschool",
  "/summer-camp",
  "/birthday-parties",
  "/schedule",
  "/events",
  "/testimonials",
  "/about",
  "/contact",
]);

export async function recordMyDojoPageView(
  origin: string | undefined,
  input: {
    path: string;
    sessionId: string;
    device: "desktop" | "mobile" | "tablet";
  }
) {
  if (
    !origin ||
    !myDojoOrigins.includes(origin) ||
    !publicPages.has(input.path)
  )
    return { ok: false };
  const db = await getDb();
  if (!db) return { ok: false };
  const projects = await db
    .select({ id: clientProjects.id })
    .from(clientProjects)
    .where(
      and(
        inArray(clientProjects.websiteDomain, domains),
        isNull(clientProjects.portalAccessRevokedAt)
      )
    )
    .limit(2);
  if (projects.length !== 1) return { ok: false };
  await db.insert(pageViews).values({
    projectId: projects[0].id,
    pagePath: input.path,
    sessionId: input.sessionId,
    deviceType: input.device,
  });
  return { ok: true };
}

type SiteCheck = { reachable: boolean | null; checkedAt: string };
let lastCheck: SiteCheck | undefined;
let pendingCheck: Promise<SiteCheck> | undefined;

export async function checkMyDojoSite(domain: string | null) {
  if (!domain || !domains.includes(domain)) return null;
  if (lastCheck && Date.now() - Date.parse(lastCheck.checkedAt) < 120000)
    return lastCheck;
  if (!pendingCheck) {
    pendingCheck = (async () => {
      let reachable: boolean | null = null;
      try {
        const response = await fetch("https://www.mydojoma.com/", {
          method: "HEAD",
          redirect: "manual",
          signal: AbortSignal.timeout(4500),
        });
        reachable = response.ok ? true : null;
      } catch {
        /* Network failure does not prove the website is down. */
      }
      lastCheck = { reachable, checkedAt: new Date().toISOString() };
      return lastCheck;
    })().finally(() => {
      pendingCheck = undefined;
    });
  }
  return pendingCheck;
}
