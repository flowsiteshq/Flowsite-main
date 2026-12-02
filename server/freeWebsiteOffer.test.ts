import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const read = (path: string) => readFileSync(path, "utf8");

describe("standalone free website ad funnel", () => {
  it("registers the focused standalone page and uses the $49 offer", () => {
    const page = read("client/src/pages/FreeWebsiteOffer.tsx");
    expect(read("client/src/App.tsx")).toContain('path="/free-website-offer" component={FreeWebsiteOffer}');
    expect(read("client/src/components/Layout.tsx")).toContain('"/free-website-offer"');
    expect(page).toContain("$49/month");
    expect(page).toContain("trpc.leads.captureCampaignInquiry.useMutation");
    expect(page).toContain('/schedule?from=free-website-offer');
    expect(page).toContain('sessionStorage.setItem');
    expect(read("client/src/pages/BookCall.tsx")).toContain('saved.guestEmail');
  });
  it("stores the contact and campaign source before attempting notifications", () => {
    const router = read("server/routers.ts").split("captureCampaignInquiry: publicProcedure")[1].split("captureExitIntent: publicProcedure")[0];
    expect(router).toContain("contactName: input.contactName");
    expect(router).toContain("phone: input.phone");
    expect(router).toContain('source: social ? "social" : "website"');
    expect(router).toContain("input.campaignName");
    expect(router.indexOf("await createWizardSubmission")).toBeLessThan(router.indexOf("Promise.allSettled"));
    expect(router).toContain('return { success: true }');
  });
});
