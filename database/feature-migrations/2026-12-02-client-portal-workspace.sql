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
