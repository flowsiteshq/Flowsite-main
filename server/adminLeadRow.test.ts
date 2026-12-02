import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { AdminLeadRow } from "../client/src/pages/AdminCommandCenterPages";

const inquiry = {
  businessName: "Example business", businessType: "other", status: "new",
  contactName: "Example contact", email: "example@example.com",
  phone: "+1 (555) 555-0100", createdAt: new Date("2026-12-02T15:00:00Z"),
};

describe("admin leads table", () => {
  it("renders saved contact details and the inquiry timestamp", () => {
    const html = renderToStaticMarkup(React.createElement(AdminLeadRow, { row: inquiry }));
    expect(html).toContain("Example contact");
    expect(html).toContain('href="mailto:example@example.com"');
    expect(html).toContain('href="tel:+15555550100"');
    expect(html).toContain('dateTime="2026-12-02T15:00:00.000Z"');
    expect(html).toContain("Dec 2, 2026");
  });
  it("identifies genuinely missing fields", () => {
    const html = renderToStaticMarkup(React.createElement(AdminLeadRow, { row: { ...inquiry, contactName: null, phone: "", email: "", createdAt: null } }));
    expect(html.match(/Not provided/g)).toHaveLength(3);
    expect(html).toContain("Not recorded");
  });
});
