-- LogyxCode MySQL 9 Wave 2D Migration (0005_wave2d_notifications_search)
-- Adds Notification and Session tables plus FULLTEXT indexes for workspace search.
-- Note: Document(name, rawContent) already has FULLTEXT KEY `idx_document_fts`
-- from 0001_init_pilot, so it is intentionally not duplicated here.
-- InnoDB + utf8mb4_unicode_ci; VARCHAR(191) IDs/FKs; DATETIME(3) timestamps.

CREATE TABLE IF NOT EXISTS `Notification` (
  `id` VARCHAR(191) NOT NULL,
  `userId` VARCHAR(191) NOT NULL,
  `actorId` VARCHAR(191) NOT NULL,
  `type` VARCHAR(191) NOT NULL,
  `projectId` VARCHAR(191) NULL,
  `ticketId` VARCHAR(191) NULL,
  `docId` VARCHAR(191) NULL,
  `boardId` VARCHAR(191) NULL,
  `message` TEXT NOT NULL,
  `action` VARCHAR(191) NOT NULL,
  `priority` VARCHAR(64) NULL,
  `metadata` JSON NULL,
  `read` TINYINT(1) NOT NULL DEFAULT 0,
  `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  `docName` VARCHAR(512) NULL,
  `ticketTitle` VARCHAR(512) NULL,
  PRIMARY KEY (`id`),
  KEY `Notification_createdAt_idx` (`createdAt`),
  KEY `Notification_userId_createdAt_idx` (`userId`, `createdAt` DESC),
  KEY `Notification_userId_idx` (`userId`),
  KEY `Notification_actorId_idx` (`actorId`),
  CONSTRAINT `fk_notification_user` FOREIGN KEY (`userId`) REFERENCES `User`(`id`) ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT `fk_notification_actor` FOREIGN KEY (`actorId`) REFERENCES `User`(`id`) ON DELETE CASCADE ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `Session` (
  `id` VARCHAR(191) NOT NULL,
  `expiresAt` DATETIME(3) NOT NULL,
  `token` VARCHAR(191) NOT NULL,
  `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  `updatedAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  `ipAddress` VARCHAR(191) NULL,
  `userAgent` TEXT NULL,
  `userId` VARCHAR(191) NOT NULL,
  `activeOrganizationId` VARCHAR(191) NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `Session_token_key` (`token`),
  KEY `Session_userId_idx` (`userId`),
  CONSTRAINT `fk_session_user` FOREIGN KEY (`userId`) REFERENCES `User`(`id`) ON DELETE CASCADE ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

ALTER TABLE `Project` ADD FULLTEXT INDEX `idx_project_fts` (`name`);
ALTER TABLE `Folder` ADD FULLTEXT INDEX `idx_folder_fts` (`name`);
ALTER TABLE `KanbanTicket` ADD FULLTEXT INDEX `idx_kanban_ticket_fts` (`title`);
ALTER TABLE `Fokera` ADD FULLTEXT INDEX `idx_fokera_fts` (`name`);
