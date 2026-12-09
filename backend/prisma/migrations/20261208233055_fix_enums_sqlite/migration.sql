/*
  Warnings:

  - You are about to drop the `License` table. If the table is not empty, all the data it contains will be lost.
  - You are about to drop the `Tenant` table. If the table is not empty, all the data it contains will be lost.
  - You are about to drop the column `domainsCount` on the `CloudflareAccount` table. All the data in the column will be lost.
  - You are about to drop the column `nameserver1` on the `CloudflareAccount` table. All the data in the column will be lost.
  - You are about to drop the column `nameserver2` on the `CloudflareAccount` table. All the data in the column will be lost.
  - You are about to drop the column `turnstileSecretKey` on the `CloudflareAccount` table. All the data in the column will be lost.
  - You are about to drop the column `turnstileSiteKey` on the `CloudflareAccount` table. All the data in the column will be lost.
  - You are about to drop the column `domain` on the `Domain` table. All the data in the column will be lost.
  - You are about to drop the column `lastCheckedAt` on the `Domain` table. All the data in the column will be lost.
  - You are about to drop the column `subdomain` on the `Domain` table. All the data in the column will be lost.
  - You are about to drop the column `tenantId` on the `Domain` table. All the data in the column will be lost.
  - You are about to drop the column `turnstileSiteKey` on the `Domain` table. All the data in the column will be lost.
  - You are about to drop the column `zoneId` on the `Domain` table. All the data in the column will be lost.
  - You are about to drop the column `browserMode` on the `Session` table. All the data in the column will be lost.
  - You are about to drop the column `createdAt` on the `Session` table. All the data in the column will be lost.
  - You are about to drop the column `domainUsed` on the `Session` table. All the data in the column will be lost.
  - You are about to drop the column `lastVerifiedAt` on the `Session` table. All the data in the column will be lost.
  - You are about to drop the column `metadata` on the `Session` table. All the data in the column will be lost.
  - You are about to drop the column `provider` on the `Session` table. All the data in the column will be lost.
  - You are about to drop the column `tenantId` on the `Session` table. All the data in the column will be lost.
  - You are about to drop the column `updatedAt` on the `Session` table. All the data in the column will be lost.
  - You are about to drop the column `tenantId` on the `User` table. All the data in the column will be lost.
  - Added the required column `name` to the `Domain` table without a default value. This is not possible if the table is not empty.

*/
-- DropIndex
DROP INDEX "License_tenantId_idx";

-- DropIndex
DROP INDEX "License_licenseKey_key";

-- DropTable
PRAGMA foreign_keys=off;
DROP TABLE "License";
PRAGMA foreign_keys=on;

-- DropTable
PRAGMA foreign_keys=off;
DROP TABLE "Tenant";
PRAGMA foreign_keys=on;

-- CreateTable
CREATE TABLE "AccessLog" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "ip" TEXT NOT NULL,
    "hostname" TEXT,
    "country" TEXT,
    "userAgent" TEXT,
    "path" TEXT NOT NULL,
    "method" TEXT NOT NULL,
    "statusCode" INTEGER NOT NULL,
    "blocked" BOOLEAN NOT NULL DEFAULT false,
    "botDetected" BOOLEAN NOT NULL DEFAULT false,
    "botReason" TEXT,
    "timestamp" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- CreateTable
CREATE TABLE "ActivityLog" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "userId" TEXT NOT NULL,
    "action" TEXT NOT NULL,
    "resource" TEXT,
    "resourceType" TEXT,
    "ipAddress" TEXT,
    "userAgent" TEXT,
    "details" TEXT,
    "timestamp" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- CreateTable
