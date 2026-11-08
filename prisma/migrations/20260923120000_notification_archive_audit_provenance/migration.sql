-- Migration: 20260923120000_notification_archive_audit_provenance
-- Strictly additive migration for Notification, ArchiveAccessRequest, TestResult provenance, and AuditLog expansion

-- 1. Create notification table
CREATE TABLE IF NOT EXISTS `notification` (
    `id` VARCHAR(191) NOT NULL,
    `recipientUserId` INTEGER NOT NULL,
    `actorUserId` INTEGER NULL,
    `studentId` INTEGER NULL,
    `type` VARCHAR(191) NOT NULL,
    `title` VARCHAR(191) NOT NULL,
    `body` VARCHAR(191) NOT NULL,
    `relatedType` VARCHAR(191) NULL,
    `relatedId` VARCHAR(191) NULL,
    `actionPath` VARCHAR(191) NULL,
    `dedupeKey` VARCHAR(191) NULL,
    `isRead` BOOLEAN NOT NULL DEFAULT false,
    `readAt` DATETIME(3) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    UNIQUE INDEX `notification_dedupeKey_key`(`dedupeKey`),
    INDEX `notification_recipient_isRead_created_idx`(`recipientUserId`, `isRead`, `createdAt`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- 2. Create archive_access_request table
CREATE TABLE IF NOT EXISTS `archive_access_request` (
    `id` VARCHAR(191) NOT NULL,
    `studentId` INTEGER NOT NULL,
    `applicantId` INTEGER NOT NULL,
    `applicantNameSnapshot` VARCHAR(191) NOT NULL,
    `applicantRoleSnapshot` VARCHAR(191) NOT NULL,
    `reason` TEXT NOT NULL,
    `status` VARCHAR(191) NOT NULL DEFAULT 'PENDING_PSYCHOLOGY',
    `psychologyReviewerId` INTEGER NULL,
    `psychologyReviewerNameSnapshot` VARCHAR(191) NULL,
    `psychologyReviewNotes` TEXT NULL,
    `psychologyReviewedAt` DATETIME(3) NULL,
    `adminReviewerId` INTEGER NULL,
    `adminReviewerNameSnapshot` VARCHAR(191) NULL,
    `adminReviewNotes` TEXT NULL,
    `adminReviewedAt` DATETIME(3) NULL,
    `approvedAt` DATETIME(3) NULL,
    `expiresAt` DATETIME(3) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    INDEX `archive_req_student_status_idx`(`studentId`, `status`),
    INDEX `archive_req_applicant_status_idx`(`applicantId`, `status`),
    INDEX `archive_req_status_created_idx`(`status`, `createdAt`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- 3. Extend test_result with provenance fields
ALTER TABLE `test_result` ADD COLUMN `createdById` INTEGER NULL;
ALTER TABLE `test_result` ADD COLUMN `createdByNameSnapshot` VARCHAR(191) NULL;
ALTER TABLE `test_result` ADD COLUMN `createdByRoleSnapshot` VARCHAR(191) NULL;
ALTER TABLE `test_result` ADD COLUMN `sourceChannel` VARCHAR(191) NULL;

CREATE INDEX `test_result_createdById_idx` ON `test_result`(`createdById`);
CREATE INDEX `test_result_sourceChannel_idx` ON `test_result`(`sourceChannel`);

-- 4. Extend audit_log with structured traceability fields
ALTER TABLE `audit_log` ADD COLUMN `actorNameSnapshot` VARCHAR(191) NULL;
ALTER TABLE `audit_log` ADD COLUMN `actorRoleSnapshot` VARCHAR(191) NULL;
ALTER TABLE `audit_log` ADD COLUMN `httpMethod` VARCHAR(191) NULL;
ALTER TABLE `audit_log` ADD COLUMN `requestPath` VARCHAR(191) NULL;
ALTER TABLE `audit_log` ADD COLUMN `requestId` VARCHAR(191) NULL;
ALTER TABLE `audit_log` ADD COLUMN `statusCode` INTEGER NULL;
ALTER TABLE `audit_log` ADD COLUMN `success` BOOLEAN NOT NULL DEFAULT true;
ALTER TABLE `audit_log` ADD COLUMN `userAgent` TEXT NULL;
ALTER TABLE `audit_log` ADD COLUMN `studentId` INTEGER NULL;

CREATE INDEX `audit_log_timestamp_idx` ON `audit_log`(`timestamp`);
CREATE INDEX `audit_log_user_timestamp_idx` ON `audit_log`(`userId`, `timestamp`);
CREATE INDEX `audit_log_action_timestamp_idx` ON `audit_log`(`action`, `timestamp`);
CREATE INDEX `audit_log_target_idx` ON `audit_log`(`targetType`, `targetId`);
CREATE INDEX `audit_log_student_timestamp_idx` ON `audit_log`(`studentId`, `timestamp`);
CREATE INDEX `audit_log_requestId_idx` ON `audit_log`(`requestId`);

-- 5. Foreign Keys
ALTER TABLE `notification` ADD CONSTRAINT `notification_recipientUserId_fkey` FOREIGN KEY (`recipientUserId`) REFERENCES `user`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE `notification` ADD CONSTRAINT `notification_actorUserId_fkey` FOREIGN KEY (`actorUserId`) REFERENCES `user`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE `notification` ADD CONSTRAINT `notification_studentId_fkey` FOREIGN KEY (`studentId`) REFERENCES `student`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE `archive_access_request` ADD CONSTRAINT `archive_access_req_student_fkey` FOREIGN KEY (`studentId`) REFERENCES `student`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE `archive_access_request` ADD CONSTRAINT `archive_access_req_applicant_fkey` FOREIGN KEY (`applicantId`) REFERENCES `user`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE `archive_access_request` ADD CONSTRAINT `archive_access_req_psychology_fkey` FOREIGN KEY (`psychologyReviewerId`) REFERENCES `user`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE `archive_access_request` ADD CONSTRAINT `archive_access_req_admin_fkey` FOREIGN KEY (`adminReviewerId`) REFERENCES `user`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE `test_result` ADD CONSTRAINT `test_result_createdById_fkey` FOREIGN KEY (`createdById`) REFERENCES `user`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;
