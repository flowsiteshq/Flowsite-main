CREATE TABLE IF NOT EXISTS portal_team_members (
  id INT NOT NULL AUTO_INCREMENT PRIMARY KEY,
  projectId INT NOT NULL,
  email VARCHAR(254) NOT NULL,
  inviteHash VARCHAR(64) UNIQUE,
  inviteExpiresAt TIMESTAMP NULL,
  sessionHash VARCHAR(64) UNIQUE,
  sessionExpiresAt TIMESTAMP NULL,
  acceptedAt TIMESTAMP NULL,
  createdAt TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY portal_team_project_email (projectId, email)
);

CREATE TABLE IF NOT EXISTS portal_website_leads (
  id INT NOT NULL AUTO_INCREMENT PRIMARY KEY,
  projectId INT NOT NULL,
  name VARCHAR(150) NOT NULL,
  email VARCHAR(254),
  phone VARCHAR(40),
  source VARCHAR(120) NOT NULL,
  message TEXT,
  status ENUM('new', 'contacted', 'closed') NOT NULL DEFAULT 'new',
  createdAt TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  KEY portal_website_leads_project_date (projectId, createdAt)
);

CREATE TABLE IF NOT EXISTS portal_lead_ingest_keys (
  projectId INT NOT NULL PRIMARY KEY,
  keyHash VARCHAR(64) NOT NULL UNIQUE
);

CREATE TABLE IF NOT EXISTS heatmap_clicks (
	`id` int AUTO_INCREMENT NOT NULL,
	`projectId` int NOT NULL,
	`pagePath` varchar(500) NOT NULL DEFAULT '/',
	`xPct` float NOT NULL,
	`yPct` float NOT NULL,
	`sessionId` varchar(64),
	`deviceType` enum('desktop','mobile','tablet') DEFAULT 'desktop',
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `heatmap_clicks_id` PRIMARY KEY(`id`)
);

CREATE TABLE IF NOT EXISTS analytics_tokens (
	`id` int AUTO_INCREMENT NOT NULL,
	`projectId` int NOT NULL,
	`token` varchar(64) NOT NULL,
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `analytics_tokens_id` PRIMARY KEY(`id`),
	CONSTRAINT `analytics_tokens_projectId_unique` UNIQUE(`projectId`),
	CONSTRAINT `analytics_tokens_token_unique` UNIQUE(`token`)
);
CREATE TABLE IF NOT EXISTS page_views (
	`id` int AUTO_INCREMENT NOT NULL,
	`projectId` int NOT NULL,
	`pagePath` varchar(500) NOT NULL DEFAULT '/',
	`sessionId` varchar(64) NOT NULL,
	`referrer` varchar(500),
	`utmSource` varchar(100),
	`utmMedium` varchar(100),
	`utmCampaign` varchar(100),
	`deviceType` enum('desktop','mobile','tablet') DEFAULT 'desktop',
	`country` varchar(2),
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `page_views_id` PRIMARY KEY(`id`)
);

CREATE TABLE IF NOT EXISTS portal_website_checks (
  id INT NOT NULL AUTO_INCREMENT PRIMARY KEY,
  projectId INT NOT NULL,
  checkedAt TIMESTAMP NOT NULL,
  reachable INT NOT NULL,
  statusCode INT NULL,
  UNIQUE KEY portal_website_check_interval (projectId, checkedAt)
);

CREATE TABLE IF NOT EXISTS portal_lead_events (
  id INT NOT NULL AUTO_INCREMENT PRIMARY KEY,
  projectId INT NOT NULL,
  eventId VARCHAR(120) NOT NULL,
  UNIQUE KEY portal_lead_event_project_id (projectId, eventId)
);

CREATE TABLE IF NOT EXISTS meta_lead_receipts (
  metaLeadId VARCHAR(64) NOT NULL PRIMARY KEY,
  leadId INT NULL
);
