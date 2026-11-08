-- Migration: Add AssessmentRecord module for Stage 3.2
-- Strictly additive migration with safe schema additions.

-- 1. Create assessment_record table
CREATE TABLE IF NOT EXISTS `assessment_record` (
    `id` VARCHAR(191) NOT NULL,
    `signalId` VARCHAR(191) NOT NULL,
    `studentId` INTEGER NOT NULL,
    `assessorId` INTEGER NOT NULL,
    `assessmentType` VARCHAR(191) NOT NULL,
    `assessmentDate` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `riskLevel` INTEGER NOT NULL DEFAULT 0,
    `riskFactors` LONGTEXT NULL,
    `protectiveFactors` LONGTEXT NULL,
    `interviewSummary` LONGTEXT NULL,
    `professionalJudgment` LONGTEXT NULL,
    `recommendations` LONGTEXT NULL,
    `decision` VARCHAR(191) NOT NULL DEFAULT 'NEED_MORE_INFO',
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),

    INDEX `assessment_record_signalId_idx`(`signalId`),
    INDEX `assessment_record_studentId_idx`(`studentId`),
    INDEX `assessment_record_assessorId_idx`(`assessorId`),
    INDEX `assessment_record_decision_idx`(`decision`),
    INDEX `assessment_record_createdAt_idx`(`createdAt`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- 2. Foreign Key Constraints with ON DELETE RESTRICT ON UPDATE CASCADE
ALTER TABLE `assessment_record` ADD CONSTRAINT `assessment_record_signalId_fkey` FOREIGN KEY (`signalId`) REFERENCES `risk_signal`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE `assessment_record` ADD CONSTRAINT `assessment_record_studentId_fkey` FOREIGN KEY (`studentId`) REFERENCES `student`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE `assessment_record` ADD CONSTRAINT `assessment_record_assessorId_fkey` FOREIGN KEY (`assessorId`) REFERENCES `user`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;
