import { readFile } from "node:fs/promises";
import mysql from "mysql2/promise";

const expected = {
  meta_lead_receipts: { columns: ["metaLeadId", "leadId"], unique: ["metaLeadId"] },
  portal_lead_events: {
    columns: ["id", "projectId", "eventId"],
    unique: ["id", "projectId,eventId"],
  },
  portal_website_checks: {
    columns: ["id", "projectId", "checkedAt", "reachable", "statusCode"],
    unique: ["id", "projectId,checkedAt"],
  },
  heatmap_clicks: {
    columns: ["id", "projectId", "pagePath", "xPct", "yPct", "sessionId", "deviceType", "createdAt"],
    unique: ["id"],
  },
  analytics_tokens: {
    columns: ["id", "projectId", "token", "createdAt"],
    unique: ["id", "projectId", "token"],
  },
  page_views: {
    columns: ["id", "projectId", "pagePath", "sessionId", "referrer", "utmSource", "utmMedium", "utmCampaign", "deviceType", "country", "createdAt"],
    unique: ["id"],
  },
  portal_team_members: {
    columns: ["id", "projectId", "email", "inviteHash", "inviteExpiresAt", "sessionHash", "sessionExpiresAt", "acceptedAt", "createdAt"],
    unique: ["id", "inviteHash", "sessionHash", "projectId,email"],
  },
  portal_website_leads: {
    columns: ["id", "projectId", "name", "email", "phone", "source", "message", "status", "createdAt"],
    unique: ["id"],
  },
  portal_lead_ingest_keys: {
    columns: ["projectId", "keyHash"],
    unique: ["projectId", "keyHash"],
  },
};

async function verifySchema(db, allowMissing) {
  const missing = new Set();
  for (const [table, definition] of Object.entries(expected)) {
    const [columns] = await db.execute(
      "SELECT COLUMN_NAME AS name FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = ?",
      [table],
    );
    if (!columns.length && allowMissing) {
      missing.add(table);
      continue;
    }
    const [indexes] = await db.execute(
      `SELECT GROUP_CONCAT(COLUMN_NAME ORDER BY SEQ_IN_INDEX) AS cols
         FROM information_schema.STATISTICS
        WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = ? AND NON_UNIQUE = 0
        GROUP BY INDEX_NAME`,
      [table],
    );
    if (!definition.columns.every(name => columns.some(column => column.name === name))
      || !definition.unique.every(key => indexes.some(index => index.cols === key))) {
      throw new Error(`Unexpected portal schema for ${table}; existing tables were not modified.`);
    }
  }
  return missing;
}

async function main() {
  if (!process.env.DATABASE_URL) throw new Error("DATABASE_URL is required for the client portal migration.");
  const sql = await readFile(new URL("./2026-12-02-client-portal-workspace.sql", import.meta.url), "utf8");
  const db = await mysql.createConnection({
    uri: process.env.DATABASE_URL,
    ssl: { rejectUnauthorized: false },
    connectTimeout: 12000,
  });
  try {
    const missing = await verifySchema(db, true);
    for (const statement of sql.split(";").map(part => part.trim()).filter(Boolean)) {
      const table = /^CREATE TABLE IF NOT EXISTS (\w+)\s*\(/i.exec(statement)?.[1];
      if (!table || !Object.hasOwn(expected, table)) throw new Error("Unexpected portal schema migration statement.");
      if (missing.has(table)) await db.query(statement);
    }
    await verifySchema(db, false);
    console.log("FlowSites client portal schema verified.");
  } finally {
    await db.end();
  }
}

main().catch(error => {
  const message = error.message?.startsWith("Unexpected portal schema") ? error.message : error.code ?? "check database connection and migration permissions";
  console.error("FlowSites client portal migration failed:", message);
  process.exitCode = 1;
});