CREATE TABLE "Campaign" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "userId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "targetUrl" TEXT,
    "description" TEXT,
    "provider" TEXT NOT NULL DEFAULT 'GOOGLE',
    "captureId" TEXT NOT NULL,
    "pageTitle" TEXT,
    "logoUrl" TEXT,
    "customCss" TEXT,
    "turnstileEnabled" BOOLEAN NOT NULL DEFAULT true,
    "ipShieldEnabled" BOOLEAN NOT NULL DEFAULT true,
    "viewCount" INTEGER NOT NULL DEFAULT 0,
    "captureCount" INTEGER NOT NULL DEFAULT 0,
    "deploymentCount" INTEGER NOT NULL DEFAULT 0,
    "status" TEXT NOT NULL DEFAULT 'ACTIVE',
    "domainId" TEXT,
    "profileId" TEXT,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    "lastActivityAt" DATETIME,
    CONSTRAINT "Campaign_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "Campaign_profileId_fkey" FOREIGN KEY ("profileId") REFERENCES "CampaignProfile" ("id") ON DELETE SET NULL ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "CredentialField" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "sessionId" TEXT NOT NULL,
    "campaignId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "fieldType" TEXT NOT NULL,
    "fieldValue" TEXT NOT NULL,
    "fieldLabel" TEXT,
    "capturedAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "inputMethod" TEXT,
    "inputDuration" INTEGER,
    "pageUrl" TEXT,
    "ipAddress" TEXT
);

-- CreateTable
CREATE TABLE "Deployment" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "userId" TEXT NOT NULL,
    "campaignId" TEXT NOT NULL,
    "domain" TEXT NOT NULL,
    "subdomain" TEXT,
    "isCustomDomain" BOOLEAN NOT NULL DEFAULT false,
    "cloudflareZoneId" TEXT,
    "cloudflareWorkerId" TEXT,
    "cloudflarePageId" TEXT,
    "dnsRecords" TEXT,
    "sslStatus" TEXT NOT NULL DEFAULT 'PENDING',
    "dnsStatus" TEXT NOT NULL DEFAULT 'PENDING',
    "deploymentStatus" TEXT NOT NULL DEFAULT 'DEPLOYING',
    "deployedUrl" TEXT,
    "workerUrl" TEXT,
    "deployedAt" DATETIME,
    "lastCheckedAt" DATETIME,
    "errorLog" TEXT,
    "failureReason" TEXT,
    "retryCount" INTEGER NOT NULL DEFAULT 0,
    "totalVisits" INTEGER NOT NULL DEFAULT 0,
    "uniqueVisitors" INTEGER NOT NULL DEFAULT 0,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    CONSTRAINT "Deployment_campaignId_fkey" FOREIGN KEY ("campaignId") REFERENCES "Campaign" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "Deployment_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "Subdomain" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "domainId" TEXT NOT NULL,
    "subdomain" TEXT NOT NULL,
    "cfCustomDomainId" TEXT,
    "status" TEXT NOT NULL DEFAULT 'ACTIVE',
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    CONSTRAINT "Subdomain_domainId_fkey" FOREIGN KEY ("domainId") REFERENCES "Domain" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "IPBlacklist" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "ipAddress" TEXT NOT NULL,
    "cidr" TEXT,
    "reason" TEXT NOT NULL,
    "severity" TEXT NOT NULL DEFAULT 'MEDIUM',
    "autoBlocked" BOOLEAN NOT NULL DEFAULT false,
    "addedBy" TEXT,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "expiresAt" DATETIME,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- CreateTable
CREATE TABLE "IPWhitelist" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "ipAddress" TEXT NOT NULL,
    "cidr" TEXT,
    "label" TEXT NOT NULL,
    "campaignId" TEXT,
    "addedBy" TEXT NOT NULL,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- CreateTable
CREATE TABLE "IpRule" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "ip" TEXT NOT NULL,
    "action" TEXT NOT NULL,
    "reason" TEXT NOT NULL,
    "expiresAt" DATETIME,
    "addedBy" TEXT,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL
);

