import { useState } from "react";
import { Copy } from "lucide-react";
import { trpc } from "@/lib/trpc";

const panel = "rounded-xl border border-slate-200 bg-white p-4 sm:p-5";
const secondary =
  "inline-flex items-center gap-2 rounded-lg border border-slate-200 px-3 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50";
const primary =
  "rounded-lg bg-blue-600 px-3 py-2 text-sm font-semibold text-white hover:bg-blue-700 disabled:opacity-50";
const formatDate = (value: Date | null) =>
  value ? new Date(value).toLocaleString() : "Waiting for data";

export function AdminWebsiteIntegrations({ accountId }: { accountId: number }) {
  const [open, setOpen] = useState(
    () =>
      new URLSearchParams(window.location.search).get("integrations") === "1"
  );
  const [copied, setCopied] = useState("");
  const query = trpc.portalWorkspace.trackingStatus.useQuery(
    { accountId },
    { enabled: open, retry: false, refetchInterval: open ? 30000 : false }
  );
  const setup = trpc.portalWorkspace.configureTracking.useMutation({
    onSuccess: () => query.refetch(),
  });
  const leads = trpc.portalWorkspace.adminRotateLeadKey.useMutation({
    onSuccess: () => query.refetch(),
  });
  const copy = async (label: string, content: string) => {
    try {
      await navigator.clipboard.writeText(content);
      setCopied(label);
    } catch {
      setCopied("Copy manually");
    }
  };
  const token = query.data?.token;
  const snippet = `<script src="https://flow-sites.com/flowsites-analytics.js"${token ? ` data-token="${token}"` : ""} defer></script>`;
  const consent = `// After the script is loaded and analytics consent is granted:
window.FlowSitesAnalytics.enable({ paths: ["/", "/about", "/services", "/contact"] });
// If analytics consent is revoked:
window.FlowSitesAnalytics.disable();`;

  return (
    <section className={`${panel} mb-4`}>
      <div className="flex items-center justify-between gap-4">
        <div>
          <h2 className="font-bold text-slate-900">Website integrations</h2>
          <p className="text-sm text-slate-500">
            Connect this website’s traffic, heatmaps, campaigns, and lead forms.
          </p>
        </div>
        <button
          className={secondary}
          onClick={() => setOpen(!open)}
          aria-expanded={open}
        >
          {open ? "Close setup" : "Set up tracking"}
        </button>
      </div>
      {open && (
        <div className="mt-4 space-y-4">
          {query.isLoading ? (
            <p className="text-sm text-slate-500">
              Loading integration status…
            </p>
          ) : !query.data ? (
            <p role="alert" className="text-sm text-red-700">
              The integration status is unavailable.
            </p>
          ) : (
            <>
              <div className="grid gap-3 sm:grid-cols-3">
                {[
                  ["Last page view", query.data.lastVisit],
                  ["Last click", query.data.lastClick],
                  ["Last lead", query.data.lastLead],
                ].map(([label, value]) => (
                  <div
                    key={String(label)}
                    className="rounded-lg bg-slate-50 p-3"
                  >
                    <p className="text-xs text-slate-500">{String(label)}</p>
                    <p className="text-sm font-semibold">
                      {formatDate(value as Date | null)}
                    </p>
                  </div>
                ))}
              </div>
              <p className="text-sm text-slate-600">
                Website:{" "}
                <strong>{query.data.domain ?? "Domain required"}</strong>
              </p>
              {!query.data.origins.length ? (
                <p className="text-sm text-amber-800">
                  Add the project’s public HTTPS website domain to configure
                  tracking.
                </p>
              ) : (
                <div className="space-y-2">
                  {!token && (
                    <button
                      className={primary}
                      disabled={setup.isPending}
                      onClick={() => setup.mutate({ accountId })}
                    >
                      Generate project-specific tracking key
                    </button>
                  )}
                  <p className="text-sm text-slate-600">
                    Include this snippet in the website layout. FlowSites
                    automatically matches the registered website domain to this
                    project when no key is supplied. Enable it from the site’s
                    analytics-consent callback and list the public marketing
                    paths.
                  </p>
                  <pre className="whitespace-pre-wrap break-all rounded-lg bg-slate-100 p-3 text-xs">
                    {snippet}
                  </pre>
                  <button
                    className={secondary}
                    onClick={() => copy("Tracking snippet", snippet)}
                  >
                    <Copy size={14} /> Copy snippet
                  </button>
                  <pre className="whitespace-pre-wrap rounded-lg bg-slate-100 p-3 text-xs">
                    {consent}
                  </pre>
                  <button
                    className={secondary}
                    onClick={() => copy("Consent example", consent)}
                  >
                    <Copy size={14} /> Copy consent example
                  </button>
                </div>
              )}
              <div className="border-t border-slate-200 pt-4">
                <h3 className="font-bold">Lead form integration</h3>
                <p className="my-2 text-sm text-slate-600">
                  Send successfully submitted inquiries from the website’s
                  server to{" "}
                  <code>POST /api/trpc/portalWorkspace.submitWebsiteLead</code>.
                  Store the key in the website server’s environment variables.
                </p>
                <button
                  className={secondary}
                  disabled={leads.isPending}
                  onClick={() => {
                    if (
                      !query.data.hasLeadKey ||
                      window.confirm(
                        "Rotate the lead integration key? The previous key will stop working."
                      )
                    )
                      leads.mutate({ accountId });
                  }}
                >
                  {query.data.hasLeadKey
                    ? "Rotate lead integration key"
                    : "Generate lead integration key"}
                </button>
                {leads.data && (
                  <div className="mt-3 space-y-2">
                    <p className="text-sm text-slate-600">
                      Copy the key now. It cannot be retrieved later.
                    </p>
                    <code className="block break-all rounded-lg bg-slate-100 p-3 text-xs">
                      {leads.data.integrationKey}
                    </code>
                    <button
                      className={secondary}
                      onClick={() =>
                        copy("Lead key", leads.data.integrationKey)
                      }
                    >
                      <Copy size={14} /> Copy key
                    </button>
                  </div>
                )}
              </div>
              {(setup.error || leads.error) && (
                <p role="alert" className="text-sm text-red-700">
                  {setup.error?.message ?? leads.error?.message}
                </p>
              )}
              {copied && (
                <p role="status" className="text-sm text-slate-600">
                  {copied === "Copy manually" ? copied : `${copied} copied.`}
                </p>
              )}
            </>
          )}
        </div>
      )}
    </section>
  );
}
