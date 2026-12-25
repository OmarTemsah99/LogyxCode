import type { ClockPort } from '@logyx/core/ports';
import type { MysqlExecutor } from '../executor/mysql-executor.js';

export interface MysqlMigration {
  readonly id: string;
  readonly statements: readonly string[];
}

export const INIT_PILOT_STATEMENTS: readonly string[] = [
  `CREATE TABLE IF NOT EXISTS \`schema_migrations\` (
    \`id\` VARCHAR(191) NOT NULL,
    \`appliedAt\` VARCHAR(30) NOT NULL,
    PRIMARY KEY (\`id\`)
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,
  `CREATE TABLE IF NOT EXISTS \`User\` (
    \`id\` VARCHAR(191) NOT NULL,
    \`name\` VARCHAR(512) NULL,
    \`email\` VARCHAR(191) NOT NULL,
    \`emailVerified\` TINYINT(1) NOT NULL DEFAULT 0,
    \`image\` VARCHAR(1024) NULL,
    \`settings\` JSON NULL,
    \`createdAt\` VARCHAR(30) NOT NULL,
    \`updatedAt\` VARCHAR(30) NOT NULL,
    PRIMARY KEY (\`id\`),
    UNIQUE KEY \`User_email_key\` (\`email\`)
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,
  `CREATE TABLE IF NOT EXISTS \`Organization\` (
    \`id\` VARCHAR(191) NOT NULL,
    \`name\` VARCHAR(512) NOT NULL,
    \`slug\` VARCHAR(191) NOT NULL,
    \`logo\` VARCHAR(1024) NULL,
    \`metadata\` JSON NULL,
    \`createdAt\` VARCHAR(30) NOT NULL,
    PRIMARY KEY (\`id\`),
    UNIQUE KEY \`Organization_slug_key\` (\`slug\`)
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,
  `CREATE TABLE IF NOT EXISTS \`Member\` (
    \`id\` VARCHAR(191) NOT NULL,
    \`organizationId\` VARCHAR(191) NOT NULL,
    \`userId\` VARCHAR(191) NOT NULL,
    \`email\` VARCHAR(191) NULL,
    \`role\` VARCHAR(64) NOT NULL,
    \`createdAt\` VARCHAR(30) NOT NULL,
    PRIMARY KEY (\`id\`),
    UNIQUE KEY \`Member_organizationId_userId_key\` (\`organizationId\`, \`userId\`),
    KEY \`Member_organizationId_idx\` (\`organizationId\`),
    KEY \`Member_userId_idx\` (\`userId\`),
    CONSTRAINT \`fk_member_organization\` FOREIGN KEY (\`organizationId\`) REFERENCES \`Organization\`(\`id\`) ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT \`fk_member_user\` FOREIGN KEY (\`userId\`) REFERENCES \`User\`(\`id\`) ON DELETE CASCADE ON UPDATE CASCADE
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,
  `CREATE TABLE IF NOT EXISTS \`Project\` (
    \`id\` VARCHAR(191) NOT NULL,
    \`name\` VARCHAR(512) NOT NULL,
    \`authorId\` VARCHAR(191) NOT NULL,
    \`organizationId\` VARCHAR(191) NOT NULL,
    \`position\` INT NOT NULL DEFAULT 0,
    \`createdAt\` VARCHAR(30) NOT NULL,
    \`updatedAt\` VARCHAR(30) NOT NULL,
    \`deletedAt\` VARCHAR(30) NULL,
    PRIMARY KEY (\`id\`),
    KEY \`Project_authorId_idx\` (\`authorId\`),
    KEY \`Project_organizationId_idx\` (\`organizationId\`),
    CONSTRAINT \`fk_project_author\` FOREIGN KEY (\`authorId\`) REFERENCES \`User\`(\`id\`) ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT \`fk_project_organization\` FOREIGN KEY (\`organizationId\`) REFERENCES \`Organization\`(\`id\`) ON DELETE CASCADE ON UPDATE CASCADE
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,
  `CREATE TABLE IF NOT EXISTS \`Folder\` (
    \`id\` VARCHAR(191) NOT NULL,
    \`name\` VARCHAR(512) NOT NULL,
    \`authorId\` VARCHAR(191) NOT NULL,
    \`projectId\` VARCHAR(191) NOT NULL,
    \`parentId\` VARCHAR(191) NULL,
    \`createdAt\` VARCHAR(30) NOT NULL,
    \`updatedAt\` VARCHAR(30) NOT NULL,
    \`deletedAt\` VARCHAR(30) NULL,
    PRIMARY KEY (\`id\`),
    KEY \`Folder_authorId_idx\` (\`authorId\`),
    KEY \`Folder_parentId_idx\` (\`parentId\`),
    KEY \`Folder_projectId_idx\` (\`projectId\`),
    CONSTRAINT \`fk_folder_author\` FOREIGN KEY (\`authorId\`) REFERENCES \`User\`(\`id\`) ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT \`fk_folder_project\` FOREIGN KEY (\`projectId\`) REFERENCES \`Project\`(\`id\`) ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT \`fk_folder_parent\` FOREIGN KEY (\`parentId\`) REFERENCES \`Folder\`(\`id\`) ON DELETE CASCADE ON UPDATE CASCADE
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,
  `CREATE TABLE IF NOT EXISTS \`Document\` (
    \`id\` VARCHAR(191) NOT NULL,
    \`sid\` INT NOT NULL AUTO_INCREMENT,
    \`name\` VARCHAR(512) NOT NULL DEFAULT 'New Document',
    \`content\` JSON NULL,
    \`rawContent\` LONGTEXT NULL,
    \`authorId\` VARCHAR(191) NOT NULL,
    \`projectId\` VARCHAR(191) NOT NULL,
    \`folderId\` VARCHAR(191) NULL,
    \`isPublic\` TINYINT(1) NOT NULL DEFAULT 0,
    \`shareToken\` VARCHAR(191) NULL,
    \`version\` INT NOT NULL DEFAULT 1,
    \`updatedBy\` VARCHAR(191) NULL,
    \`createdAt\` VARCHAR(30) NOT NULL,
    \`updatedAt\` VARCHAR(30) NOT NULL,
    \`deletedAt\` VARCHAR(30) NULL,
    PRIMARY KEY (\`id\`),
    UNIQUE KEY \`Document_sid_key\` (\`sid\`),
    UNIQUE KEY \`Document_shareToken_key\` (\`shareToken\`),
    KEY \`Document_authorId_idx\` (\`authorId\`),
    KEY \`Document_createdAt_idx\` (\`createdAt\`),
    KEY \`Document_folderId_idx\` (\`folderId\`),
    KEY \`Document_projectId_idx\` (\`projectId\`),
    FULLTEXT KEY \`idx_document_fts\` (\`name\`, \`rawContent\`),
    CONSTRAINT \`fk_document_author\` FOREIGN KEY (\`authorId\`) REFERENCES \`User\`(\`id\`) ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT \`fk_document_project\` FOREIGN KEY (\`projectId\`) REFERENCES \`Project\`(\`id\`) ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT \`fk_document_folder\` FOREIGN KEY (\`folderId\`) REFERENCES \`Folder\`(\`id\`) ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT \`fk_document_updatedBy\` FOREIGN KEY (\`updatedBy\`) REFERENCES \`User\`(\`id\`) ON DELETE SET NULL ON UPDATE CASCADE
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,
  `CREATE TABLE IF NOT EXISTS \`DocumentOperation\` (
    \`id\` VARCHAR(191) NOT NULL,
    \`seq\` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
    \`docId\` VARCHAR(191) NOT NULL,
    \`blockId\` VARCHAR(191) NOT NULL,
    \`userId\` VARCHAR(191) NOT NULL,
    \`opType\` VARCHAR(16) NOT NULL,
    \`beforeData\` JSON NULL,
    \`afterData\` JSON NULL,
    \`createdAt\` VARCHAR(30) NOT NULL,
    PRIMARY KEY (\`id\`),
    UNIQUE KEY \`DocumentOperation_seq_key\` (\`seq\`),
    KEY \`DocumentOperation_blockId_createdAt_idx\` (\`blockId\`, \`createdAt\`),
    KEY \`DocumentOperation_docId_createdAt_idx\` (\`docId\`, \`createdAt\`),
    CONSTRAINT \`chk_doc_op_type\` CHECK (\`opType\` IN ('update', 'insert', 'delete')),
    CONSTRAINT \`fk_doc_op_doc\` FOREIGN KEY (\`docId\`) REFERENCES \`Document\`(\`id\`) ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT \`fk_doc_op_user\` FOREIGN KEY (\`userId\`) REFERENCES \`User\`(\`id\`) ON DELETE CASCADE ON UPDATE CASCADE
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,
  `CREATE TABLE IF NOT EXISTS \`DocumentLink\` (
    \`id\` VARCHAR(191) NOT NULL,
    \`sourceId\` VARCHAR(191) NOT NULL,
    \`targetId\` VARCHAR(191) NOT NULL,
    \`projectId\` VARCHAR(191) NOT NULL,
    \`createdAt\` VARCHAR(30) NOT NULL,
    PRIMARY KEY (\`id\`),
    UNIQUE KEY \`DocumentLink_sourceId_targetId_key\` (\`sourceId\`, \`targetId\`),
    KEY \`DocumentLink_projectId_idx\` (\`projectId\`),
    KEY \`DocumentLink_sourceId_idx\` (\`sourceId\`),
    KEY \`DocumentLink_targetId_idx\` (\`targetId\`),
    CONSTRAINT \`fk_doc_link_project\` FOREIGN KEY (\`projectId\`) REFERENCES \`Project\`(\`id\`) ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT \`fk_doc_link_source\` FOREIGN KEY (\`sourceId\`) REFERENCES \`Document\`(\`id\`) ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT \`fk_doc_link_target\` FOREIGN KEY (\`targetId\`) REFERENCES \`Document\`(\`id\`) ON DELETE CASCADE ON UPDATE CASCADE
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,
  `CREATE TABLE IF NOT EXISTS \`Bookmark\` (
    \`id\` VARCHAR(191) NOT NULL,
    \`seq\` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
    \`userId\` VARCHAR(191) NOT NULL,
    \`documentId\` VARCHAR(191) NOT NULL,
    \`projectId\` VARCHAR(191) NOT NULL,
    \`createdAt\` VARCHAR(30) NOT NULL,
    PRIMARY KEY (\`id\`),
    UNIQUE KEY \`Bookmark_seq_key\` (\`seq\`),
    UNIQUE KEY \`Bookmark_userId_documentId_key\` (\`userId\`, \`documentId\`),
    KEY \`Bookmark_documentId_idx\` (\`documentId\`),
    KEY \`Bookmark_userId_projectId_idx\` (\`userId\`, \`projectId\`),
    CONSTRAINT \`fk_bookmark_document\` FOREIGN KEY (\`documentId\`) REFERENCES \`Document\`(\`id\`) ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT \`fk_bookmark_project\` FOREIGN KEY (\`projectId\`) REFERENCES \`Project\`(\`id\`) ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT \`fk_bookmark_user\` FOREIGN KEY (\`userId\`) REFERENCES \`User\`(\`id\`) ON DELETE CASCADE ON UPDATE CASCADE
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,
  `CREATE TABLE IF NOT EXISTS \`Upload\` (
    \`id\` VARCHAR(191) NOT NULL,
    \`seq\` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
    \`key\` VARCHAR(191) NOT NULL,
    \`url\` VARCHAR(1024) NOT NULL,
    \`filename\` VARCHAR(512) NOT NULL,
    \`mimeType\` VARCHAR(191) NOT NULL,
    \`size\` BIGINT NOT NULL,
    \`type\` VARCHAR(16) NOT NULL,
    \`context\` VARCHAR(32) NOT NULL,
    \`uploadedBy\` VARCHAR(191) NOT NULL,
    \`documentId\` VARCHAR(191) NULL,
    \`projectId\` VARCHAR(191) NULL,
    \`folderId\` VARCHAR(191) NULL,
    \`createdAt\` VARCHAR(30) NOT NULL,
    \`updatedAt\` VARCHAR(30) NOT NULL,
    \`deletedAt\` VARCHAR(30) NULL,
    PRIMARY KEY (\`id\`),
    UNIQUE KEY \`Upload_seq_key\` (\`seq\`),
    UNIQUE KEY \`Upload_key_key\` (\`key\`),
    KEY \`Upload_documentId_idx\` (\`documentId\`),
    KEY \`Upload_folderId_idx\` (\`folderId\`),
    KEY \`Upload_projectId_idx\` (\`projectId\`),
    KEY \`Upload_uploadedBy_idx\` (\`uploadedBy\`),
    CONSTRAINT \`chk_upload_type\` CHECK (\`type\` IN ('IMAGE', 'VIDEO', 'FILE')),
    CONSTRAINT \`chk_upload_context\` CHECK (\`context\` IN ('EDITOR_INLINE', 'DOCUMENT_ATTACHMENT', 'USER_AVATAR', 'TICKET_ATTACHMENT', 'BOARD_IMAGE')),
    CONSTRAINT \`fk_upload_uploadedBy\` FOREIGN KEY (\`uploadedBy\`) REFERENCES \`User\`(\`id\`) ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT \`fk_upload_document\` FOREIGN KEY (\`documentId\`) REFERENCES \`Document\`(\`id\`) ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT \`fk_upload_project\` FOREIGN KEY (\`projectId\`) REFERENCES \`Project\`(\`id\`) ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT \`fk_upload_folder\` FOREIGN KEY (\`folderId\`) REFERENCES \`Folder\`(\`id\`) ON DELETE SET NULL ON UPDATE CASCADE
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,
  `CREATE TABLE IF NOT EXISTS \`sync_outbox\` (
    \`id\` VARCHAR(191) NOT NULL,
    \`seq\` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
    \`workspaceId\` VARCHAR(191) NOT NULL,
    \`entityType\` VARCHAR(128) NOT NULL,
    \`entityId\` VARCHAR(191) NOT NULL,
    \`operation\` VARCHAR(16) NOT NULL,
    \`payload\` JSON NOT NULL,
    \`status\` VARCHAR(16) NOT NULL DEFAULT 'pending',
    \`createdAt\` VARCHAR(30) NOT NULL,
    \`syncedAt\` VARCHAR(30) NULL,
    \`error\` TEXT NULL,
    PRIMARY KEY (\`id\`),
    UNIQUE KEY \`sync_outbox_seq_key\` (\`seq\`),
    KEY \`sync_outbox_workspace_status_idx\` (\`workspaceId\`, \`status\`, \`createdAt\`),
    CONSTRAINT \`chk_outbox_operation\` CHECK (\`operation\` IN ('upsert', 'delete')),
    CONSTRAINT \`chk_outbox_status\` CHECK (\`status\` IN ('pending', 'synced', 'failed'))
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,
  `CREATE TABLE IF NOT EXISTS \`plugin_records\` (
    \`workspaceId\` VARCHAR(128) NOT NULL,
    \`pluginId\` VARCHAR(128) NOT NULL,
    \`namespace\` VARCHAR(128) NOT NULL,
    \`key\` VARCHAR(255) NOT NULL,
    \`value\` JSON NOT NULL,
    \`updatedAt\` VARCHAR(30) NOT NULL,
    PRIMARY KEY (\`workspaceId\`, \`pluginId\`, \`namespace\`, \`key\`),
    KEY \`plugin_records_scope_idx\` (\`workspaceId\`, \`pluginId\`, \`namespace\`)
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,
];

export const WAVE2A_WORKSPACE_IDENTITY_STATEMENTS: readonly string[] = [
  `CREATE TABLE IF NOT EXISTS \`ApiKey\` (
    \`id\` VARCHAR(191) NOT NULL,
    \`name\` VARCHAR(512) NOT NULL,
    \`keyHash\` VARCHAR(191) NOT NULL,
    \`prefix\` VARCHAR(64) NOT NULL,
    \`userId\` VARCHAR(191) NOT NULL,
    \`lastUsedAt\` VARCHAR(30) NULL,
    \`createdAt\` VARCHAR(30) NOT NULL,
    \`expiresAt\` VARCHAR(30) NULL,
    PRIMARY KEY (\`id\`),
    UNIQUE KEY \`ApiKey_keyHash_key\` (\`keyHash\`),
    KEY \`ApiKey_userId_idx\` (\`userId\`),
    CONSTRAINT \`fk_apikey_user\` FOREIGN KEY (\`userId\`) REFERENCES \`User\`(\`id\`) ON DELETE CASCADE ON UPDATE CASCADE
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,
  'ALTER TABLE `Organization` MODIFY COLUMN `metadata` LONGTEXT NULL',
  'ALTER TABLE `User` MODIFY COLUMN `settings` LONGTEXT NULL',
];

export const WAVE2B_IDEATION_CANVAS_STATEMENTS: readonly string[] = [
  `CREATE TABLE IF NOT EXISTS \`ThoughtsBoard\` (
    \`id\` VARCHAR(191) NOT NULL,
    \`projectId\` VARCHAR(191) NULL,
    \`userId\` VARCHAR(191) NULL,
    \`type\` VARCHAR(16) NOT NULL DEFAULT 'TEAM',
    \`isPublic\` TINYINT(1) NOT NULL DEFAULT 0,
    \`shareToken\` VARCHAR(191) NULL,
    \`strings\` JSON NULL,
    \`seq\` INT NOT NULL DEFAULT 0,
    \`engineVersion\` INT NOT NULL DEFAULT 1,
    \`updatedAt\` VARCHAR(30) NOT NULL,
    PRIMARY KEY (\`id\`),
    UNIQUE KEY \`ThoughtsBoard_projectId_key\` (\`projectId\`),
    UNIQUE KEY \`ThoughtsBoard_shareToken_key\` (\`shareToken\`),
    KEY \`ThoughtsBoard_userId_idx\` (\`userId\`),
    CONSTRAINT \`chk_thoughts_board_type\` CHECK (\`type\` IN ('PERSONAL', 'TEAM')),
    CONSTRAINT \`fk_thoughts_board_project\` FOREIGN KEY (\`projectId\`) REFERENCES \`Project\`(\`id\`) ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT \`fk_thoughts_board_user\` FOREIGN KEY (\`userId\`) REFERENCES \`User\`(\`id\`) ON DELETE CASCADE ON UPDATE CASCADE
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,
  `CREATE TABLE IF NOT EXISTS \`BoardElement\` (
    \`id\` VARCHAR(191) NOT NULL,
    \`thoughtsBoardId\` VARCHAR(191) NOT NULL,
    \`type\` VARCHAR(191) NOT NULL,
    \`parentId\` VARCHAR(191) NULL,
    \`index\` VARCHAR(512) NOT NULL,
    \`data\` JSON NOT NULL,
    \`version\` INT NOT NULL DEFAULT 1,
    \`versionNonce\` INT NOT NULL DEFAULT 0,
    \`seq\` INT NOT NULL DEFAULT 0,
    \`isDeleted\` TINYINT(1) NOT NULL DEFAULT 0,
    \`createdById\` VARCHAR(191) NULL,
    \`createdAt\` VARCHAR(30) NOT NULL,
    \`updatedAt\` VARCHAR(30) NOT NULL,
    PRIMARY KEY (\`id\`),
    KEY \`BoardElement_thoughtsBoardId_idx\` (\`thoughtsBoardId\`),
    KEY \`BoardElement_thoughtsBoardId_seq_idx\` (\`thoughtsBoardId\`, \`seq\`),
    KEY \`BoardElement_parentId_idx\` (\`parentId\`),
    KEY \`BoardElement_createdById_idx\` (\`createdById\`),
    CONSTRAINT \`fk_board_element_board\` FOREIGN KEY (\`thoughtsBoardId\`) REFERENCES \`ThoughtsBoard\`(\`id\`) ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT \`fk_board_element_parent\` FOREIGN KEY (\`parentId\`) REFERENCES \`BoardElement\`(\`id\`) ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT \`fk_board_element_createdBy\` FOREIGN KEY (\`createdById\`) REFERENCES \`User\`(\`id\`) ON DELETE SET NULL ON UPDATE CASCADE
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,
  `CREATE TABLE IF NOT EXISTS \`ThoughtBubble\` (
    \`id\` VARCHAR(191) NOT NULL,
    \`thoughtsBoardId\` VARCHAR(191) NOT NULL,
    \`label\` VARCHAR(512) NULL,
    \`color\` VARCHAR(64) NULL,
    \`positionX\` DOUBLE NOT NULL,
    \`positionY\` DOUBLE NOT NULL,
    \`width\` DOUBLE NOT NULL DEFAULT 600,
    \`height\` DOUBLE NOT NULL DEFAULT 500,
    \`thoughtBubbleId\` VARCHAR(191) NULL,
    \`createdAt\` VARCHAR(30) NOT NULL,
    \`updatedAt\` VARCHAR(30) NOT NULL,
    PRIMARY KEY (\`id\`),
    KEY \`ThoughtBubble_thoughtsBoardId_idx\` (\`thoughtsBoardId\`),
    KEY \`ThoughtBubble_thoughtBubbleId_idx\` (\`thoughtBubbleId\`),
    CONSTRAINT \`fk_thought_bubble_board\` FOREIGN KEY (\`thoughtsBoardId\`) REFERENCES \`ThoughtsBoard\`(\`id\`) ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT \`fk_thought_bubble_parent\` FOREIGN KEY (\`thoughtBubbleId\`) REFERENCES \`ThoughtBubble\`(\`id\`) ON DELETE SET NULL ON UPDATE CASCADE
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,
  `CREATE TABLE IF NOT EXISTS \`Fokera\` (
    \`id\` VARCHAR(191) NOT NULL,
    \`thoughtsBoardId\` VARCHAR(191) NOT NULL,
    \`elementId\` VARCHAR(191) NULL,
    \`name\` VARCHAR(512) NULL,
    \`content\` JSON NULL,
    \`positionX\` DOUBLE NOT NULL,
    \`positionY\` DOUBLE NOT NULL,
    \`width\` DOUBLE NOT NULL DEFAULT 400,
    \`height\` DOUBLE NOT NULL DEFAULT 300,
    \`color\` VARCHAR(64) NULL,
    \`thoughtBubbleId\` VARCHAR(191) NULL,
    \`createdAt\` VARCHAR(30) NOT NULL,
    \`updatedAt\` VARCHAR(30) NOT NULL,
    PRIMARY KEY (\`id\`),
    UNIQUE KEY \`Fokera_elementId_key\` (\`elementId\`),
    KEY \`Fokera_thoughtsBoardId_idx\` (\`thoughtsBoardId\`),
    KEY \`Fokera_thoughtBubbleId_idx\` (\`thoughtBubbleId\`),
    CONSTRAINT \`fk_fokera_board\` FOREIGN KEY (\`thoughtsBoardId\`) REFERENCES \`ThoughtsBoard\`(\`id\`) ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT \`fk_fokera_bubble\` FOREIGN KEY (\`thoughtBubbleId\`) REFERENCES \`ThoughtBubble\`(\`id\`) ON DELETE SET NULL ON UPDATE CASCADE
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,
];

export const WAVE2C_KANBAN_STATEMENTS: readonly string[] = [
  `CREATE TABLE IF NOT EXISTS \`KanbanColumn\` (
    \`id\` VARCHAR(191) NOT NULL,
    \`name\` VARCHAR(512) NOT NULL,
    \`projectId\` VARCHAR(191) NOT NULL,
    \`position\` INT NOT NULL DEFAULT 0,
    \`color\` VARCHAR(64) NULL,
    \`createdAt\` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    \`updatedAt\` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    PRIMARY KEY (\`id\`),
    KEY \`KanbanColumn_projectId_idx\` (\`projectId\`),
    KEY \`KanbanColumn_projectId_position_idx\` (\`projectId\`, \`position\`),
    CONSTRAINT \`fk_kanban_column_project\` FOREIGN KEY (\`projectId\`) REFERENCES \`Project\`(\`id\`) ON DELETE CASCADE ON UPDATE CASCADE
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,
  `CREATE TABLE IF NOT EXISTS \`KanbanTicket\` (
    \`id\` VARCHAR(191) NOT NULL,
    \`title\` VARCHAR(512) NOT NULL,
    \`description\` JSON NULL,
    \`priority\` ENUM('LOW', 'MEDIUM', 'HIGH', 'URGENT') NOT NULL DEFAULT 'MEDIUM',
    \`position\` INT NOT NULL DEFAULT 0,
    \`projectId\` VARCHAR(191) NOT NULL,
    \`authorId\` VARCHAR(191) NOT NULL,
    \`status\` VARCHAR(191) NOT NULL,
    \`dueDate\` DATETIME(3) NULL,
    \`completedAt\` DATETIME(3) NULL,
    \`createdAt\` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    \`updatedAt\` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    PRIMARY KEY (\`id\`),
    KEY \`KanbanTicket_authorId_idx\` (\`authorId\`),
    KEY \`KanbanTicket_projectId_idx\` (\`projectId\`),
    KEY \`KanbanTicket_status_idx\` (\`status\`),
    KEY \`KanbanTicket_projectId_status_position_idx\` (\`projectId\`, \`status\`, \`position\`),
    CONSTRAINT \`fk_kanban_ticket_author\` FOREIGN KEY (\`authorId\`) REFERENCES \`User\`(\`id\`) ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT \`fk_kanban_ticket_project\` FOREIGN KEY (\`projectId\`) REFERENCES \`Project\`(\`id\`) ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT \`fk_kanban_ticket_status\` FOREIGN KEY (\`status\`) REFERENCES \`KanbanColumn\`(\`id\`) ON DELETE CASCADE ON UPDATE CASCADE
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,
  `CREATE TABLE IF NOT EXISTS \`TicketAssignee\` (
    \`id\` VARCHAR(191) NOT NULL,
    \`ticketId\` VARCHAR(191) NOT NULL,
    \`userId\` VARCHAR(191) NOT NULL,
    PRIMARY KEY (\`id\`),
    UNIQUE KEY \`TicketAssignee_ticketId_userId_key\` (\`ticketId\`, \`userId\`),
    KEY \`TicketAssignee_ticketId_idx\` (\`ticketId\`),
    KEY \`TicketAssignee_userId_idx\` (\`userId\`),
    CONSTRAINT \`fk_ticket_assignee_ticket\` FOREIGN KEY (\`ticketId\`) REFERENCES \`KanbanTicket\`(\`id\`) ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT \`fk_ticket_assignee_user\` FOREIGN KEY (\`userId\`) REFERENCES \`User\`(\`id\`) ON DELETE CASCADE ON UPDATE CASCADE
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,
  `CREATE TABLE IF NOT EXISTS \`TicketAttachment\` (
    \`id\` VARCHAR(191) NOT NULL,
    \`ticketId\` VARCHAR(191) NOT NULL,
    \`uploadId\` VARCHAR(191) NOT NULL,
    PRIMARY KEY (\`id\`),
    UNIQUE KEY \`TicketAttachment_ticketId_uploadId_key\` (\`ticketId\`, \`uploadId\`),
    KEY \`TicketAttachment_ticketId_idx\` (\`ticketId\`),
    KEY \`TicketAttachment_uploadId_idx\` (\`uploadId\`),
    CONSTRAINT \`fk_ticket_attachment_ticket\` FOREIGN KEY (\`ticketId\`) REFERENCES \`KanbanTicket\`(\`id\`) ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT \`fk_ticket_attachment_upload\` FOREIGN KEY (\`uploadId\`) REFERENCES \`Upload\`(\`id\`) ON DELETE CASCADE ON UPDATE CASCADE
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,
  `CREATE TABLE IF NOT EXISTS \`TicketComment\` (
    \`id\` VARCHAR(191) NOT NULL,
    \`content\` TEXT NOT NULL,
    \`ticketId\` VARCHAR(191) NOT NULL,
    \`authorId\` VARCHAR(191) NOT NULL,
    \`createdAt\` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    \`updatedAt\` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    PRIMARY KEY (\`id\`),
    KEY \`TicketComment_authorId_idx\` (\`authorId\`),
    KEY \`TicketComment_ticketId_idx\` (\`ticketId\`),
    KEY \`TicketComment_ticketId_createdAt_idx\` (\`ticketId\`, \`createdAt\`),
    CONSTRAINT \`fk_ticket_comment_author\` FOREIGN KEY (\`authorId\`) REFERENCES \`User\`(\`id\`) ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT \`fk_ticket_comment_ticket\` FOREIGN KEY (\`ticketId\`) REFERENCES \`KanbanTicket\`(\`id\`) ON DELETE CASCADE ON UPDATE CASCADE
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,
  `CREATE TABLE IF NOT EXISTS \`TicketDocumentLink\` (
    \`id\` VARCHAR(191) NOT NULL,
    \`ticketId\` VARCHAR(191) NOT NULL,
    \`documentId\` VARCHAR(191) NOT NULL,
    PRIMARY KEY (\`id\`),
    UNIQUE KEY \`TicketDocumentLink_ticketId_documentId_key\` (\`ticketId\`, \`documentId\`),
    KEY \`TicketDocumentLink_documentId_idx\` (\`documentId\`),
    KEY \`TicketDocumentLink_ticketId_idx\` (\`ticketId\`),
    CONSTRAINT \`fk_ticket_doc_link_document\` FOREIGN KEY (\`documentId\`) REFERENCES \`Document\`(\`id\`) ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT \`fk_ticket_doc_link_ticket\` FOREIGN KEY (\`ticketId\`) REFERENCES \`KanbanTicket\`(\`id\`) ON DELETE CASCADE ON UPDATE CASCADE
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,
  `CREATE TABLE IF NOT EXISTS \`TicketFokeraLink\` (
    \`id\` VARCHAR(191) NOT NULL,
    \`ticketId\` VARCHAR(191) NOT NULL,
    \`fokeraId\` VARCHAR(191) NOT NULL,
    PRIMARY KEY (\`id\`),
    UNIQUE KEY \`TicketFokeraLink_ticketId_fokeraId_key\` (\`ticketId\`, \`fokeraId\`),
    KEY \`TicketFokeraLink_fokeraId_idx\` (\`fokeraId\`),
    KEY \`TicketFokeraLink_ticketId_idx\` (\`ticketId\`),
    CONSTRAINT \`fk_ticket_fokera_link_fokera\` FOREIGN KEY (\`fokeraId\`) REFERENCES \`Fokera\`(\`id\`) ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT \`fk_ticket_fokera_link_ticket\` FOREIGN KEY (\`ticketId\`) REFERENCES \`KanbanTicket\`(\`id\`) ON DELETE CASCADE ON UPDATE CASCADE
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,
  `CREATE TABLE IF NOT EXISTS \`TicketWatcher\` (
    \`id\` VARCHAR(191) NOT NULL,
    \`ticketId\` VARCHAR(191) NOT NULL,
    \`userId\` VARCHAR(191) NOT NULL,
    PRIMARY KEY (\`id\`),
    KEY \`TicketWatcher_ticketId_idx\` (\`ticketId\`),
    KEY \`TicketWatcher_userId_idx\` (\`userId\`),
    CONSTRAINT \`fk_ticket_watcher_ticket\` FOREIGN KEY (\`ticketId\`) REFERENCES \`KanbanTicket\`(\`id\`) ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT \`fk_ticket_watcher_user\` FOREIGN KEY (\`userId\`) REFERENCES \`User\`(\`id\`) ON DELETE CASCADE ON UPDATE CASCADE
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,
];

export const WAVE2D_NOTIFICATIONS_SEARCH_STATEMENTS: readonly string[] = [
  `CREATE TABLE IF NOT EXISTS \`Notification\` (
    \`id\` VARCHAR(191) NOT NULL,
    \`userId\` VARCHAR(191) NOT NULL,
    \`actorId\` VARCHAR(191) NOT NULL,
    \`type\` VARCHAR(191) NOT NULL,
    \`projectId\` VARCHAR(191) NULL,
    \`ticketId\` VARCHAR(191) NULL,
    \`docId\` VARCHAR(191) NULL,
    \`boardId\` VARCHAR(191) NULL,
    \`message\` TEXT NOT NULL,
    \`action\` VARCHAR(191) NOT NULL,
    \`priority\` VARCHAR(64) NULL,
    \`metadata\` JSON NULL,
    \`read\` TINYINT(1) NOT NULL DEFAULT 0,
    \`createdAt\` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    \`docName\` VARCHAR(512) NULL,
    \`ticketTitle\` VARCHAR(512) NULL,
    PRIMARY KEY (\`id\`),
    KEY \`Notification_createdAt_idx\` (\`createdAt\`),
    KEY \`Notification_userId_createdAt_idx\` (\`userId\`, \`createdAt\` DESC),
    KEY \`Notification_userId_idx\` (\`userId\`),
    KEY \`Notification_actorId_idx\` (\`actorId\`),
    CONSTRAINT \`fk_notification_user\` FOREIGN KEY (\`userId\`) REFERENCES \`User\`(\`id\`) ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT \`fk_notification_actor\` FOREIGN KEY (\`actorId\`) REFERENCES \`User\`(\`id\`) ON DELETE CASCADE ON UPDATE CASCADE
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,
  `CREATE TABLE IF NOT EXISTS \`Session\` (
    \`id\` VARCHAR(191) NOT NULL,
    \`expiresAt\` DATETIME(3) NOT NULL,
    \`token\` VARCHAR(191) NOT NULL,
    \`createdAt\` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    \`updatedAt\` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    \`ipAddress\` VARCHAR(191) NULL,
    \`userAgent\` TEXT NULL,
    \`userId\` VARCHAR(191) NOT NULL,
    \`activeOrganizationId\` VARCHAR(191) NULL,
    PRIMARY KEY (\`id\`),
    UNIQUE KEY \`Session_token_key\` (\`token\`),
    KEY \`Session_userId_idx\` (\`userId\`),
    CONSTRAINT \`fk_session_user\` FOREIGN KEY (\`userId\`) REFERENCES \`User\`(\`id\`) ON DELETE CASCADE ON UPDATE CASCADE
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,
  // Document(name, rawContent) already has FULLTEXT KEY `idx_document_fts` from 0001_init_pilot.
  'ALTER TABLE `Project` ADD FULLTEXT INDEX `idx_project_fts` (`name`)',
  'ALTER TABLE `Folder` ADD FULLTEXT INDEX `idx_folder_fts` (`name`)',
  'ALTER TABLE `KanbanTicket` ADD FULLTEXT INDEX `idx_kanban_ticket_fts` (`title`)',
  'ALTER TABLE `Fokera` ADD FULLTEXT INDEX `idx_fokera_fts` (`name`)',
];

export const PHASE3_SYNC_ENGINE_STATEMENTS: readonly string[] = [
  `CREATE TABLE IF NOT EXISTS \`PluginRecord\` (
    \`id\` VARCHAR(191) NOT NULL,
    \`workspaceId\` VARCHAR(191) NOT NULL,
    \`pluginId\` VARCHAR(191) NOT NULL,
    \`namespace\` VARCHAR(191) NOT NULL,
    \`key\` VARCHAR(191) NOT NULL,
    \`value\` JSON NOT NULL,
    \`version\` INT NOT NULL DEFAULT 1,
    \`updatedAt\` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    \`deletedAt\` DATETIME(3) NULL,
    PRIMARY KEY (\`id\`),
    UNIQUE KEY \`PluginRecord_workspaceId_pluginId_namespace_key_key\` (\`workspaceId\`, \`pluginId\`, \`namespace\`, \`key\`),
    KEY \`PluginRecord_scope_idx\` (\`workspaceId\`, \`pluginId\`, \`namespace\`),
    CONSTRAINT \`fk_plugin_record_workspace\` FOREIGN KEY (\`workspaceId\`) REFERENCES \`Organization\`(\`id\`) ON DELETE CASCADE ON UPDATE CASCADE
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,
  `CREATE TABLE IF NOT EXISTS \`SyncCursor\` (
    \`id\` VARCHAR(191) NOT NULL,
    \`workspaceId\` VARCHAR(191) NOT NULL,
    \`deviceId\` VARCHAR(191) NOT NULL,
    \`userId\` VARCHAR(191) NOT NULL,
    \`lastSeq\` INT NOT NULL DEFAULT 0,
    \`lastPulledAt\` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    \`lastPushedAt\` DATETIME(3) NULL,
    \`createdAt\` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    \`updatedAt\` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    PRIMARY KEY (\`id\`),
    UNIQUE KEY \`SyncCursor_workspaceId_deviceId_key\` (\`workspaceId\`, \`deviceId\`),
    KEY \`SyncCursor_userId_workspaceId_idx\` (\`userId\`, \`workspaceId\`),
    CONSTRAINT \`fk_sync_cursor_workspace\` FOREIGN KEY (\`workspaceId\`) REFERENCES \`Organization\`(\`id\`) ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT \`fk_sync_cursor_user\` FOREIGN KEY (\`userId\`) REFERENCES \`User\`(\`id\`) ON DELETE CASCADE ON UPDATE CASCADE
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,
  `CREATE TABLE IF NOT EXISTS \`SyncChange\` (
    \`id\` VARCHAR(191) NOT NULL,
    \`workspaceId\` VARCHAR(191) NOT NULL,
    \`seq\` INT NOT NULL,
    \`entityType\` VARCHAR(191) NOT NULL,
    \`entityId\` VARCHAR(191) NOT NULL,
    \`operation\` VARCHAR(32) NOT NULL,
    \`payload\` JSON NOT NULL,
    \`mutationId\` VARCHAR(191) NOT NULL,
    \`deviceId\` VARCHAR(191) NULL,
    \`actorId\` VARCHAR(191) NOT NULL,
    \`baseVersion\` INT NULL,
    \`serverVersion\` INT NOT NULL DEFAULT 1,
    \`createdAt\` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    PRIMARY KEY (\`id\`),
    UNIQUE KEY \`SyncChange_workspaceId_seq_key\` (\`workspaceId\`, \`seq\`),
    UNIQUE KEY \`SyncChange_workspaceId_mutationId_key\` (\`workspaceId\`, \`mutationId\`),
    KEY \`SyncChange_workspaceId_entity_idx\` (\`workspaceId\`, \`entityType\`, \`entityId\`, \`seq\`),
    KEY \`SyncChange_actorId_idx\` (\`actorId\`),
    CONSTRAINT \`fk_sync_change_workspace\` FOREIGN KEY (\`workspaceId\`) REFERENCES \`Organization\`(\`id\`) ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT \`fk_sync_change_actor\` FOREIGN KEY (\`actorId\`) REFERENCES \`User\`(\`id\`) ON DELETE CASCADE ON UPDATE CASCADE
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,
];

export const MYSQL_MIGRATIONS: readonly MysqlMigration[] = [
  {
    id: '0001_init_pilot',
    statements: INIT_PILOT_STATEMENTS,
  },
  {
    id: '0002_wave2a_workspace_identity',
    statements: WAVE2A_WORKSPACE_IDENTITY_STATEMENTS,
  },
  {
    id: '0003_wave2b_ideation_canvas',
    statements: WAVE2B_IDEATION_CANVAS_STATEMENTS,
  },
  {
    id: '0004_wave2c_kanban',
    statements: WAVE2C_KANBAN_STATEMENTS,
  },
  {
    id: '0005_wave2d_notifications_search',
    statements: WAVE2D_NOTIFICATIONS_SEARCH_STATEMENTS,
  },
  {
    id: '0006_phase3_sync_engine',
    statements: PHASE3_SYNC_ENGINE_STATEMENTS,
  },
];

export async function runMysqlMigrations(
  executor: MysqlExecutor,
  options: { migrations?: readonly MysqlMigration[]; clock?: ClockPort } = {},
): Promise<string[]> {
  const migrations = options.migrations ?? MYSQL_MIGRATIONS;
  const clock = options.clock ?? { now: () => new Date() };

  await executor.execute(
    `CREATE TABLE IF NOT EXISTS \`schema_migrations\` (
      \`id\` VARCHAR(191) NOT NULL,
      \`appliedAt\` VARCHAR(30) NOT NULL,
      PRIMARY KEY (\`id\`)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,
  );

  const existingRows = await executor.query<{ id: string }>(
    'SELECT `id` FROM `schema_migrations`',
  );
  const appliedIds = new Set(existingRows.map((row) => row.id));
  const newlyApplied: string[] = [];

  // Note: MySQL DDL causes implicit commits; statements are written idempotently.
  for (const migration of migrations) {
    if (appliedIds.has(migration.id)) {
      continue;
    }
    for (const statement of migration.statements) {
      await executor.execute(statement);
    }
    await executor.execute(
      'INSERT INTO `schema_migrations` (`id`, `appliedAt`) VALUES (?, ?)',
      [migration.id, clock.now().toISOString()],
    );
    newlyApplied.push(migration.id);
  }

  return newlyApplied;
}