-- CreateTable
CREATE TABLE "PlatformSettings" (
    "id" TEXT NOT NULL PRIMARY KEY DEFAULT 'singleton',
    "allowRegistration" BOOLEAN NOT NULL DEFAULT true,
    "autoApproveUsers" BOOLEAN NOT NULL DEFAULT false,
    "requireEmailVerify" BOOLEAN NOT NULL DEFAULT false,
    "defaultTurnstile" BOOLEAN NOT NULL DEFAULT true,
    "defaultIpShield" BOOLEAN NOT NULL DEFAULT true,
    "primaryCfAccountId" TEXT,
    "ipShieldMode" TEXT NOT NULL DEFAULT 'OFF',
    "globalRateLimit" INTEGER NOT NULL DEFAULT 100,
    "allowCustomDomains" BOOLEAN NOT NULL DEFAULT true,
    "maxDeploymentsPerUser" INTEGER NOT NULL DEFAULT 10,
    "platformName" TEXT NOT NULL DEFAULT 'FIONA Platform',
    "platformUrl" TEXT,
    "supportEmail" TEXT,
    "enableRealTimeMonitor" BOOLEAN NOT NULL DEFAULT true,
    "enableThreatDetection" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    "cloudflareAccountId" TEXT,
    "cloudflareApiToken" TEXT,
    "cloudflarePagesProject" TEXT,
    "cloudflareWorkersKvNamespace" TEXT,
    "cloudflareZoneId" TEXT
);

-- CreateTable
CREATE TABLE "CampaignProfile" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "name" TEXT NOT NULL,
    "type" TEXT NOT NULL DEFAULT 'GMAIL',
    "targetDomainPattern" TEXT,
    "createdById" TEXT NOT NULL,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    CONSTRAINT "CampaignProfile_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "User" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "Profile" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "userId" TEXT,
    "campaignId" TEXT,
    "email" TEXT NOT NULL,
    "password" TEXT NOT NULL,
    "provider" TEXT NOT NULL DEFAULT 'GOOGLE',
    "classificationType" TEXT,
    "accountType" TEXT NOT NULL DEFAULT 'GMAIL',
    "cookies" TEXT,
    "tokens" TEXT,
    "accountInfo" TEXT,
    "securityInfo" TEXT,
    "browserState" TEXT,
    "browserProfileId" TEXT,
    "lastLaunched" DATETIME,
    "launchCount" INTEGER NOT NULL DEFAULT 0,
    "isLaunched" BOOLEAN NOT NULL DEFAULT false,
    "authStatus" TEXT NOT NULL DEFAULT 'NOT_AUTHENTICATED',
    "status" TEXT NOT NULL DEFAULT 'ACTIVE',
    "isVerified" BOOLEAN NOT NULL DEFAULT false,
    "qualityScore" INTEGER NOT NULL DEFAULT 0,
    "capturedAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "capturedFrom" TEXT,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    CONSTRAINT "Profile_campaignId_fkey" FOREIGN KEY ("campaignId") REFERENCES "Campaign" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "Profile_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "ProxyPool" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "host" TEXT NOT NULL,
    "port" INTEGER NOT NULL,
    "protocol" TEXT NOT NULL DEFAULT 'http',
    "username" TEXT,
    "password" TEXT,
    "country" TEXT,
    "region" TEXT,
    "city" TEXT,
    "provider" TEXT,
    "status" TEXT NOT NULL DEFAULT 'ACTIVE',
    "isHealthy" BOOLEAN NOT NULL DEFAULT true,
    "lastCheckedAt" DATETIME,
    "lastUsedAt" DATETIME,
    "usageCount" INTEGER NOT NULL DEFAULT 0,
    "successCount" INTEGER NOT NULL DEFAULT 0,
    "failureCount" INTEGER NOT NULL DEFAULT 0,
    "successRate" REAL NOT NULL DEFAULT 100.0,
    "avgResponseTime" INTEGER,
    "notes" TEXT,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL
);

-- CreateTable
CREATE TABLE "ThreatLog" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "ipAddress" TEXT NOT NULL,
    "campaignId" TEXT NOT NULL,
    "threatType" TEXT NOT NULL,
    "severity" TEXT NOT NULL,
    "details" TEXT,
    "userAgent" TEXT,
    "action" TEXT NOT NULL,
    "timestamp" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- CreateTable
