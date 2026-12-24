-- LogyxCode MySQL 9 Wave 2A Migration (0002_wave2a_workspace_identity)
-- Adds ApiKey table and widens Organization.metadata / User.settings to LONGTEXT
-- so serialized JSON strings are returned verbatim without mysql2 auto-parsing.

CREATE TABLE IF NOT EXISTS `ApiKey` (
  `id` VARCHAR(191) NOT NULL,
  `name` VARCHAR(512) NOT NULL,
  `keyHash` VARCHAR(191) NOT NULL,
  `prefix` VARCHAR(64) NOT NULL,
  `userId` VARCHAR(191) NOT NULL,
  `lastUsedAt` VARCHAR(30) NULL,
  `createdAt` VARCHAR(30) NOT NULL,
  `expiresAt` VARCHAR(30) NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `ApiKey_keyHash_key` (`keyHash`),
  KEY `ApiKey_userId_idx` (`userId`),
  CONSTRAINT `fk_apikey_user` FOREIGN KEY (`userId`) REFERENCES `User`(`id`) ON DELETE CASCADE ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

ALTER TABLE `Organization` MODIFY COLUMN `metadata` LONGTEXT NULL;

ALTER TABLE `User` MODIFY COLUMN `settings` LONGTEXT NULL;
