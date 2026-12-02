import React, { useState, type FormEvent, type ReactNode } from "react";
import {
  Activity,
  ArrowLeft,
  BarChart3,
  ExternalLink,
  Globe,
  Monitor,
  Smartphone,
  Users,
} from "lucide-react";
import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { trpc } from "@/lib/trpc";
import { HeatmapTab } from "@/components/HeatmapTab";

export type WorkspaceScope = {
  projectId?: number;
  teamProjectId?: number;
  previewAccountId?: number;
};
export type PortalSection =
  | "overview"
  | "website"
  | "leads"
  | "campaigns"
  | "heatmap";
type Range = 7 | 30 | 90;

const button =
  "rounded-lg border border-slate-200 px-3 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50";
const primary =
  "rounded-lg bg-blue-600 px-3.5 py-2 text-sm font-semibold text-white hover:bg-blue-700 disabled:opacity-50";
const card = "min-w-0 rounded-2xl border border-slate-200 bg-white p-4 sm:p-5";
const date = (value: Date | string) =>
  new Date(value).toLocaleDateString(undefined, {
    month: "short",
    day: "numeric",
    year: "numeric",
  });

export function portalWebsiteUrl(
  domain?: string | null,
  preview?: string | null
) {
  const value = domain?.trim() || preview?.trim();
  if (!value) return null;
  try {
    const url = new URL(
      /^[a-z][a-z0-9+.-]*:/i.test(value) ? value : `https://${value}`
    );
    return (url.protocol === "https:" || url.protocol === "http:") &&
      !url.username &&
      !url.password
      ? url.href
      : null;
  } catch {
    return null;
  }
}

function Status({
  children,
  error = false,
}: {
  children: ReactNode;
  error?: boolean;
}) {
  return (
    <p
      role={error ? "alert" : "status"}
      className={`${card} text-sm ${error ? "text-red-700" : "text-slate-600"}`}
    >
      {children}
    </p>
  );
}

function isMyDojoWebsite(url: string) {
  const parsed = new URL(url);
  return (
    parsed.protocol === "https:" &&
    ["mydojoma.com", "www.mydojoma.com"].includes(parsed.hostname)
  );
}

function WebsiteSnapshot({ url }: { url: string }) {
  const [failed, setFailed] = useState(false);
  const isMyDojo = isMyDojoWebsite(url);
  const source = isMyDojo ? "/portfolio/mydojo-clean.webp" : null;
  return (
    <div className="overflow-hidden rounded-xl border border-slate-200 bg-slate-50">
      {source && !failed ? (
        <img
          src={source}
          alt="Saved screenshot of the website"
          className="block aspect-[16/9] w-full object-cover object-top"
          onError={() => setFailed(true)}
        />
      ) : (
        <div className="flex min-h-44 flex-col items-center justify-center gap-3 p-5 text-center text-slate-600">
          <Globe size={28} className="text-blue-600" />
          <p className="text-sm font-semibold">{new URL(url).hostname}</p>
          <a
            href={url}
            target="_blank"
            rel="noopener noreferrer"
            className="text-sm font-semibold text-blue-700"
          >
            Open live website <ExternalLink size={13} className="inline" />
          </a>
        </div>
      )}
      {source && !failed && (
        <div className="flex items-center justify-between gap-3 bg-white px-3 py-2 text-xs text-slate-500">
          <span>Saved desktop preview</span>
          <a
            href={url}
            target="_blank"
            rel="noopener noreferrer"
            className="font-semibold text-blue-700"
          >
            Visit website <ExternalLink size={12} className="inline" />
          </a>
        </div>
      )}
    </div>
  );
}

function WebsiteFrame({
  url,
  mobile = false,
}: {
  url: string;
  mobile?: boolean;
}) {
  return (
    <div className="overflow-hidden rounded-xl border border-slate-200 bg-slate-100">
      <iframe
        src={url}
        title={`${mobile ? "Mobile" : "Desktop"} website preview`}
        sandbox={
          isMyDojoWebsite(url)
            ? "allow-scripts allow-same-origin"
            : "allow-scripts"
        }
        referrerPolicy="no-referrer"
        className={`mx-auto block h-[65dvh] min-h-96 w-full bg-white ${mobile ? "max-w-[390px]" : ""}`}
      />
    </div>
  );
}