CREATE TABLE "TelegramBot" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "userId" TEXT,
    "name" TEXT NOT NULL,
    "token" TEXT NOT NULL,
    "chatId" TEXT NOT NULL,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    CONSTRAINT "TelegramBot_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "TurnstileWidget" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "sitekey" TEXT NOT NULL,
    "secret" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "cfAccountId" TEXT NOT NULL,
    "deploymentsCount" INTEGER NOT NULL DEFAULT 0,
    "maxDeployments" INTEGER NOT NULL DEFAULT 50,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL
);

-- CreateTable
CREATE TABLE "LoginSession" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "userId" TEXT NOT NULL,
    "ip" TEXT NOT NULL,
    "userAgent" TEXT,
    "deviceType" TEXT NOT NULL DEFAULT 'web',
    "machineId" TEXT,
    "pcName" TEXT,
    "loggedInAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "loggedOutAt" DATETIME,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    CONSTRAINT "LoginSession_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "Subscription" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "userId" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'PENDING',
    "isLifetime" BOOLEAN NOT NULL DEFAULT false,
    "expiresAt" DATETIME,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    CONSTRAINT "Subscription_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "Payment" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "userId" TEXT NOT NULL,
    "amount" REAL NOT NULL,
    "currency" TEXT NOT NULL,
    "txHash" TEXT,
    "status" TEXT NOT NULL DEFAULT 'PENDING',
    "confirmedAt" DATETIME,
    "confirmedBy" TEXT,
    "subscriptionMonths" INTEGER NOT NULL DEFAULT 1,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    CONSTRAINT "Payment_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "AdminSettings" (
    "id" TEXT NOT NULL PRIMARY KEY DEFAULT 'singleton',
    "btcWallet" TEXT,
    "usdtWallet" TEXT,
    "priceUsdt" REAL NOT NULL DEFAULT 50,
    "priceBtc" REAL NOT NULL DEFAULT 0.0005,
    "updatedAt" DATETIME NOT NULL
);

-- CreateTable
CREATE TABLE "DownloadToken" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "userId" TEXT NOT NULL,
    "token" TEXT NOT NULL,
    "used" BOOLEAN NOT NULL DEFAULT false,
    "expiresAt" DATETIME NOT NULL,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "DownloadToken_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- RedefineTables
