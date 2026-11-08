-- Migration: Add RiskCase, InterventionTask, and CaseLog tables for MySQL production
-- This is a strictly additive migration. It does NOT drop, alter, or recreate any existing tables.

-- 1. Create risk_case table
CREATE TABLE IF NOT EXISTS `risk_case` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `caseNo` VARCHAR(191) NOT NULL,
    `studentId` INTEGER NOT NULL,
    `title` VARCHAR(191) NOT NULL,
    `sourceType` VARCHAR(191) NOT NULL DEFAULT 'MANUAL',
    `sourceId` INTEGER NULL,
    `warningLevel` INTEGER NOT NULL DEFAULT 0,
    `status` VARCHAR(191) NOT NULL DEFAULT 'PENDING',
    `riskSummary` LONGTEXT NULL,
    `triggerReason` LONGTEXT NULL,
    `responsibleUserId` INTEGER NULL,
    `sharedWithHeadTeacher` BOOLEAN NOT NULL DEFAULT true,
    `headTeacherAdvice` TEXT NULL,
    `startDate` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `nextReviewDate` DATETIME(3) NULL,
    `closedDate` DATETIME(3) NULL,
    `closedReason` TEXT NULL,
    `createdBy` INTEGER NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
    `isDeleted` BOOLEAN NOT NULL DEFAULT false,

    UNIQUE INDEX `risk_case_caseNo_key`(`caseNo`),
    INDEX `risk_case_studentId_idx`(`studentId`),
    INDEX `risk_case_warningLevel_idx`(`warningLevel`),
    INDEX `risk_case_status_idx`(`status`),
    INDEX `risk_case_responsibleUserId_idx`(`responsibleUserId`),
    INDEX `risk_case_nextReviewDate_idx`(`nextReviewDate`),
    INDEX `risk_case_createdAt_idx`(`createdAt`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- 2. Create intervention_task table
CREATE TABLE IF NOT EXISTS `intervention_task` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `caseId` INTEGER NOT NULL,
    `studentId` INTEGER NOT NULL,
    `taskType` VARCHAR(191) NOT NULL DEFAULT 'HOMEROOM_OBSERVATION',
    `title` VARCHAR(191) NOT NULL,
    `description` TEXT NULL,
    `assigneeId` INTEGER NULL,
    `createdBy` INTEGER NULL,
    `status` VARCHAR(191) NOT NULL DEFAULT 'PENDING',
    `priority` VARCHAR(191) NOT NULL DEFAULT 'MEDIUM',
    `dueDate` DATETIME(3) NULL,
    `completedAt` DATETIME(3) NULL,
    `result` TEXT NULL,
    `completionNote` TEXT NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
    `isDeleted` BOOLEAN NOT NULL DEFAULT false,

    INDEX `intervention_task_caseId_idx`(`caseId`),
    INDEX `intervention_task_studentId_idx`(`studentId`),
    INDEX `intervention_task_assigneeId_idx`(`assigneeId`),
    INDEX `intervention_task_status_idx`(`status`),
    INDEX `intervention_task_dueDate_idx`(`dueDate`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- 3. Create case_log table
CREATE TABLE IF NOT EXISTS `case_log` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `caseId` INTEGER NOT NULL,
    `studentId` INTEGER NOT NULL,
    `operatorId` INTEGER NULL,
    `actionType` VARCHAR(191) NOT NULL,
    `content` TEXT NOT NULL,
    `oldStatus` VARCHAR(191) NULL,
    `newStatus` VARCHAR(191) NULL,
    `oldWarningLevel` INTEGER NULL,
    `newWarningLevel` INTEGER NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `case_log_caseId_idx`(`caseId`),
    INDEX `case_log_studentId_idx`(`studentId`),
    INDEX `case_log_operatorId_idx`(`operatorId`),
    INDEX `case_log_createdAt_idx`(`createdAt`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- 4. Foreign Key Constraints (with soft-delete protection: ON DELETE RESTRICT / SET NULL)
ALTER TABLE `risk_case` ADD CONSTRAINT `risk_case_studentId_fkey` FOREIGN KEY (`studentId`) REFERENCES `student`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE `risk_case` ADD CONSTRAINT `risk_case_responsibleUserId_fkey` FOREIGN KEY (`responsibleUserId`) REFERENCES `user`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE `intervention_task` ADD CONSTRAINT `intervention_task_caseId_fkey` FOREIGN KEY (`caseId`) REFERENCES `risk_case`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE `intervention_task` ADD CONSTRAINT `intervention_task_studentId_fkey` FOREIGN KEY (`studentId`) REFERENCES `student`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE `intervention_task` ADD CONSTRAINT `intervention_task_assigneeId_fkey` FOREIGN KEY (`assigneeId`) REFERENCES `user`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE `case_log` ADD CONSTRAINT `case_log_caseId_fkey` FOREIGN KEY (`caseId`) REFERENCES `risk_case`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE `case_log` ADD CONSTRAINT `case_log_studentId_fkey` FOREIGN KEY (`studentId`) REFERENCES `student`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE `case_log` ADD CONSTRAINT `case_log_operatorId_fkey` FOREIGN KEY (`operatorId`) REFERENCES `user`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;
