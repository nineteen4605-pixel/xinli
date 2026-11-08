-- Migration: Add risk_signal module for Stage 3.1
-- Strictly additive migration with safe schema additions.

-- 1. Create risk_signal table
CREATE TABLE IF NOT EXISTS `risk_signal` (
    `id` VARCHAR(191) NOT NULL,
    `signalNo` VARCHAR(191) NOT NULL,
    `studentId` INTEGER NOT NULL,
    `sourceType` VARCHAR(191) NOT NULL,
    `sourceId` VARCHAR(191) NULL,
    `title` VARCHAR(191) NOT NULL,
    `riskDescription` LONGTEXT NOT NULL,
    `warningLevel` INTEGER NOT NULL DEFAULT 0,
    `status` VARCHAR(191) NOT NULL DEFAULT 'PENDING',
    `priority` VARCHAR(191) NOT NULL DEFAULT 'MEDIUM',
    `createdBy` VARCHAR(191) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),

    UNIQUE INDEX `risk_signal_signalNo_key`(`signalNo`),
    INDEX `risk_signal_studentId_idx`(`studentId`),
    INDEX `risk_signal_status_idx`(`status`),
    INDEX `risk_signal_warningLevel_idx`(`warningLevel`),
    INDEX `risk_signal_priority_idx`(`priority`),
    INDEX `risk_signal_createdAt_idx`(`createdAt`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- 2. Foreign Key Constraint: RiskSignal.studentId -> student.id
ALTER TABLE `risk_signal` ADD CONSTRAINT `risk_signal_studentId_fkey` FOREIGN KEY (`studentId`) REFERENCES `student`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;