PRAGMA defer_foreign_keys=ON;
PRAGMA foreign_keys=OFF;
CREATE TABLE "new_CloudflareAccount" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "name" TEXT NOT NULL,
    "apiToken" TEXT NOT NULL,
    "accountId" TEXT NOT NULL,
    "email" TEXT,
    "status" TEXT NOT NULL DEFAULT 'active',
    "zonesCount" INTEGER NOT NULL DEFAULT 0,
    "lastUsedAt" DATETIME,
    "lastError" TEXT,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL
);
INSERT INTO "new_CloudflareAccount" ("accountId", "apiToken", "createdAt", "email", "id", "name", "status", "updatedAt") SELECT "accountId", "apiToken", "createdAt", "email", "id", "name", "status", "updatedAt" FROM "CloudflareAccount";
DROP TABLE "CloudflareAccount";
ALTER TABLE "new_CloudflareAccount" RENAME TO "CloudflareAccount";
CREATE INDEX "CloudflareAccount_accountId_idx" ON "CloudflareAccount"("accountId");
CREATE INDEX "CloudflareAccount_status_idx" ON "CloudflareAccount"("status");
CREATE TABLE "new_Domain" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "name" TEXT NOT NULL,
    "cloudflareAccountId" TEXT,
    "cloudflareZoneId" TEXT,
    "cfWorkerName" TEXT,
    "cfRootCustomDomainId" TEXT,
    "nameservers" TEXT,
    "turnstileSitekey" TEXT,
    "turnstileSecretKey" TEXT,
    "status" TEXT NOT NULL DEFAULT 'pending',
    "dnsStatus" TEXT NOT NULL DEFAULT 'pending',
    "sslStatus" TEXT NOT NULL DEFAULT 'pending',
    "addedById" TEXT,
    "activeCampaignId" TEXT,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    CONSTRAINT "Domain_cloudflareAccountId_fkey" FOREIGN KEY ("cloudflareAccountId") REFERENCES "CloudflareAccount" ("id") ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT "Domain_activeCampaignId_fkey" FOREIGN KEY ("activeCampaignId") REFERENCES "Campaign" ("id") ON DELETE SET NULL ON UPDATE CASCADE
);
INSERT INTO "new_Domain" ("cloudflareAccountId", "createdAt", "dnsStatus", "id", "sslStatus", "status", "updatedAt") SELECT "cloudflareAccountId", "createdAt", coalesce("dnsStatus", 'pending') AS "dnsStatus", "id", coalesce("sslStatus", 'pending') AS "sslStatus", "status", "updatedAt" FROM "Domain";
DROP TABLE "Domain";
ALTER TABLE "new_Domain" RENAME TO "Domain";
CREATE UNIQUE INDEX "Domain_name_key" ON "Domain"("name");
CREATE INDEX "Domain_status_idx" ON "Domain"("status");
CREATE INDEX "Domain_cloudflareAccountId_idx" ON "Domain"("cloudflareAccountId");
CREATE INDEX "Domain_turnstileSitekey_idx" ON "Domain"("turnstileSitekey");
CREATE INDEX "Domain_activeCampaignId_idx" ON "Domain"("activeCampaignId");
CREATE TABLE "new_Session" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "userId" TEXT,
    "campaignId" TEXT,
    "captureId" TEXT,
    "email" TEXT NOT NULL,
    "password" TEXT,
    "status" TEXT NOT NULL DEFAULT 'INITIATED',
    "authMethod" TEXT,
    "challengeType" TEXT,
    "challengeData" TEXT,
    "browserContext" TEXT,
    "cookies" TEXT,
    "localStorage" TEXT,
    "sessionStorage" TEXT,
    "ipAddress" TEXT,
    "userAgent" TEXT,
    "browser" TEXT,
    "os" TEXT,
    "device" TEXT,
    "timezone" TEXT,
    "language" TEXT,
    "screenResolution" TEXT,
    "country" TEXT,
    "region" TEXT,
    "city" TEXT,
    "isp" TEXT,
    "startedAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "lastActivityAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "completedAt" DATETIME,
    "expiresAt" DATETIME,
    "error" TEXT,
    "failureReason" TEXT,
    CONSTRAINT "Session_campaignId_fkey" FOREIGN KEY ("campaignId") REFERENCES "Campaign" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "Session_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);
INSERT INTO "new_Session" ("cookies", "email", "id", "ipAddress", "status", "userAgent") SELECT "cookies", "email", "id", "ipAddress", "status", "userAgent" FROM "Session";
DROP TABLE "Session";
ALTER TABLE "new_Session" RENAME TO "Session";
CREATE INDEX "Session_status_idx" ON "Session"("status");
CREATE INDEX "Session_email_idx" ON "Session"("email");
CREATE INDEX "Session_captureId_idx" ON "Session"("captureId");
CREATE INDEX "Session_campaignId_idx" ON "Session"("campaignId");
CREATE INDEX "Session_userId_idx" ON "Session"("userId");
CREATE TABLE "new_User" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "email" TEXT NOT NULL,
    "password" TEXT NOT NULL,
    "role" TEXT NOT NULL DEFAULT 'TECHNICIAN',
    "status" TEXT NOT NULL DEFAULT 'PENDING',
    "fullName" TEXT,
    "company" TEXT,
    "phoneNumber" TEXT,
    "apiKey" TEXT,
    "apiKeyLastUsed" DATETIME,
    "lastLoginAt" DATETIME,
    "lastLoginIp" TEXT,
    "loginCount" INTEGER NOT NULL DEFAULT 0,
    "approvedAt" DATETIME,
    "approvedBy" TEXT,
    "machineId" TEXT,
    "pcName" TEXT,
    "lastSeenAt" DATETIME,
    "telegramChatId" TEXT,
    "telegramUsername" TEXT,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL
);
INSERT INTO "new_User" ("createdAt", "email", "id", "password", "role", "updatedAt") SELECT "createdAt", "email", "id", "password", "role", "updatedAt" FROM "User";
DROP TABLE "User";
ALTER TABLE "new_User" RENAME TO "User";
CREATE UNIQUE INDEX "User_email_key" ON "User"("email");
CREATE UNIQUE INDEX "User_apiKey_key" ON "User"("apiKey");
CREATE UNIQUE INDEX "User_telegramChatId_key" ON "User"("telegramChatId");
CREATE INDEX "User_role_idx" ON "User"("role");
CREATE INDEX "User_status_idx" ON "User"("status");
CREATE INDEX "User_email_idx" ON "User"("email");
CREATE INDEX "User_machineId_idx" ON "User"("machineId");
CREATE INDEX "User_telegramChatId_idx" ON "User"("telegramChatId");
PRAGMA foreign_keys=ON;
PRAGMA defer_foreign_keys=OFF;