export function WebsiteWorkspace({
  url,
  onBack,
  onRequestEdit,
}: {
  url: string | null;
  onBack: () => void;
  onRequestEdit?: () => void;
}) {
  const [mobile, setMobile] = useState(false);
  const [showLive, setShowLive] = useState(true);
  return (
    <section className={card}>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <button
          className={`${button} inline-flex items-center gap-2`}
          onClick={onBack}
        >
          <ArrowLeft size={16} /> Back to overview
        </button>
        <div
          aria-label="Preview size"
          className="flex gap-1 rounded-lg bg-slate-100 p-1"
        >
          <button
            aria-pressed={showLive && !mobile}
            className={`flex items-center gap-2 rounded-md px-3 py-1.5 text-sm ${showLive && !mobile ? "bg-white text-blue-700 shadow-sm" : "text-slate-600"}`}
            onClick={() => {
              setMobile(false);
              setShowLive(true);
            }}
          >
            <Monitor size={16} />
            Desktop
          </button>
          <button
            aria-pressed={showLive && mobile}
            className={`flex items-center gap-2 rounded-md px-3 py-1.5 text-sm ${showLive && mobile ? "bg-white text-blue-700 shadow-sm" : "text-slate-600"}`}
            onClick={() => {
              setMobile(true);
              setShowLive(true);
            }}
          >
            <Smartphone size={16} />
            Mobile
          </button>
        </div>
        {url && (
          <a
            href={url}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-2 text-sm font-semibold text-blue-700"
          >
            View live site <ExternalLink size={15} />
          </a>
        )}
      </div>
      {onRequestEdit && (
        <button className={`${button} mb-3`} onClick={onRequestEdit}>
          Request an edit
        </button>
      )}
      {url ? (
        <>
          <div className="mb-3 flex items-center justify-between gap-3">
            <p className="text-xs text-slate-500">
              {showLive ? "Live embedded preview" : "Website preview"}
            </p>
            <button className={button} onClick={() => setShowLive(!showLive)}>
              {showLive ? "Show saved preview" : "Open interactive preview"}
            </button>
          </div>
          {showLive ? (
            <WebsiteFrame url={url} mobile={mobile} />
          ) : (
            <WebsiteSnapshot url={url} />
          )}
          <p className="mt-3 text-xs text-slate-500">
            If your site blocks embedded previews, use View live site.
          </p>
        </>
      ) : (
        <Status>A website URL hasn’t been added to this project yet.</Status>
      )}
    </section>
  );
}

