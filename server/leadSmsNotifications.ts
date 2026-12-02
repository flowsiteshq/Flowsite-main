import { sendSms } from "./800com";

interface LeadAlert {
  id: number;
  businessName: string;
  contactName?: string | null;
  phone?: string | null;
  email?: string | null;
  primaryGoal?: string | null;
  createdAt: Date;
}

/** Staff alerts use the configured MyDojo sender and a fixed server-side recipient list. */
export async function notifyStaffOfNewLead(lead: LeadAlert): Promise<void> {
  const sender = process.env.FLOWSITES_LEAD_SMS_SENDER;
  const apiKey = process.env.FLOWSITES_LEAD_SMS_API_KEY;
  const recipients = Array.from(
    new Set(
      (process.env.FLOWSITES_LEAD_SMS_RECIPIENTS || "")
        .split(",")
        .map(number => number.trim())
        .filter(number => /^\+1\d{10}$/.test(number))
    )
  );
  if (!sender || !apiKey || recipients.length === 0) return;

  const clean = (value: string | null | undefined, limit: number) =>
    value?.replace(/\s+/g, " ").trim().slice(0, limit) || "Not provided";
  const timestamp = lead.createdAt.toLocaleString("en-US", {
    timeZone: "America/Chicago",
    timeZoneName: "short",
  });
  const email = lead.email?.endsWith(".invalid") ? null : lead.email;
  const message = [
    "NEW FLOWSITES LEAD",
    `Business: ${clean(lead.businessName, 80)}`,
    `Name: ${clean(lead.contactName, 65)}`,
    `Phone: ${clean(lead.phone, 40)}`,
    `Email: ${clean(email, 100)}`,
    `Interest: ${clean(lead.primaryGoal, 100)}`,
    `Inquiry: ${timestamp}`,
    "https://flow-sites.com/flowsites-admin-leads",
  ].join("\n");
  const outcomes = await Promise.allSettled(
    recipients.map(recipient =>
      sendSms({ recipient, message }, { sender, apiKey })
    )
  );
  const failed = outcomes.filter(
    outcome => outcome.status === "rejected" || !outcome.value.success
  ).length;
  if (failed)
    console.warn(
      `[Lead SMS] Lead ${lead.id}: ${failed} of ${recipients.length} staff alerts failed.`
    );
}