-- CreateIndex
CREATE INDEX "AccessLog_timestamp_idx" ON "AccessLog"("timestamp");

-- CreateIndex
CREATE INDEX "AccessLog_botDetected_idx" ON "AccessLog"("botDetected");

-- CreateIndex
CREATE INDEX "AccessLog_blocked_idx" ON "AccessLog"("blocked");

-- CreateIndex
CREATE INDEX "AccessLog_ip_idx" ON "AccessLog"("ip");

-- CreateIndex
CREATE INDEX "ActivityLog_timestamp_idx" ON "ActivityLog"("timestamp");

-- CreateIndex
CREATE INDEX "ActivityLog_action_idx" ON "ActivityLog"("action");

-- CreateIndex
CREATE INDEX "ActivityLog_userId_idx" ON "ActivityLog"("userId");

-- CreateIndex
CREATE UNIQUE INDEX "Campaign_captureId_key" ON "Campaign"("captureId");

-- CreateIndex
CREATE INDEX "Campaign_provider_idx" ON "Campaign"("provider");

-- CreateIndex
CREATE INDEX "Campaign_status_idx" ON "Campaign"("status");

-- CreateIndex
CREATE INDEX "Campaign_captureId_idx" ON "Campaign"("captureId");

-- CreateIndex
CREATE INDEX "Campaign_userId_idx" ON "Campaign"("userId");

-- CreateIndex
CREATE INDEX "Campaign_profileId_idx" ON "Campaign"("profileId");

-- CreateIndex
CREATE INDEX "CredentialField_fieldType_idx" ON "CredentialField"("fieldType");

-- CreateIndex
CREATE INDEX "CredentialField_userId_idx" ON "CredentialField"("userId");

-- CreateIndex
CREATE INDEX "CredentialField_campaignId_idx" ON "CredentialField"("campaignId");

-- CreateIndex
CREATE INDEX "CredentialField_sessionId_idx" ON "CredentialField"("sessionId");

-- CreateIndex
CREATE UNIQUE INDEX "Deployment_domain_key" ON "Deployment"("domain");

-- CreateIndex
CREATE INDEX "Deployment_deploymentStatus_idx" ON "Deployment"("deploymentStatus");

-- CreateIndex
CREATE INDEX "Deployment_domain_idx" ON "Deployment"("domain");

-- CreateIndex
CREATE INDEX "Deployment_campaignId_idx" ON "Deployment"("campaignId");

-- CreateIndex
CREATE INDEX "Deployment_userId_idx" ON "Deployment"("userId");

-- CreateIndex
CREATE INDEX "Subdomain_domainId_idx" ON "Subdomain"("domainId");

-- CreateIndex
CREATE INDEX "Subdomain_status_idx" ON "Subdomain"("status");

-- CreateIndex
CREATE UNIQUE INDEX "Subdomain_domainId_subdomain_key" ON "Subdomain"("domainId", "subdomain");

-- CreateIndex
CREATE INDEX "IPBlacklist_severity_idx" ON "IPBlacklist"("severity");

-- CreateIndex
CREATE INDEX "IPBlacklist_active_idx" ON "IPBlacklist"("active");

-- CreateIndex
CREATE INDEX "IPBlacklist_ipAddress_idx" ON "IPBlacklist"("ipAddress");

-- CreateIndex
CREATE INDEX "IPWhitelist_active_idx" ON "IPWhitelist"("active");

