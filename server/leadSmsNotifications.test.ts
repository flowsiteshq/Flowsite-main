import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { sendSms } from "./800com";
import { notifyStaffOfNewLead } from "./leadSmsNotifications";

vi.mock("./800com", () => ({ sendSms: vi.fn() }));
const lead = {
  id: 12,
  businessName: "Example Business",
  contactName: "Example Contact",
  phone: "555-555-0100",
  email: "example@example.com",
  primaryGoal: "Website design",
  createdAt: new Date("2026-12-02T15:00:00Z"),
};

describe("new CRM lead SMS alerts", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    vi.stubEnv("FLOWSITES_LEAD_SMS_SENDER", "+18775550100");
    vi.stubEnv("FLOWSITES_LEAD_SMS_API_KEY", "test-key");
    vi.stubEnv(
      "FLOWSITES_LEAD_SMS_RECIPIENTS",
      "+15555550101,+15555550102,+15555550103,+15555550101,invalid"
    );
    vi.mocked(sendSms).mockResolvedValue({ success: true });
  });
  afterEach(() => vi.unstubAllEnvs());
  it("sends one internal alert per configured number using the dedicated sender", async () => {
    await notifyStaffOfNewLead(lead);
    expect(sendSms).toHaveBeenCalledTimes(3);
    for (const number of ["+15555550101", "+15555550102", "+15555550103"]) {
      expect(sendSms).toHaveBeenCalledWith(
        {
          recipient: number,
          message: expect.stringContaining("NEW FLOWSITES LEAD"),
        },
        { sender: "+18775550100", apiKey: "test-key" }
      );
    }
    const message = vi.mocked(sendSms).mock.calls[0][0].message;
    for (const field of [
      lead.businessName,
      lead.contactName,
      lead.phone,
      lead.email,
      lead.primaryGoal,
      "Inquiry:",
      "/flowsites-admin-leads",
    ])
      expect(message).toContain(field);
  });
  it("keeps other alerts independent when one fails", async () => {
    vi.mocked(sendSms).mockRejectedValueOnce(new Error("provider unavailable"));
    await expect(notifyStaffOfNewLead(lead)).resolves.toBeUndefined();
    expect(sendSms).toHaveBeenCalledTimes(3);
  });
  it("does not send without the dedicated credentials", async () => {
    vi.stubEnv("FLOWSITES_LEAD_SMS_API_KEY", "");
    await notifyStaffOfNewLead(lead);
    expect(sendSms).not.toHaveBeenCalled();
  });
});
