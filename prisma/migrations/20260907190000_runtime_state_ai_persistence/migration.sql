-- CreateTable
CREATE TABLE IF NOT EXISTS `ai_config` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `configKey` VARCHAR(191) NOT NULL DEFAULT 'default',
    `provider` VARCHAR(191) NOT NULL,
    `baseUrl` VARCHAR(191) NOT NULL,
    `selectedModel` VARCHAR(191) NOT NULL,
    `systemPrompt` LONGTEXT NOT NULL,
    `apiKeyCiphertext` LONGTEXT NOT NULL,
    `apiKeyIv` VARCHAR(191) NOT NULL,
    `apiKeyAuthTag` VARCHAR(191) NOT NULL,
    `updatedById` INTEGER NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    UNIQUE INDEX `ai_config_configKey_key`(`configKey`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE IF NOT EXISTS `observation_record` (
    `id` VARCHAR(191) NOT NULL,
    `legacyId` VARCHAR(191) NULL,
    `studentId` INTEGER NULL,
    `studentNameSnapshot` VARCHAR(191) NULL,
    `gradeSnapshot` VARCHAR(191) NULL,
    `classNameSnapshot` VARCHAR(191) NULL,
    `reporterId` INTEGER NULL,
    `reporterNameSnapshot` VARCHAR(191) NULL,
    `tagsJson` LONGTEXT NOT NULL,
    `remark` LONGTEXT NULL,
    `status` VARCHAR(191) NULL,
    `reportedAt` DATETIME(3) NOT NULL,
    `isAnonymous` BOOLEAN NOT NULL DEFAULT false,
    `sourceType` VARCHAR(191) NOT NULL DEFAULT 'QUICK_REPORT',
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,
    `isDeleted` BOOLEAN NOT NULL DEFAULT false,

    UNIQUE INDEX `observation_record_legacyId_key`(`legacyId`),
    INDEX `observation_record_studentId_reportedAt_idx`(`studentId`, `reportedAt`),
    INDEX `observation_record_reporterId_reportedAt_idx`(`reporterId`, `reportedAt`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE IF NOT EXISTS `observation_follow_up` (
    `id` VARCHAR(191) NOT NULL,
    `legacyId` VARCHAR(191) NULL,
    `observationId` VARCHAR(191) NOT NULL,
    `authorId` INTEGER NULL,
    `authorNameSnapshot` VARCHAR(191) NULL,
    `content` LONGTEXT NOT NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    UNIQUE INDEX `observation_follow_up_legacyId_key`(`legacyId`),
    INDEX `observation_follow_up_observationId_createdAt_idx`(`observationId`, `createdAt`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE IF NOT EXISTS `ai_analysis_record` (
    `id` VARCHAR(191) NOT NULL,
    `studentId` INTEGER NOT NULL,
    `analysisType` VARCHAR(191) NOT NULL,
    `audienceScope` VARCHAR(191) NOT NULL,
    `testResultId` INTEGER NULL,
    `sourceFingerprint` VARCHAR(64) NOT NULL,
    `reportJson` LONGTEXT NOT NULL,
    `provider` VARCHAR(191) NOT NULL,
    `model` VARCHAR(191) NOT NULL,
    `promptVersion` VARCHAR(191) NOT NULL,
    `gatewayVersion` VARCHAR(191) NOT NULL,
    `generatedById` INTEGER NULL,
    `generatedAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `isDeleted` BOOLEAN NOT NULL DEFAULT false,

    INDEX `ai_analysis_record_studentId_analysisType_audienceScope_generatedAt_idx`(`studentId`, `analysisType`, `audienceScope`, `generatedAt`),
    INDEX `ai_analysis_record_testResultId_analysisType_audienceScope_generatedAt_idx`(`testResultId`, `analysisType`, `audienceScope`, `generatedAt`),
    INDEX `ai_analysis_record_sourceFingerprint_idx`(`sourceFingerprint`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- AddForeignKey
ALTER TABLE `ai_config` ADD CONSTRAINT `ai_config_updatedById_fkey` FOREIGN KEY (`updatedById`) REFERENCES `user`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `observation_record` ADD CONSTRAINT `observation_record_studentId_fkey` FOREIGN KEY (`studentId`) REFERENCES `student`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `observation_record` ADD CONSTRAINT `observation_record_reporterId_fkey` FOREIGN KEY (`reporterId`) REFERENCES `user`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `observation_follow_up` ADD CONSTRAINT `observation_follow_up_observationId_fkey` FOREIGN KEY (`observationId`) REFERENCES `observation_record`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `observation_follow_up` ADD CONSTRAINT `observation_follow_up_authorId_fkey` FOREIGN KEY (`authorId`) REFERENCES `user`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `ai_analysis_record` ADD CONSTRAINT `ai_analysis_record_studentId_fkey` FOREIGN KEY (`studentId`) REFERENCES `student`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `ai_analysis_record` ADD CONSTRAINT `ai_analysis_record_testResultId_fkey` FOREIGN KEY (`testResultId`) REFERENCES `test_result`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `ai_analysis_record` ADD CONSTRAINT `ai_analysis_record_generatedById_fkey` FOREIGN KEY (`generatedById`) REFERENCES `user`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;
