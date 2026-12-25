-- LogyxCode MySQL 9 Phase 3 Sync Engine Migration (0006_phase3_sync_engine)
-- Adds PluginRecord, SyncCursor, and SyncChange tables.
-- InnoDB + utf8mb4_unicode_ci; VARCHAR(191) IDs/FKs/unique keys; DATETIME(3) UTC timestamps.
-- Note: legacy `plugin_records` table is retained for MysqlPluginStorageAdapter compatibility.

CREATE TABLE IF NOT EXISTS `PluginRecord` (
  `id` VARCHAR(191) NOT NULL,
  `workspaceId` VARCHAR(191) NOT NULL,
  `pluginId` VARCHAR(191) NOT NULL,
  `namespace` VARCHAR(191) NOT NULL,
  `key` VARCHAR(191) NOT NULL,
  `value` JSON NOT NULL,
  `version` INT NOT NULL DEFAULT 1,
  `updatedAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  `deletedAt` DATETIME(3) NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `PluginRecord_workspaceId_pluginId_namespace_key_key` (`workspaceId`, `pluginId`, `namespace`, `key`),
  KEY `PluginRecord_scope_idx` (`workspaceId`, `pluginId`, `namespace`),
  CONSTRAINT `fk_plugin_record_workspace` FOREIGN KEY (`workspaceId`) REFERENCES `Organization`(`id`) ON DELETE CASCADE ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `SyncCursor` (
  `id` VARCHAR(191) NOT NULL,
  `workspaceId` VARCHAR(191) NOT NULL,
  `deviceId` VARCHAR(191) NOT NULL,
  `userId` VARCHAR(191) NOT NULL,
  `lastSeq` INT NOT NULL DEFAULT 0,
  `lastPulledAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  `lastPushedAt` DATETIME(3) NULL,
  `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  `updatedAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  PRIMARY KEY (`id`),
  UNIQUE KEY `SyncCursor_workspaceId_deviceId_key` (`workspaceId`, `deviceId`),
  KEY `SyncCursor_userId_workspaceId_idx` (`userId`, `workspaceId`),
  CONSTRAINT `fk_sync_cursor_workspace` FOREIGN KEY (`workspaceId`) REFERENCES `Organization`(`id`) ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT `fk_sync_cursor_user` FOREIGN KEY (`userId`) REFERENCES `User`(`id`) ON DELETE CASCADE ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `SyncChange` (
  `id` VARCHAR(191) NOT NULL,
  `workspaceId` VARCHAR(191) NOT NULL,
  `seq` INT NOT NULL,
  `entityType` VARCHAR(191) NOT NULL,
  `entityId` VARCHAR(191) NOT NULL,
  `operation` VARCHAR(32) NOT NULL,
  `payload` JSON NOT NULL,
  `mutationId` VARCHAR(191) NOT NULL,
  `deviceId` VARCHAR(191) NULL,
  `actorId` VARCHAR(191) NOT NULL,
  `baseVersion` INT NULL,
  `serverVersion` INT NOT NULL DEFAULT 1,
  `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  PRIMARY KEY (`id`),
  UNIQUE KEY `SyncChange_workspaceId_seq_key` (`workspaceId`, `seq`),
  UNIQUE KEY `SyncChange_workspaceId_mutationId_key` (`workspaceId`, `mutationId`),
  KEY `SyncChange_workspaceId_entity_idx` (`workspaceId`, `entityType`, `entityId`, `seq`),
  KEY `SyncChange_actorId_idx` (`actorId`),
  CONSTRAINT `fk_sync_change_workspace` FOREIGN KEY (`workspaceId`) REFERENCES `Organization`(`id`) ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT `fk_sync_change_actor` FOREIGN KEY (`actorId`) REFERENCES `User`(`id`) ON DELETE CASCADE ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
