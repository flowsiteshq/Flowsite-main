import { describe, expect, it } from "vitest";
import { injectSeoMetadata, isPrivatePath } from "./_core/seo";

const template = `<!doctype html><html><head>
  <title>Default</title>
  <meta name="title" content="Default" />
  <meta name="description" content="Default description" />
  <meta name="robots" content="index,follow" />
  <meta property="og:title" content="Default" />
  <meta property="og:description" content="Default" />
  <meta property="og:url" content="https://www.flow-sites.com/" />
  <meta name="twitter:title" content="Default" />
  <meta name="twitter:description" content="Default" />
  <link rel="canonical" href="https://www.flow-sites.com/" />
</head><body></body></html>`;

describe("SEO metadata rendering", () => {
  it("renders unique Houston metadata and a clean canonical URL", () => {
    const html = injectSeoMetadata(template, "/houston-web-design?utm_source=facebook");
    expect(html).toContain("Houston Web Design &amp; AI Automation Company | FlowSites");
    expect(html).toContain('href="https://www.flow-sites.com/houston-web-design"');
    expect(html).not.toContain("utm_source");
  });

  it("prevents private workspaces from being indexed", () => {
    const html = injectSeoMetadata(template, "/flowsites-admin-leads");
    expect(isPrivatePath("/flowsites-admin-leads")).toBe(true);
    expect(html).toContain('content="noindex,nofollow"');
  });

  it("creates descriptive metadata for industry pages", () => {
    const html = injectSeoMetadata(template, "/industries/martial-arts");
    expect(html).toContain("Martial Arts Website Design &amp; Automation | FlowSites");
    expect(html).toContain('href="https://www.flow-sites.com/industries/martial-arts"');
  });
});
