# Feature Migration Ledger

This ledger is the source of truth for **new, additive FlowSites feature migrations** while the legacy Drizzle journal is reconciled.

## Why this exists

The repository contains many historical SQL files and a Drizzle schema that describe a broad application, but the committed Drizzle journal records only two duplicate `marketing_optins` migrations. The connected development database already contains later application tables (including Cue, video-order, and customer-removal tables) that are absent from that journal.

Replaying or rewriting the legacy `drizzle/meta/_journal.json` would be unsafe because it could re-run old DDL against live data. This ledger therefore follows these rules:

1. Never rewrite, reorder, or replay legacy `drizzle/*.sql` files or the historic journal.
2. Each new product feature receives one narrowly scoped, idempotent SQL artifact here.
3. Apply an artifact only after a read-only metadata check confirms the target table/column is absent or compatible.
4. Record the environment, timestamp, operator, result, and a schema verification query in the deployment runbook after application.
5. Keep the Drizzle TypeScript schema aligned with every applied feature migration.

## Current entries

| ID | Scope | State |
| --- | --- | --- |
| `2026-10-27-free-website-preview-requests` | Free Website Program request, human-review, and preview-delivery checklist table | Development migration applied after metadata verification; production pending explicit release approval |
| `2026-10-29-admin-31-knowledge-center` | Knowledge Center articles with public/internal Cue access, manual sync state, and dedupe-safe staff notifications | Development artifact created; target application and production pending read-only metadata verification and explicit release approval |
| `2026-10-29-draft-invoice-communications` | Draft invoice review, deliberate Finalize & Send communication modes, delivery state, retry guard, and customer invoice activity timeline | Additive artifact created; apply only after read-only metadata verification; live email automation remains disabled until test-account approval |
| `2026-10-29-customer-onboarding-wizard` | Additive customer profile, authorized-contact, service, payment-arrangement, and communication-preference fields used by the five-step representative wizard | Additive artifact created; apply only after read-only metadata verification; no existing customer or invoice records are modified |

## Safety boundary

Feature migrations in this directory must be additive. They must not remove application tables, modify historical billing data, cancel subscriptions, send communications, or activate checkout behavior.

## Client portal workspace

Apply `2026-12-02-client-portal-workspace.sql` before deploying the client portal workspace. The new tables store team invitations, captured website leads, and hashed per-project lead integration keys. Existing billing and portal sessions do not need a backfill.

Generate the integration key from the owner's Leads tab. Keep it in the website server's secrets and have that server submit validated inquiries to `portalWorkspace.submitWebsiteLead`, using the same tRPC SuperJSON JSON envelope as the portal. For an unbatched request, POST to `/api/trpc/portalWorkspace.submitWebsiteLead` with `Content-Type: application/json` and a body like `{"json":{"integrationKey":"<server secret>","name":"Example","email":"example@example.com","source":"Contact form"}}`. The endpoint accepts a phone instead of email and an optional message. Existing website forms require this connection before they populate the Leads tab.

### Website delivery checklist

Every FlowSites-built public website can use the same script:

```html
<script src="https://flow-sites.com/flowsites-analytics.js" defer></script>
```

Assign a unique public HTTPS domain to the linked client project first. In the site's analytics consent callback, once the script is loaded, call `window.FlowSitesAnalytics.enable({ paths: ["/", "/about", "/services", "/contact"] })` with the actual public marketing paths. Call `window.FlowSitesAnalytics.disable()` when consent is revoked. The script emits anonymous page views, campaign labels, and normalized click coordinates. It does not collect private-page content or form fields. It skips embedded dashboard previews.

The customer's administrator can check the last received event and generate the server-side lead integration key from Customers → Website integrations. Forward only successful website form submissions to the lead endpoint from the website backend using that key. Scheduled HTTPS checks begin for linked projects with a public domain; the uptime percentage represents recorded checks in the chosen period.

Existing websites require their own consent adapter and form integration. Historical statistics require an authorized analytics-provider API or export.
