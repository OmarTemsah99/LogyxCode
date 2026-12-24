-- LogyxCode MySQL 9 Wave 2C Migration (0004_wave2c_kanban)
-- Adds KanbanColumn, KanbanTicket, TicketAssignee, TicketAttachment,
-- TicketComment, TicketDocumentLink, TicketFokeraLink, and TicketWatcher tables.
-- InnoDB + utf8mb4_unicode_ci; VARCHAR(191) IDs/FKs; DATETIME(3) timestamps.

CREATE TABLE IF NOT EXISTS `KanbanColumn` (
  `id` VARCHAR(191) NOT NULL,
  `name` VARCHAR(512) NOT NULL,
  `projectId` VARCHAR(191) NOT NULL,
  `position` INT NOT NULL DEFAULT 0,
  `color` VARCHAR(64) NULL,
  `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  `updatedAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  PRIMARY KEY (`id`),
  KEY `KanbanColumn_projectId_idx` (`projectId`),
  KEY `KanbanColumn_projectId_position_idx` (`projectId`, `position`),
  CONSTRAINT `fk_kanban_column_project` FOREIGN KEY (`projectId`) REFERENCES `Project`(`id`) ON DELETE CASCADE ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `KanbanTicket` (
  `id` VARCHAR(191) NOT NULL,
  `title` VARCHAR(512) NOT NULL,
  `description` JSON NULL,
  `priority` ENUM('LOW', 'MEDIUM', 'HIGH', 'URGENT') NOT NULL DEFAULT 'MEDIUM',
  `position` INT NOT NULL DEFAULT 0,
  `projectId` VARCHAR(191) NOT NULL,
  `authorId` VARCHAR(191) NOT NULL,
  `status` VARCHAR(191) NOT NULL,
  `dueDate` DATETIME(3) NULL,
  `completedAt` DATETIME(3) NULL,
  `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  `updatedAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  PRIMARY KEY (`id`),
  KEY `KanbanTicket_authorId_idx` (`authorId`),
  KEY `KanbanTicket_projectId_idx` (`projectId`),
  KEY `KanbanTicket_status_idx` (`status`),
  KEY `KanbanTicket_projectId_status_position_idx` (`projectId`, `status`, `position`),
  CONSTRAINT `fk_kanban_ticket_author` FOREIGN KEY (`authorId`) REFERENCES `User`(`id`) ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT `fk_kanban_ticket_project` FOREIGN KEY (`projectId`) REFERENCES `Project`(`id`) ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT `fk_kanban_ticket_status` FOREIGN KEY (`status`) REFERENCES `KanbanColumn`(`id`) ON DELETE CASCADE ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `TicketAssignee` (
  `id` VARCHAR(191) NOT NULL,
  `ticketId` VARCHAR(191) NOT NULL,
  `userId` VARCHAR(191) NOT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `TicketAssignee_ticketId_userId_key` (`ticketId`, `userId`),
  KEY `TicketAssignee_ticketId_idx` (`ticketId`),
  KEY `TicketAssignee_userId_idx` (`userId`),
  CONSTRAINT `fk_ticket_assignee_ticket` FOREIGN KEY (`ticketId`) REFERENCES `KanbanTicket`(`id`) ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT `fk_ticket_assignee_user` FOREIGN KEY (`userId`) REFERENCES `User`(`id`) ON DELETE CASCADE ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `TicketAttachment` (
  `id` VARCHAR(191) NOT NULL,
  `ticketId` VARCHAR(191) NOT NULL,
  `uploadId` VARCHAR(191) NOT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `TicketAttachment_ticketId_uploadId_key` (`ticketId`, `uploadId`),
  KEY `TicketAttachment_ticketId_idx` (`ticketId`),
  KEY `TicketAttachment_uploadId_idx` (`uploadId`),
  CONSTRAINT `fk_ticket_attachment_ticket` FOREIGN KEY (`ticketId`) REFERENCES `KanbanTicket`(`id`) ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT `fk_ticket_attachment_upload` FOREIGN KEY (`uploadId`) REFERENCES `Upload`(`id`) ON DELETE CASCADE ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `TicketComment` (
  `id` VARCHAR(191) NOT NULL,
  `content` TEXT NOT NULL,
  `ticketId` VARCHAR(191) NOT NULL,
  `authorId` VARCHAR(191) NOT NULL,
  `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  `updatedAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  PRIMARY KEY (`id`),
  KEY `TicketComment_authorId_idx` (`authorId`),
  KEY `TicketComment_ticketId_idx` (`ticketId`),
  KEY `TicketComment_ticketId_createdAt_idx` (`ticketId`, `createdAt`),
  CONSTRAINT `fk_ticket_comment_author` FOREIGN KEY (`authorId`) REFERENCES `User`(`id`) ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT `fk_ticket_comment_ticket` FOREIGN KEY (`ticketId`) REFERENCES `KanbanTicket`(`id`) ON DELETE CASCADE ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `TicketDocumentLink` (
  `id` VARCHAR(191) NOT NULL,
  `ticketId` VARCHAR(191) NOT NULL,
  `documentId` VARCHAR(191) NOT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `TicketDocumentLink_ticketId_documentId_key` (`ticketId`, `documentId`),
  KEY `TicketDocumentLink_documentId_idx` (`documentId`),
  KEY `TicketDocumentLink_ticketId_idx` (`ticketId`),
  CONSTRAINT `fk_ticket_doc_link_document` FOREIGN KEY (`documentId`) REFERENCES `Document`(`id`) ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT `fk_ticket_doc_link_ticket` FOREIGN KEY (`ticketId`) REFERENCES `KanbanTicket`(`id`) ON DELETE CASCADE ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `TicketFokeraLink` (
  `id` VARCHAR(191) NOT NULL,
  `ticketId` VARCHAR(191) NOT NULL,
  `fokeraId` VARCHAR(191) NOT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `TicketFokeraLink_ticketId_fokeraId_key` (`ticketId`, `fokeraId`),
  KEY `TicketFokeraLink_fokeraId_idx` (`fokeraId`),
  KEY `TicketFokeraLink_ticketId_idx` (`ticketId`),
  CONSTRAINT `fk_ticket_fokera_link_fokera` FOREIGN KEY (`fokeraId`) REFERENCES `Fokera`(`id`) ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT `fk_ticket_fokera_link_ticket` FOREIGN KEY (`ticketId`) REFERENCES `KanbanTicket`(`id`) ON DELETE CASCADE ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `TicketWatcher` (
  `id` VARCHAR(191) NOT NULL,
  `ticketId` VARCHAR(191) NOT NULL,
  `userId` VARCHAR(191) NOT NULL,
  PRIMARY KEY (`id`),
  KEY `TicketWatcher_ticketId_idx` (`ticketId`),
  KEY `TicketWatcher_userId_idx` (`userId`),
  CONSTRAINT `fk_ticket_watcher_ticket` FOREIGN KEY (`ticketId`) REFERENCES `KanbanTicket`(`id`) ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT `fk_ticket_watcher_user` FOREIGN KEY (`userId`) REFERENCES `User`(`id`) ON DELETE CASCADE ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