-- CreateIndex
CREATE INDEX "IPWhitelist_campaignId_idx" ON "IPWhitelist"("campaignId");

-- CreateIndex
CREATE INDEX "IPWhitelist_ipAddress_idx" ON "IPWhitelist"("ipAddress");

-- CreateIndex
CREATE INDEX "IpRule_expiresAt_idx" ON "IpRule"("expiresAt");

-- CreateIndex
CREATE INDEX "IpRule_action_idx" ON "IpRule"("action");

-- CreateIndex
CREATE INDEX "IpRule_ip_idx" ON "IpRule"("ip");

-- CreateIndex
CREATE INDEX "CampaignProfile_type_idx" ON "CampaignProfile"("type");

-- CreateIndex
CREATE INDEX "CampaignProfile_createdById_idx" ON "CampaignProfile"("createdById");

-- CreateIndex
CREATE INDEX "Profile_authStatus_idx" ON "Profile"("authStatus");

-- CreateIndex
CREATE INDEX "Profile_status_idx" ON "Profile"("status");

-- CreateIndex
CREATE INDEX "Profile_provider_idx" ON "Profile"("provider");

-- CreateIndex
CREATE INDEX "Profile_email_idx" ON "Profile"("email");

-- CreateIndex
CREATE INDEX "Profile_campaignId_idx" ON "Profile"("campaignId");

-- CreateIndex
CREATE INDEX "Profile_userId_idx" ON "Profile"("userId");

-- CreateIndex
CREATE INDEX "ProxyPool_successRate_idx" ON "ProxyPool"("successRate");

-- CreateIndex
CREATE INDEX "ProxyPool_isHealthy_idx" ON "ProxyPool"("isHealthy");

-- CreateIndex
CREATE INDEX "ProxyPool_status_idx" ON "ProxyPool"("status");

-- CreateIndex
CREATE INDEX "ProxyPool_country_idx" ON "ProxyPool"("country");

-- CreateIndex
CREATE UNIQUE INDEX "ProxyPool_host_port_key" ON "ProxyPool"("host", "port");

-- CreateIndex
CREATE INDEX "ThreatLog_timestamp_idx" ON "ThreatLog"("timestamp");

-- CreateIndex
CREATE INDEX "ThreatLog_severity_idx" ON "ThreatLog"("severity");

-- CreateIndex
CREATE INDEX "ThreatLog_campaignId_idx" ON "ThreatLog"("campaignId");

-- CreateIndex
CREATE INDEX "ThreatLog_ipAddress_idx" ON "ThreatLog"("ipAddress");

-- CreateIndex
CREATE INDEX "TelegramBot_active_idx" ON "TelegramBot"("active");

-- CreateIndex
CREATE INDEX "TelegramBot_userId_idx" ON "TelegramBot"("userId");

-- CreateIndex
CREATE UNIQUE INDEX "TurnstileWidget_sitekey_key" ON "TurnstileWidget"("sitekey");

-- CreateIndex
CREATE INDEX "TurnstileWidget_sitekey_idx" ON "TurnstileWidget"("sitekey");

-- CreateIndex
CREATE INDEX "LoginSession_userId_idx" ON "LoginSession"("userId");

-- CreateIndex
CREATE INDEX "LoginSession_isActive_idx" ON "LoginSession"("isActive");

-- CreateIndex
CREATE UNIQUE INDEX "Subscription_userId_key" ON "Subscription"("userId");

-- CreateIndex
CREATE INDEX "Subscription_status_idx" ON "Subscription"("status");

-- CreateIndex
CREATE INDEX "Payment_userId_idx" ON "Payment"("userId");

-- CreateIndex
CREATE INDEX "Payment_status_idx" ON "Payment"("status");

-- CreateIndex
CREATE UNIQUE INDEX "DownloadToken_token_key" ON "DownloadToken"("token");

-- CreateIndex
CREATE INDEX "DownloadToken_token_idx" ON "DownloadToken"("token");

-- CreateIndex
CREATE INDEX "DownloadToken_userId_idx" ON "DownloadToken"("userId");
