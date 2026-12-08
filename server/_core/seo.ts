type PageMetadata = {
  title: string;
  description: string;
};

const SITE_URL = "https://www.flow-sites.com";

const pageMetadata: Record<string, PageMetadata> = {
  "/": {
    title: "Houston Web Design, AI Automation & Marketing | FlowSites",
    description: "Houston-based FlowSites builds high-converting websites, AI automation, lead generation systems, and marketing creative for businesses across the United States.",
  },
  "/houston-web-design": {
    title: "Houston Web Design & AI Automation Company | FlowSites",
    description: "Houston web design, AI automation, lead generation, and digital marketing from a local U.S.-based team. Request a free consultation with FlowSites.",
  },
  "/services": {
    title: "Web Design, AI Automation & Lead Generation Services | FlowSites",
    description: "Explore FlowSites website design, AI automation, lead capture, CRM integration, video production, and ongoing digital marketing services.",
  },
  "/portfolio": {
    title: "Website Design Portfolio & Client Work | FlowSites",
    description: "See websites, software, customer journeys, and automation systems FlowSites has created for martial arts, restaurants, professional services, and local businesses.",
  },
  "/contact": {
    title: "Contact FlowSites | Houston Web Design Consultation",
    description: "Talk with the Houston-based FlowSites team about your website, AI automation, lead generation, software, or digital marketing project.",
  },
  "/free-website": {
    title: "Apply for a Free Business Website | FlowSites",
    description: "Apply for the FlowSites free business website offer and schedule a consultation with our U.S.-based team.",
  },
  "/free-website-offer": {
    title: "Free Website Offer for Business Owners | FlowSites",
    description: "Tell FlowSites about your business, apply for a free website, and schedule your consultation with our U.S.-based team.",
  },
  "/ai-services": {
    title: "AI Automation Services for Small Businesses | FlowSites",
    description: "Automate lead follow-up, booking, customer communication, and repetitive business workflows with practical AI systems from FlowSites.",
  },
  "/ai-video-studio": {
    title: "AI Video Production for Businesses | FlowSites",
    description: "Create cinematic business videos, advertisements, and social media creative with the FlowSites AI Video Studio.",
  },
};

const privatePrefixes = [
  "/admin",
  "/flowsites-admin",
  "/portal",
  "/client-portal",
  "/client-login",
  "/client-billing",
  "/client-setup",
  "/client-reset-password",
  "/accept-invite",
  "/accept-tech-invite",
  "/invoice/",
  "/rep-dashboard",
  "/rep-login",
  "/login",
  "/forgot-password",
  "/reset-password",
  "/analyzer/results/",
];

function escapeHtml(value: string) {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll('"', "&quot;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;");
}

function normalizePath(url: string) {
  const pathname = url.split("?")[0].split("#")[0] || "/";
  if (pathname === "/") return pathname;
  return pathname.replace(/\/+$/, "");
}

function replaceMeta(html: string, attribute: "name" | "property", key: string, content: string) {
  const escaped = escapeHtml(content);
  const pattern = new RegExp(`<meta\\s+${attribute}=["']${key}["'][^>]*>`, "i");
  const tag = `<meta ${attribute}="${key}" content="${escaped}" />`;
  return pattern.test(html) ? html.replace(pattern, tag) : html.replace("</head>", `  ${tag}\n  </head>`);
}

export function isPrivatePath(url: string) {
  const pathname = normalizePath(url);
  return privatePrefixes.some((prefix) => pathname === prefix || pathname.startsWith(prefix));
}

export function injectSeoMetadata(template: string, url: string) {
  const pathname = normalizePath(url);
  const industryMatch = pathname.match(/^\/industries\/([a-z0-9-]+)$/);
  const caseStudyMatch = pathname.match(/^\/case-study\/([a-z0-9-]+)$/);
  const fallback = pageMetadata["/"];
  const metadata = pageMetadata[pathname] || (industryMatch ? {
    title: `${industryMatch[1].split("-").map((word) => word[0].toUpperCase() + word.slice(1)).join(" ")} Website Design & Automation | FlowSites`,
    description: `Conversion-focused website design, lead capture, and business automation for ${industryMatch[1].replaceAll("-", " ")} businesses from FlowSites.`,
  } : caseStudyMatch ? {
    title: `${caseStudyMatch[1].split("-").map((word) => word[0].toUpperCase() + word.slice(1)).join(" ")} Website Case Study | FlowSites`,
    description: `See how FlowSites approached website design, customer experience, and digital growth for ${caseStudyMatch[1].replaceAll("-", " ")}.`,
  } : fallback);
  const canonical = `${SITE_URL}${pathname === "/" ? "/" : pathname}`;

  let html = template.replace(/<title>[^<]*<\/title>/i, `<title>${escapeHtml(metadata.title)}</title>`);
  html = replaceMeta(html, "name", "title", metadata.title);
  html = replaceMeta(html, "name", "description", metadata.description);
  html = replaceMeta(html, "property", "og:title", metadata.title);
  html = replaceMeta(html, "property", "og:description", metadata.description);
  html = replaceMeta(html, "property", "og:url", canonical);
  html = replaceMeta(html, "name", "twitter:title", metadata.title);
  html = replaceMeta(html, "name", "twitter:description", metadata.description);
  html = replaceMeta(html, "name", "robots", isPrivatePath(pathname) ? "noindex,nofollow" : "index,follow,max-image-preview:large,max-snippet:-1,max-video-preview:-1");
  html = html.replace(/<link\s+rel=["']canonical["'][^>]*>/i, `<link rel="canonical" href="${canonical}" />`);
  return html;
}
