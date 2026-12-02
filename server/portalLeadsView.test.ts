import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { PortalLeads } from "../client/src/components/PortalWorkspace";

vi.mock("../client/src/lib/trpc", () => ({
  trpc: {
    useUtils: () => ({}),
    portalWorkspace: {
      leads: {
        useQuery: () => ({
          data: [
            {
              id: 1,
              name: "Example inquiry",
              email: "inquiry@example.com",
              phone: "+1 (555) 555-0100",
              source: "Website form",
              status: "new",
              createdAt: new Date("2026-12-02T15:00:00Z"),
            },
            {
              id: 2,
              name: "Second inquiry",
              email: null,
              phone: null,
              source: "Website form",
              status: "new",
              createdAt: new Date("2026-12-01T15:00:00Z"),
            },
          ],
        }),
      },
      setLeadStatus: { useMutation: () => ({}) },
      rotateLeadIngestKey: { useMutation: () => ({}) },
    },
  },
}));

describe("portal lead contact details", () => {
  it.each([false, true])(
    "shows contact and inquiry details in read-only mode %s",
    readOnly => {
      const html = renderToStaticMarkup(
        React.createElement(PortalLeads, {
          scope: readOnly ? { previewAccountId: 2 } : { projectId: 1 },
          readOnly,
        })
      );
      expect(html).toContain("Email address");
      expect(html).toContain("Phone number");
      expect(html).toContain("Inquiry date &amp; time");
      expect(html).toContain('href="mailto:inquiry@example.com"');
      expect(html).toContain('href="tel:+15555550100"');
      expect(html).toContain('dateTime="2026-12-02T15:00:00.000Z"');
      expect(html).toContain("Dec 2, 2026");
      expect(html.match(/Not provided/g)).toHaveLength(2);
    }
  );
});
