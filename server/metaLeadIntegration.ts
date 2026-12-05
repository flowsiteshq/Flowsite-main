import { createHmac, timingSafeEqual } from "node:crypto";
import { SignJWT, jwtVerify } from "jose";
import { eq, isNull, and } from "drizzle-orm";
import type { Express, Request, Response } from "express";
import express from "express";
import { wizardSubmissions, metaLeadReceipts } from "../drizzle/schema";
import { getDb } from "./db";
import { notifyStaffOfNewLead } from "./leadSmsNotifications";
import { sendEmail } from "./email";
import { z } from "zod";

const pageId = "1256262310910528";
const formIds = new Set(["1633939501840798", "1146585104933736"]);
const tokenSecret = () => {
  if (!process.env.JWT_SECRET) throw new Error("Booking link signing is unavailable");
  return new TextEncoder().encode(process.env.JWT_SECRET);
};

export async function createConsultationLink(leadId: number) {
  const token = await new SignJWT({ leadId }).setProtectedHeader({ alg: "HS256" })
    .setAudience("flowsites-consultation").setIssuedAt().setExpirationTime("7d").sign(tokenSecret());
  return `https://flow-sites.com/schedule#leadToken=${encodeURIComponent(token)}`;
}

export async function resolveConsultationLead(token: string) {
  try {
    const { payload } = await jwtVerify(token, tokenSecret(), { audience: "flowsites-consultation", algorithms: ["HS256"] });
    if (typeof payload.leadId !== "number" || !Number.isSafeInteger(payload.leadId)) return null;
    const db = await getDb();
    if (!db) return null;
    const [lead] = await db.select().from(wizardSubmissions).where(and(eq(wizardSubmissions.id, payload.leadId), isNull(wizardSubmissions.removedAt))).limit(1);
    if (!lead?.contactName) return null;
    return { leadId: lead.id, guestName: lead.contactName, guestEmail: lead.email, guestPhone: lead.phone, businessName: lead.businessName };
  } catch { return null; }
}

const graphLead = z.object({ id: z.string(), form_id: z.string(), created_time: z.string(), ad_id: z.string().optional(), field_data: z.array(z.object({ name: z.string(), values: z.array(z.string()) })) });

async function importLead(id: string) {
  const accessToken = process.env.META_LEAD_PAGE_ACCESS_TOKEN;
  if (!accessToken) throw new Error("Meta lead access is not configured");
  const url = new URL(`https://graph.facebook.com/${process.env.META_GRAPH_VERSION || "v24.0"}/${id}`);
  url.searchParams.set("fields", "id,form_id,created_time,ad_id,field_data");
  const response = await fetch(url, { headers: { Authorization: `Bearer ${accessToken}` }, signal: AbortSignal.timeout(10000) });
  if (!response.ok) throw new Error("Meta lead retrieval failed");
  const lead = graphLead.parse(await response.json());
  if (lead.id !== id || !formIds.has(lead.form_id)) throw new Error("Unexpected lead identity");
  const fields = Object.fromEntries(lead.field_data.map(f => [f.name.toLowerCase().replace(/[^a-z0-9]+/g, "_").replace(/_$/, ""), f.values.join(", ").trim()]));
  const find = (prefix: string) => Object.entries(fields).find(([key]) => key.startsWith(prefix))?.[1] || "";
  const data = z.object({ contactName: z.string().min(1).max(255), businessName: z.string().min(1).max(255), email: z.string().email().max(320), phone: z.string().min(1).max(50) }).parse({ contactName: fields.full_name, businessName: fields.company_name, email: fields.email?.toLowerCase(), phone: fields.phone_number || fields.phone });
  const industry = find("what_industry") || "Other";
  const website = find("what_is_your_existing_website");
  const timeline = find("when_would_you_like_to_launch") || "flexible";
  const qualification = find("are_you_comfortable");
  const createdAt = new Date(lead.created_time);
  if (!Number.isFinite(createdAt.getTime())) throw new Error("Invalid lead date");
  const db = await getDb();
  if (!db) throw new Error("Database unavailable");
  const submission = { ...data, businessType: industry.slice(0, 100), website: /^(n\/a|none|no website)$/i.test(website) ? undefined : website.slice(0, 500), colorScheme: "not_specified", primaryGoal: "Website design", timeline: timeline.slice(0, 100), budget: "free_website_49_monthly_offer", source: "social" as const, additionalNotes: `Facebook Instant Form\nMeta lead ID: ${id}\nAd ID: ${lead.ad_id || "Unknown"}\nHosting qualification: ${qualification}\nCurrent website: ${website}`, createdAt };
  let leadId: number;
  try {
    leadId = await db.transaction(async tx => {
      await tx.insert(metaLeadReceipts).values({ metaLeadId: id });
      const result = await tx.insert(wizardSubmissions).values(submission);
      const leadId = Number(result[0].insertId);
      await tx.update(metaLeadReceipts).set({ leadId }).where(eq(metaLeadReceipts.metaLeadId, id));
      return leadId;
    });
  } catch (error) {
    const [existing] = await db.select().from(metaLeadReceipts).where(eq(metaLeadReceipts.metaLeadId, id)).limit(1);
    if (existing?.leadId) return;
    throw error;
  }
  const link = await createConsultationLink(leadId);
  await Promise.allSettled([
    notifyStaffOfNewLead({ ...submission, id: leadId }),
    sendEmail({ to: data.email, subject: "Schedule your free FlowSites consultation", html: `<p>Thank you for applying for a FlowSites website.</p><p><a href="${link}">Choose your consultation time</a>. Your application details are already saved.</p>` }),
  ]);
}

function verifySignature(req: Request) {
  const secret = process.env.META_LEAD_APP_SECRET;
  const signature = req.get("x-hub-signature-256");
  if (!secret || !signature || !Buffer.isBuffer(req.body)) return false;
  const expected = `sha256=${createHmac("sha256", secret).update(req.body).digest("hex")}`;
  return signature.length === expected.length && timingSafeEqual(Buffer.from(signature), Buffer.from(expected));
}

export function registerMetaLeadRoutes(app: Express) {
  app.get("/api/integrations/meta/leadgen", (req: Request, res: Response) => {
    const token = process.env.META_LEAD_VERIFY_TOKEN;
    if (token && req.query["hub.mode"] === "subscribe" && req.query["hub.verify_token"] === token && typeof req.query["hub.challenge"] === "string") return res.status(200).send(req.query["hub.challenge"]);
    return res.sendStatus(403);
  });
  app.post("/api/integrations/meta/leadgen", express.raw({ type: "application/json", limit: "256kb" }), async (req, res) => {
    if (!verifySignature(req)) return res.sendStatus(401);
    try {
      const event = JSON.parse(req.body.toString("utf8"));
      if (event.object !== "page" || !Array.isArray(event.entry)) return res.sendStatus(400);
      for (const entry of event.entry) {
        if (entry.id !== pageId || !Array.isArray(entry.changes)) continue;
        for (const change of entry.changes) {
          const value = change.value;
          if (change.field === "leadgen" && formIds.has(value?.form_id) && typeof value.leadgen_id === "string" && /^\d+$/.test(value.leadgen_id)) await importLead(value.leadgen_id);
        }
      }
      return res.sendStatus(200);
    } catch { console.warn("[Meta lead] Import failed; Meta may retry delivery."); return res.sendStatus(503); }
  });
}