export function PortalOverview({
  scope,
  onNavigate,
  healthScore,
  analyticsOnly = false,
}: {
  scope: WorkspaceScope;
  onNavigate: (page: "website" | "leads" | "performance") => void;
  healthScore?: number | null;
  analyticsOnly?: boolean;
}) {
  const [days, setDays] = useState<Range>(30);
  const query = trpc.portalWorkspace.overview.useQuery(
    { ...scope, days },
    { retry: false }
  );
  if (query.isLoading) return <Status>Loading dashboard…</Status>;
  if (!query.data)
    return (
      <Status error>
        {query.error?.message ?? "Dashboard data is unavailable."}
      </Status>
    );
  const {
    views,
    sessions,
    leads,
    daily,
    websiteDomain,
    previewUrl,
    activity,
    siteCheck,
    observedUptime,
    uptimeCheckCount,
  } = query.data;
  const url = portalWebsiteUrl(websiteDomain, previewUrl);
  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <div className={card}>
          <BarChart3 size={19} className="mb-2 text-blue-600" />
          <p className="text-sm text-slate-600">Page views</p>
          <strong className="text-2xl">
            {views?.toLocaleString() ?? "Unavailable"}
          </strong>
        </div>
        <div className={card}>
          <Users size={19} className="mb-2 text-blue-600" />
          <p className="text-sm text-slate-600">Visitor sessions</p>
          <strong className="text-2xl">
            {sessions?.toLocaleString() ?? "Unavailable"}
          </strong>
        </div>
        <button
          onClick={() => onNavigate("leads")}
          className={`${card} text-left hover:border-blue-300`}
        >
          <Users size={19} className="mb-2 text-blue-600" />
          <p className="text-sm text-slate-600">Leads</p>
          <strong className="text-2xl">
            {leads?.toLocaleString() ?? "Unavailable"}
          </strong>
        </button>
        <div className={card}>
          <Activity size={19} className="mb-2 text-blue-600" />
          <p className="text-sm text-slate-600">Observed uptime</p>
          <strong className="text-lg">
            {observedUptime == null
              ? siteCheck?.reachable
                ? "Online"
                : "Waiting for checks"
              : `${observedUptime.toFixed(1)}%`}
          </strong>
          {observedUptime != null && (
            <p className="mt-1 text-xs text-slate-500">
              Based on {uptimeCheckCount} scheduled checks
            </p>
          )}
        </div>
      </div>
      <div
        className={analyticsOnly ? "grid gap-4" : "grid gap-4 xl:grid-cols-2"}
      >
        <section className={card}>
          <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
            <h2 className="font-bold">Traffic trend</h2>
            <select
              aria-label="Overview date range"
              value={days}
              className={button}
              onChange={event => setDays(Number(event.target.value) as Range)}
            >
              <option value={7}>Last 7 days</option>
              <option value={30}>Last 30 days</option>
              <option value={90}>Last 90 days</option>
            </select>
          </div>
          {views == null ? (
            <p className="grid h-[250px] place-items-center text-center text-sm text-slate-500">
              {views == null
                ? "Traffic data is temporarily unavailable."
                : "No page views recorded in this period."}
            </p>
          ) : (
            <div>
              <ResponsiveContainer width="100%" height={225}>
                <AreaChart
                  data={daily}
                  margin={{ left: -22, right: 10, bottom: 2 }}
                >
                  <CartesianGrid vertical={false} stroke="#e2e8f0" />
                  <XAxis
                    dataKey="date"
                    tickFormatter={value => String(value).slice(5)}
                    tick={{ fontSize: 11 }}
                    minTickGap={24}
                  />
                  <YAxis allowDecimals={false} tick={{ fontSize: 11 }} />
                  <Tooltip />
                  <Area
                    name="Page views"
                    dataKey="views"
                    stroke="#2563eb"
                    fill="#dbeafe"
                    strokeWidth={2}
                  />
                </AreaChart>
              </ResponsiveContainer>
              {views === 0 && (
                <p className="mt-3 text-center text-xs text-slate-500">
                  No visits have been recorded in this period. Tracking data
                  will appear here as it is collected.
                </p>
              )}
            </div>
          )}
        </section>
        {!analyticsOnly && (
          <>
            <section className={card}>
              <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
                <h2 className="font-bold">Website preview</h2>
                <button
                  className="text-sm font-semibold text-blue-700"
                  onClick={() => onNavigate("website")}
                >
                  Open Website tab
                </button>
              </div>
              {url ? (
                <WebsiteSnapshot url={url} key={url} />
              ) : (
                <p className="text-sm text-slate-500">
                  A website URL hasn’t been added yet.
                </p>
              )}
            </section>
            <section className={card}>
              <h2 className="flex items-center gap-2 font-bold">
                <Globe size={17} /> Website health
              </h2>
              {siteCheck && (
                <p
                  className={`mt-2 text-sm font-semibold ${siteCheck.reachable ? "text-emerald-700" : "text-amber-700"}`}
                >
                  {siteCheck.reachable
                    ? "Live HTTPS check passed"
                    : "Latest HTTPS check did not pass"}{" "}
                  ·{" "}
                  {new Date(siteCheck.checkedAt).toLocaleTimeString([], {
                    hour: "numeric",
                    minute: "2-digit",
                  })}
                </p>
              )}
              <p className="mt-3 text-sm text-slate-600">
                {typeof healthScore === "number"
                  ? `PageSpeed performance score: ${healthScore}/100`
                  : "No PageSpeed result is available."}
              </p>
              <button
                className="mt-3 text-sm font-semibold text-blue-700"
                onClick={() => onNavigate("performance")}
              >
                Open website health
              </button>
            </section>
            <section className={card}>
              <h2 className="font-bold">Recent activity</h2>
              {activity?.length ? (
                <ul className="mt-2 divide-y divide-slate-100">
                  {activity.map(item => (
                    <li
                      key={item.id}
                      className="flex justify-between gap-3 py-2 text-sm"
                    >
                      <span>New inquiry from {item.name}</span>
                      <time className="text-slate-500">
                        {date(item.createdAt)}
                      </time>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="mt-3 text-sm text-slate-600">
                  {activity == null
                    ? "Lead activity is temporarily unavailable."
                    : "No lead activity in this period."}
                </p>
              )}
            </section>
          </>
        )}
      </div>
    </div>
  );
}

export function PortalLeads({
  scope,
  readOnly,
}: {
  scope: WorkspaceScope;
  readOnly: boolean;
}) {
  const [cursors, setCursors] = useState<number[]>([]);
  const [expanded, setExpanded] = useState<number | null>(null);
  const utils = trpc.useUtils();
  const query = trpc.portalWorkspace.leads.useQuery(
    { ...scope, before: cursors.at(-1) },
    { retry: false }
  );
  const update = trpc.portalWorkspace.setLeadStatus.useMutation({
    onSuccess: () => utils.portalWorkspace.leads.invalidate(),
  });
  const integration = trpc.portalWorkspace.rotateLeadIngestKey.useMutation();
  if (query.isLoading) return <Status>Loading leads…</Status>;
  if (!query.data)
    return (
      <Status error>{query.error?.message ?? "Leads are unavailable."}</Status>
    );
  const rows = query.data.slice(0, 50);
  return (
    <section className={card}>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
        <h2 className="font-bold">Website inquiries</h2>
        {!readOnly && scope.projectId && (
          <button
            className={button}
            disabled={integration.isPending}
            onClick={() => {
              if (
                window.confirm(
                  "Generate a new lead integration key? Any prior key will stop accepting inquiries."
                )
              ) {
                integration.mutate({ projectId: scope.projectId! });
              }
            }}
          >
            Generate integration key
          </button>
        )}
      </div>
      {integration.error && <Status error>{integration.error.message}</Status>}
      {integration.data && (
        <div className="mb-4 rounded-lg bg-blue-50 p-3 text-sm">
          <p>Copy this key for your website’s server. It is only shown now.</p>
          <code className="break-all">{integration.data.integrationKey}</code>
        </div>
      )}
      {update.error && <Status error>{update.error.message}</Status>}
      {rows.length === 0 ? (
        <p className="text-sm text-slate-600">
          No website inquiries have been received yet.
        </p>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full min-w-[760px] text-left text-sm">
            <thead className="bg-slate-50 text-slate-600">
              <tr>
                {[
                  "Name",
                  "Email address",
                  "Phone number",
                  "Inquiry date & time",
                  "Source",
                  "Status",
                ].map(label => (
                  <th key={label} scope="col" className="p-3">
                    {label}
                  </th>
                ))}
              </tr>
            </thead>
            {rows.map(lead => (
              <tbody key={lead.id} className="border-b border-slate-100">
                <tr>
                  <th scope="row" className="p-3">
                    {lead.message ? (
                      <button
                        className="text-left text-blue-700"
                        aria-expanded={expanded === lead.id}
                        onClick={() =>
                          setExpanded(expanded === lead.id ? null : lead.id)
                        }
                      >
                        {lead.name}
                      </button>
                    ) : (
                      lead.name
                    )}
                  </th>
                  <td className="p-3">
                    {lead.email ? (
                      <a
                        className="break-all text-blue-700 hover:underline"
                        href={`mailto:${lead.email}`}
                      >
                        {lead.email}
                      </a>
                    ) : (
                      <span className="text-slate-500">Not provided</span>
                    )}
                  </td>
                  <td className="whitespace-nowrap p-3">
                    {lead.phone ? (
                      <a
                        className="text-blue-700 hover:underline"
                        href={`tel:${lead.phone.replace(/[^+0-9]/g, "")}`}
                      >
                        {lead.phone}
                      </a>
                    ) : (
                      <span className="text-slate-500">Not provided</span>
                    )}
                  </td>
                  <td className="whitespace-nowrap p-3">
                    <time dateTime={new Date(lead.createdAt).toISOString()}>
                      <span className="block font-medium">
                        {date(lead.createdAt)}
                      </span>
                      <span className="block text-xs text-slate-500">
                        {new Date(lead.createdAt).toLocaleTimeString(
                          undefined,
                          {
                            hour: "numeric",
                            minute: "2-digit",
                            timeZoneName: "short",
                          }
                        )}
                      </span>
                    </time>
                  </td>
                  <td className="p-3">{lead.source}</td>
                  <td className="p-3">
                    {!readOnly && scope.projectId ? (
                      <select
                        aria-label={`Status for ${lead.name}`}
                        className={button}
                        value={lead.status}
                        disabled={update.isPending}
                        onChange={event =>
                          update.mutate({
                            projectId: scope.projectId!,
                            leadId: lead.id,
                            status: event.target.value as typeof lead.status,
                          })
                        }
                      >
                        <option value="new">New</option>
                        <option value="contacted">Contacted</option>
                        <option value="closed">Closed</option>
                      </select>
                    ) : (
                      <span className="capitalize">{lead.status}</span>
                    )}
                  </td>
                </tr>
                {expanded === lead.id && (
                  <tr>
                    <td
                      colSpan={6}
                      className="whitespace-pre-wrap bg-slate-50 p-3"
                    >
                      {lead.message}
                    </td>
                  </tr>
                )}
              </tbody>
            ))}
          </table>
        </div>
      )}
      <div className="mt-4 flex gap-2">
        {cursors.length > 0 && (
          <button
            className={button}
            onClick={() => setCursors(cursors.slice(0, -1))}
          >
            Previous page
          </button>
        )}
        {query.data.length > 50 && (
          <button
            className={button}
            onClick={() => setCursors([...cursors, rows[49].id])}
          >
            Next page
          </button>
        )}
      </div>
    </section>
  );
}

export function PortalCampaigns({ scope }: { scope: WorkspaceScope }) {
  const [days, setDays] = useState<Range>(30);
  const query = trpc.portalWorkspace.overview.useQuery(
    { ...scope, days },
    { retry: false }
  );
  return (
    <section className={card}>
      <div className="mb-4 flex items-center justify-between gap-3">
        <h2 className="font-bold">Campaign traffic</h2>
        <select
          className={button}
          aria-label="Campaign date range"
          value={days}
          onChange={event => setDays(Number(event.target.value) as Range)}
        >
          <option value={7}>Last 7 days</option>
          <option value={30}>Last 30 days</option>
          <option value={90}>Last 90 days</option>
        </select>
      </div>
      {query.isLoading ? (
        <Status>Loading campaign traffic…</Status>
      ) : query.error ? (
        <Status error>{query.error.message}</Status>
      ) : query.data?.campaigns == null ? (
        <Status error>Campaign data is temporarily unavailable.</Status>
      ) : !query.data.campaigns.length ? (
        <p className="text-sm text-slate-600">
          No visits from campaign-tagged links in this period.
        </p>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="bg-slate-50">
              <tr>
                {["Campaign", "Source", "Page views", "Visitor sessions"].map(
                  label => (
                    <th scope="col" className="p-3" key={label}>
                      {label}
                    </th>
                  )
                )}
              </tr>
            </thead>
            <tbody>
              {query.data.campaigns.map(row => (
                <tr
                  key={JSON.stringify([row.name, row.source])}
                  className="border-b border-slate-100"
                >
                  <td className="p-3">{row.name}</td>
                  <td className="p-3">{row.source ?? "Unspecified"}</td>
                  <td className="p-3">{row.views}</td>
                  <td className="p-3">{row.sessions}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}

export function PortalTeam({
  scope,
  readOnly,
}: {
  scope: WorkspaceScope;
  readOnly: boolean;
}) {
  const [showInvite, setShowInvite] = useState(false);
  const [email, setEmail] = useState("");
  const query = trpc.portalWorkspace.team.useQuery(scope, { retry: false });
  const invite = trpc.portalWorkspace.invite.useMutation({
    onSuccess: () => {
      setEmail("");
      setShowInvite(false);
      void query.refetch();
    },
  });
  const remove = trpc.portalWorkspace.removeMember.useMutation({
    onSuccess: () => query.refetch(),
  });
  const projectId = scope.projectId;
  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (!readOnly && projectId) invite.mutate({ projectId, email });
  };
  if (query.isLoading) return <Status>Loading team…</Status>;
  if (!query.data)
    return (
      <Status error>
        {query.error?.message ?? "The team is unavailable."}
      </Status>
    );
  return (
    <div
      className={
        showInvite ? "grid items-start gap-4 xl:grid-cols-[1.5fr_1fr]" : ""
      }
    >
      <section className={card}>
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="font-bold">Team access</h2>
            <p className="mt-1 text-sm text-slate-600">
              Manage who can view this workspace.
            </p>
          </div>
          {!readOnly && (
            <button
              className={primary}
              onClick={() => {
                invite.reset();
                setShowInvite(true);
              }}
            >
              Invite team member
            </button>
          )}
        </div>
        {invite.isSuccess && (
          <p role="status" className="mb-3 text-sm text-emerald-700">
            Invitation sent.
          </p>
        )}
        {remove.error && <Status error>{remove.error.message}</Status>}
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="bg-slate-50">
              <tr>
                <th scope="col" className="p-3">
                  Email
                </th>
                <th scope="col" className="p-3">
                  Role
                </th>
                <th scope="col" className="p-3">
                  Status
                </th>
                {!readOnly && (
                  <th scope="col" className="p-3">
                    Access
                  </th>
                )}
              </tr>
            </thead>
            <tbody>
              <tr className="border-b border-slate-100">
                <td className="p-3">{query.data.owner}</td>
                <td className="p-3">Owner</td>
                <td className="p-3">Active</td>
                {!readOnly && <td />}
              </tr>
              {query.data.members.map(member => {
                const active =
                  member.sessionExpiresAt &&
                  new Date(member.sessionExpiresAt).getTime() > Date.now();
                const pending =
                  member.inviteExpiresAt &&
                  new Date(member.inviteExpiresAt).getTime() > Date.now();
                return (
                  <tr className="border-b border-slate-100" key={member.id}>
                    <td className="p-3">{member.email}</td>
                    <td className="p-3">Viewer</td>
                    <td className="p-3">
                      {active ? "Active" : pending ? "Invited" : "Expired"}
                    </td>
                    {!readOnly && (
                      <td className="p-3">
                        {projectId && (
                          <button
                            className={button}
                            disabled={remove.isPending}
                            onClick={() => {
                              if (
                                window.confirm(
                                  `Remove workspace access for ${member.email}?`
                                )
                              )
                                remove.mutate({
                                  projectId,
                                  memberId: member.id,
                                });
                            }}
                          >
                            Remove
                          </button>
                        )}
                      </td>
                    )}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>
      {!readOnly && showInvite && (
        <form onSubmit={submit} className={`${card} space-y-4`}>
          <h2 className="font-bold">Invite team member</h2>
          <label className="block text-sm font-semibold">
            Email address
            <input
              autoFocus
              type="email"
              required
              value={email}
              onChange={event => setEmail(event.target.value)}
              className="mt-2 w-full rounded-lg border border-slate-300 px-3 py-2"
              maxLength={254}
            />
          </label>
          <div className="text-sm">
            <p className="font-semibold">Role</p>
            <p className="mt-1">Viewer</p>
            <p className="text-slate-600">
              Can view website, traffic, leads, and heatmaps. Invitation links
              expire in 7 days. Viewer sessions last 30 days.
            </p>
          </div>
          {invite.error && <Status error>{invite.error.message}</Status>}
          <div className="flex flex-wrap justify-end gap-2">
            <button
              type="button"
              className={button}
              disabled={invite.isPending}
              onClick={() => setShowInvite(false)}
            >
              Cancel
            </button>
            <button className={primary} disabled={invite.isPending}>
              {invite.isPending ? "Sending…" : "Send invitation"}
            </button>
          </div>
        </form>
      )}
    </div>
  );
}

export function PortalTeamViewer() {
  const [token, setToken] = useState(() => window.location.hash.slice(1));
  const [page, setPage] = useState<PortalSection>("overview");
  const [email, setEmail] = useState("");
  const workspaceId = Number(
    new URLSearchParams(window.location.search).get("workspace")
  );
  const viewerScope = {
    teamProjectId:
      Number.isSafeInteger(workspaceId) && workspaceId > 0
        ? workspaceId
        : undefined,
  };
  const requestLink = trpc.portalWorkspace.requestTeamSignIn.useMutation();
  const query = trpc.portalWorkspace.overview.useQuery(
    { ...viewerScope, days: 30 },
    { retry: false, enabled: !token, gcTime: 0 }
  );
  const accept = trpc.portalWorkspace.acceptInvite.useMutation({
    onSuccess: ({ projectId }) => {
      window.history.replaceState(
        null,
        "",
        `/portal/team-view?workspace=${projectId}`
      );
      setToken("");
    },
  });
  const logout = trpc.portalWorkspace.leaveSession.useMutation({
    onSuccess: () => {
      window.location.assign(
        `/portal/team-view?workspace=${query.data?.projectId ?? workspaceId}`
      );
    },
  });
  if (token)
    return (
      <main className="mx-auto max-w-lg px-5 py-14">
        <section className={`${card} space-y-4`}>
          <h1 className="text-2xl font-bold">Join your FlowSites workspace</h1>
          <p className="text-sm text-slate-600">
            Accept your invitation to open the workspace as a viewer.
          </p>
          <button
            className={primary}
            disabled={accept.isPending}
            onClick={() => accept.mutate({ token })}
          >
            {accept.isPending ? "Accepting…" : "Accept invitation"}
          </button>
          {accept.error && (
            <>
              <Status error>{accept.error.message}</Status>
              {workspaceId > 0 && (
                <button
                  className={button}
                  onClick={() => {
                    window.history.replaceState(
                      null,
                      "",
                      `/portal/team-view?workspace=${workspaceId}`
                    );
                    setToken("");
                  }}
                >
                  Request a new sign-in link
                </button>
              )}
            </>
          )}
        </section>
      </main>
    );
  if (
    !query.data &&
    !query.isLoading &&
    Number.isSafeInteger(workspaceId) &&
    workspaceId > 0
  ) {
    return (
      <main className="mx-auto max-w-lg px-5 py-14">
        <form
          className={`${card} space-y-4`}
          onSubmit={event => {
            event.preventDefault();
            requestLink.mutate({ projectId: workspaceId, email });
          }}
        >
          <h1 className="text-2xl font-bold">Team sign in</h1>
          <label className="block text-sm font-semibold">
            Email address
            <input
              className="mt-2 w-full rounded-lg border border-slate-300 px-3 py-2"
              required
              type="email"
              maxLength={254}
              value={email}
              onChange={event => setEmail(event.target.value)}
            />
          </label>
          <button className={primary} disabled={requestLink.isPending}>
            Email me a sign-in link
          </button>
          {requestLink.isSuccess && (
            <p role="status" className="text-sm text-slate-600">
              If this email has accepted access, a sign-in link will arrive
              shortly.
            </p>
          )}
          {requestLink.error && (
            <Status error>{requestLink.error.message}</Status>
          )}
        </form>
      </main>
    );
  }
  if (!query.data)
    return (
      <main className="mx-auto max-w-lg px-5 py-14">
        <Status error={!!query.error}>
          {query.isLoading
            ? "Loading workspace…"
            : "Open a valid invitation to access the team workspace."}
        </Status>
      </main>
    );
  const labels: Record<PortalSection, string> = {
    overview: "Overview",
    website: "Website",
    leads: "Leads",
    heatmap: "Heatmap",
    campaigns: "Campaigns",
  };
  return (
    <main className="min-h-screen bg-slate-50 p-4 text-slate-900 sm:p-6">
      <header className="mb-4 flex items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold">{query.data.businessName}</h1>
          <p className="text-sm text-slate-600">Team viewer</p>
        </div>
        <button className={button} onClick={() => logout.mutate()}>
          Sign out
        </button>
      </header>
      <nav aria-label="Workspace" className="mb-4 flex flex-wrap gap-2">
        {(Object.keys(labels) as PortalSection[]).map(key => (
          <button
            key={key}
            aria-current={page === key ? "page" : undefined}
            className={page === key ? primary : button}
            onClick={() => setPage(key)}
          >
            {labels[key]}
          </button>
        ))}
      </nav>
      {page === "overview" && (
        <PortalOverview
          scope={viewerScope}
          onNavigate={next =>
            setPage(next === "performance" ? "website" : next)
          }
        />
      )}
      {page === "website" && (
        <WebsiteWorkspace
          url={portalWebsiteUrl(
            query.data.websiteDomain,
            query.data.previewUrl
          )}
          onBack={() => setPage("overview")}
        />
      )}
      {page === "leads" && <PortalLeads scope={viewerScope} readOnly />}
      {page === "heatmap" && <HeatmapTab scope={viewerScope} readOnly />}
      {page === "campaigns" && <PortalCampaigns scope={viewerScope} />}
    </main>
  );
}
