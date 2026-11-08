-- Migration: Add RiskLevelHistory module for Stage 3.3
-- Strictly additive migration with safe schema additions.

-- 1. Create risk_level_history table
CREATE TABLE IF NOT EXISTS `risk_level_history` (
    `id` VARCHAR(191) NOT NULL,
    `studentId` INTEGER NOT NULL,
    `fromLevel` INTEGER NOT NULL,
    `toLevel` INTEGER NOT NULL,
    `oldLevel` INTEGER NULL,
    `newLevel` INTEGER NULL,
    `changeType` VARCHAR(191) NOT NULL,
    `reason` LONGTEXT NOT NULL,
    `changeReason` LONGTEXT NULL,
    `sourceType` VARCHAR(191) NOT NULL,
    `sourceId` VARCHAR(191) NULL,
    `operatorId` INTEGER NOT NULL,
    `approvedBy` INTEGER NULL,
    `effectiveDate` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `risk_level_history_studentId_idx`(`studentId`),
    INDEX `risk_level_history_operatorId_idx`(`operatorId`),
    INDEX `risk_level_history_createdAt_idx`(`createdAt`),
    INDEX `risk_level_history_toLevel_idx`(`toLevel`),
    INDEX `risk_level_history_changeType_idx`(`changeType`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- 2. Foreign Key Constraints with ON DELETE RESTRICT ON UPDATE CASCADE
ALTER TABLE `risk_level_history` ADD CONSTRAINT `risk_level_history_studentId_fkey` FOREIGN KEY (`studentId`) REFERENCES `student`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE `risk_level_history` ADD CONSTRAINT `risk_level_history_operatorId_fkey` FOREIGN KEY (`operatorId`) REFERENCES `user`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE `risk_level_history` ADD CONSTRAINT `risk_level_history_approvedBy_fkey` FOREIGN KEY (`approvedBy`) REFERENCES `user`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;
