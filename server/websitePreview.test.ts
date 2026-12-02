import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { WebsiteWorkspace } from "../client/src/components/PortalWorkspace";

describe("website preview initial view", () => {
  it("opens a live desktop website immediately and retains the saved preview option", () => {
    const html = renderToStaticMarkup(React.createElement(WebsiteWorkspace, { url: "https://www.mydojoma.com/", onBack: () => {} }));
    expect(html).toContain('<iframe');
    expect(html).toContain('title="Desktop website preview"');
    expect(html).toContain('Show saved preview');
    expect(html).not.toContain('alt="Saved screenshot of the website"');
  });

  it("shows the unconfigured state when a website URL has not been provided", () => {
    const html = renderToStaticMarkup(React.createElement(WebsiteWorkspace, { url: null, onBack: () => {} }));
    expect(html).not.toContain('<iframe');
    expect(html).toContain('added to this project');
  });
});
