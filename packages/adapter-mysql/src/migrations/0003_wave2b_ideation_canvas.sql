-- LogyxCode MySQL 9 Wave 2B Migration (0003_wave2b_ideation_canvas)
-- Adds ThoughtsBoard, BoardElement, ThoughtBubble, and Fokera tables.
-- InnoDB + utf8mb4_unicode_ci; ISO-8601 UTC VARCHAR(30) timestamps preserve exact ms precision.

CREATE TABLE IF NOT EXISTS `ThoughtsBoard` (
  `id` VARCHAR(191) NOT NULL,
  `projectId` VARCHAR(191) NULL,
  `userId` VARCHAR(191) NULL,
  `type` VARCHAR(16) NOT NULL DEFAULT 'TEAM',
  `isPublic` TINYINT(1) NOT NULL DEFAULT 0,
  `shareToken` VARCHAR(191) NULL,
  `strings` JSON NULL,
  `seq` INT NOT NULL DEFAULT 0,
  `engineVersion` INT NOT NULL DEFAULT 1,
  `updatedAt` VARCHAR(30) NOT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `ThoughtsBoard_projectId_key` (`projectId`),
  UNIQUE KEY `ThoughtsBoard_shareToken_key` (`shareToken`),
  KEY `ThoughtsBoard_userId_idx` (`userId`),
  CONSTRAINT `chk_thoughts_board_type` CHECK (`type` IN ('PERSONAL', 'TEAM')),
  CONSTRAINT `fk_thoughts_board_project` FOREIGN KEY (`projectId`) REFERENCES `Project`(`id`) ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT `fk_thoughts_board_user` FOREIGN KEY (`userId`) REFERENCES `User`(`id`) ON DELETE CASCADE ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `BoardElement` (
  `id` VARCHAR(191) NOT NULL,
  `thoughtsBoardId` VARCHAR(191) NOT NULL,
  `type` VARCHAR(191) NOT NULL,
  `parentId` VARCHAR(191) NULL,
  `index` VARCHAR(512) NOT NULL,
  `data` JSON NOT NULL,
  `version` INT NOT NULL DEFAULT 1,
  `versionNonce` INT NOT NULL DEFAULT 0,
  `seq` INT NOT NULL DEFAULT 0,
  `isDeleted` TINYINT(1) NOT NULL DEFAULT 0,
  `createdById` VARCHAR(191) NULL,
  `createdAt` VARCHAR(30) NOT NULL,
  `updatedAt` VARCHAR(30) NOT NULL,
  PRIMARY KEY (`id`),
  KEY `BoardElement_thoughtsBoardId_idx` (`thoughtsBoardId`),
  KEY `BoardElement_thoughtsBoardId_seq_idx` (`thoughtsBoardId`, `seq`),
  KEY `BoardElement_parentId_idx` (`parentId`),
  KEY `BoardElement_createdById_idx` (`createdById`),
  CONSTRAINT `fk_board_element_board` FOREIGN KEY (`thoughtsBoardId`) REFERENCES `ThoughtsBoard`(`id`) ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT `fk_board_element_parent` FOREIGN KEY (`parentId`) REFERENCES `BoardElement`(`id`) ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT `fk_board_element_createdBy` FOREIGN KEY (`createdById`) REFERENCES `User`(`id`) ON DELETE SET NULL ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `ThoughtBubble` (
  `id` VARCHAR(191) NOT NULL,
  `thoughtsBoardId` VARCHAR(191) NOT NULL,
  `label` VARCHAR(512) NULL,
  `color` VARCHAR(64) NULL,
  `positionX` DOUBLE NOT NULL,
  `positionY` DOUBLE NOT NULL,
  `width` DOUBLE NOT NULL DEFAULT 600,
  `height` DOUBLE NOT NULL DEFAULT 500,
  `thoughtBubbleId` VARCHAR(191) NULL,
  `createdAt` VARCHAR(30) NOT NULL,
  `updatedAt` VARCHAR(30) NOT NULL,
  PRIMARY KEY (`id`),
  KEY `ThoughtBubble_thoughtsBoardId_idx` (`thoughtsBoardId`),
  KEY `ThoughtBubble_thoughtBubbleId_idx` (`thoughtBubbleId`),
  CONSTRAINT `fk_thought_bubble_board` FOREIGN KEY (`thoughtsBoardId`) REFERENCES `ThoughtsBoard`(`id`) ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT `fk_thought_bubble_parent` FOREIGN KEY (`thoughtBubbleId`) REFERENCES `ThoughtBubble`(`id`) ON DELETE SET NULL ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `Fokera` (
  `id` VARCHAR(191) NOT NULL,
  `thoughtsBoardId` VARCHAR(191) NOT NULL,
  `elementId` VARCHAR(191) NULL,
  `name` VARCHAR(512) NULL,
  `content` JSON NULL,
  `positionX` DOUBLE NOT NULL,
  `positionY` DOUBLE NOT NULL,
  `width` DOUBLE NOT NULL DEFAULT 400,
  `height` DOUBLE NOT NULL DEFAULT 300,
  `color` VARCHAR(64) NULL,
  `thoughtBubbleId` VARCHAR(191) NULL,
  `createdAt` VARCHAR(30) NOT NULL,
  `updatedAt` VARCHAR(30) NOT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `Fokera_elementId_key` (`elementId`),
  KEY `Fokera_thoughtsBoardId_idx` (`thoughtsBoardId`),
  KEY `Fokera_thoughtBubbleId_idx` (`thoughtBubbleId`),
  CONSTRAINT `fk_fokera_board` FOREIGN KEY (`thoughtsBoardId`) REFERENCES `ThoughtsBoard`(`id`) ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT `fk_fokera_bubble` FOREIGN KEY (`thoughtBubbleId`) REFERENCES `ThoughtBubble`(`id`) ON DELETE SET NULL ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
