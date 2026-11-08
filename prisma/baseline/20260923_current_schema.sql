-- CreateTable
CREATE TABLE `user` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `username` VARCHAR(191) NOT NULL,
    `password` VARCHAR(191) NOT NULL,
    `name` VARCHAR(191) NOT NULL,
    `role` VARCHAR(191) NOT NULL,
    `avatar` LONGTEXT NULL,
    `grade` VARCHAR(191) NULL,
    `class` VARCHAR(191) NULL,
    `isLocked` BOOLEAN NOT NULL DEFAULT false,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,
    `isDeleted` BOOLEAN NOT NULL DEFAULT false,

    UNIQUE INDEX `user_username_key`(`username`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `grade` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `name` VARCHAR(191) NOT NULL,
    `year` INTEGER NULL,
    `campus` VARCHAR(191) NOT NULL DEFAULT '普高',
    `isGraduated` BOOLEAN NOT NULL DEFAULT false,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,
    `isDeleted` BOOLEAN NOT NULL DEFAULT false,

    UNIQUE INDEX `grade_name_key`(`name`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `class` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `name` VARCHAR(191) NOT NULL,
    `code` VARCHAR(191) NULL,
    `gradeId` INTEGER NOT NULL,
    `campus` VARCHAR(191) NOT NULL DEFAULT '普高',
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,
    `isDeleted` BOOLEAN NOT NULL DEFAULT false,

    UNIQUE INDEX `class_gradeId_name_key`(`gradeId`, `name`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `custom_grade` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `name` VARCHAR(191) NOT NULL,
    `campus` VARCHAR(191) NOT NULL DEFAULT '普高',
    `isGraduated` BOOLEAN NOT NULL DEFAULT false,

    UNIQUE INDEX `custom_grade_name_key`(`name`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `custom_class` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `name` VARCHAR(191) NOT NULL,
    `grade` VARCHAR(191) NOT NULL,
    `campus` VARCHAR(191) NOT NULL DEFAULT '普高',

    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `student` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `studentNumber` VARCHAR(191) NOT NULL,
    `name` VARCHAR(191) NOT NULL,
    `gender` VARCHAR(191) NOT NULL,
    `grade` VARCHAR(191) NOT NULL,
    `class` VARCHAR(191) NOT NULL,
    `photoUrl` LONGTEXT NULL,
    `avatar` LONGTEXT NULL,
    `campus` VARCHAR(191) NOT NULL DEFAULT '普高',
    `warningLevel` INTEGER NOT NULL DEFAULT 0,
    `riskFactors` LONGTEXT NULL,
    `idCard` VARCHAR(191) NULL,
    `birthDate` VARCHAR(191) NULL,
    `ethnicity` VARCHAR(191) NULL,
    `guardianName` VARCHAR(191) NULL,
    `guardianRelation` VARCHAR(191) NULL,
    `guardianAge` VARCHAR(191) NULL,
    `guardianJob` LONGTEXT NULL,
    `guardianPhone` VARCHAR(191) NULL,
    `homeAddress` LONGTEXT NULL,
    `commuteType` VARCHAR(191) NULL,
    `hasLeave` BOOLEAN NOT NULL DEFAULT false,
    `leaveReason` LONGTEXT NULL,
    `transferHistory` LONGTEXT NULL,
    `familyInfo` LONGTEXT NULL,
    `healthInfo` LONGTEXT NULL,
    `evaluations` LONGTEXT NULL,
    `headTeacher` VARCHAR(191) NULL,
    `lifeTeacher` VARCHAR(191) NULL,
    `issueSummary` LONGTEXT NULL,
    `suicideRisk` LONGTEXT NULL,
    `supportMembers` LONGTEXT NULL,
    `familyMembers` LONGTEXT NULL,
    `parentsMarriage` LONGTEXT NULL,
    `isOnlyChild` BOOLEAN NULL,
    `livingCondition` LONGTEXT NULL,
    `medicalHistory` LONGTEXT NULL,
    `psychiatricHistory` LONGTEXT NULL,
    `familyPsychiatricHistory` LONGTEXT NULL,
    `lifeEvents` LONGTEXT NULL,
    `overallImpression` LONGTEXT NULL,
    `schoolPerformance` LONGTEXT NULL,
    `crisisPerformance` LONGTEXT NULL,
    `psychologicalTests` LONGTEXT NULL,
    `medicalTreatment` LONGTEXT NULL,
    `observationLogs` LONGTEXT NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,
    `isDeleted` BOOLEAN NOT NULL DEFAULT false,

    UNIQUE INDEX `student_studentNumber_key`(`studentNumber`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `consultation` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `studentId` INTEGER NOT NULL,
    `teacherId` INTEGER NOT NULL,
    `gradeId` INTEGER NULL,
    `date` DATETIME(3) NOT NULL,
    `type` VARCHAR(191) NOT NULL,
    `duration` INTEGER NULL,
    `count` INTEGER NULL,
    `topic` TEXT NOT NULL,
    `content` LONGTEXT NOT NULL,
    `behavior` TEXT NULL,
    `assessment` TEXT NULL,
    `intervention` TEXT NULL,
    `suggestion` TEXT NULL,
    `teacherSuggestion` TEXT NULL,
    `parentSuggestion` TEXT NULL,
    `crisisRisk` TEXT NULL,
    `recordType` VARCHAR(191) NOT NULL DEFAULT 'counseling',
    `category` VARCHAR(191) NULL,
    `moodScore` INTEGER NULL,
    `moodEmoji` VARCHAR(191) NULL,
    `isSharedWithHeadTeacher` BOOLEAN NOT NULL DEFAULT false,
    `isSharedWithGradeManager` BOOLEAN NOT NULL DEFAULT false,
    `isSharedWithForm` BOOLEAN NOT NULL DEFAULT false,
    `lastModifiedById` INTEGER NULL,
    `lastModifiedByName` VARCHAR(191) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,
    `isDeleted` BOOLEAN NOT NULL DEFAULT false,

    INDEX `consultation_lastModifiedById_idx`(`lastModifiedById`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `tracking` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `studentId` INTEGER NOT NULL,
    `date` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `type` VARCHAR(191) NOT NULL DEFAULT '家访记录',
    `title` VARCHAR(191) NULL,
    `content` LONGTEXT NULL,
    `description` TEXT NULL,
    `recorder` VARCHAR(191) NULL,
    `notes` TEXT NULL,
    `status` VARCHAR(191) NULL DEFAULT '跟进中',
    `plan` TEXT NULL,
    `riskLevel` VARCHAR(191) NULL,
    `attachments` LONGTEXT NULL,
    `uploaderId` INTEGER NULL DEFAULT 1,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,
    `isDeleted` BOOLEAN NOT NULL DEFAULT false,

    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `incident` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `studentId` INTEGER NOT NULL,
    `date` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `type` VARCHAR(191) NOT NULL DEFAULT '危机/突发事件',
    `location` VARCHAR(191) NOT NULL DEFAULT '校内',
    `description` TEXT NOT NULL,
    `process` LONGTEXT NOT NULL,
    `result` LONGTEXT NOT NULL,
    `attachments` LONGTEXT NULL,
    `notifiedGrade` BOOLEAN NOT NULL DEFAULT false,
    `notifiedParent` BOOLEAN NOT NULL DEFAULT false,
    `warningLevel` INTEGER NOT NULL DEFAULT 1,
    `uploaderId` INTEGER NOT NULL DEFAULT 1,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,
    `isDeleted` BOOLEAN NOT NULL DEFAULT false,

    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `class_transfer_log` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `studentId` INTEGER NOT NULL,
    `fromGrade` VARCHAR(191) NOT NULL,
    `fromClass` VARCHAR(191) NOT NULL,
    `toGrade` VARCHAR(191) NOT NULL,
    `toClass` VARCHAR(191) NOT NULL,
    `reason` TEXT NOT NULL,
    `operatorId` INTEGER NOT NULL DEFAULT 1,
    `operatorName` VARCHAR(191) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `test_result` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `studentId` INTEGER NOT NULL,
    `testName` VARCHAR(191) NOT NULL,
    `scaleId` VARCHAR(191) NULL,
    `score` DOUBLE NOT NULL DEFAULT 0,
    `suggestion` TEXT NOT NULL,
    `answers` LONGTEXT NULL,
    `detailReport` LONGTEXT NULL,
    `scores` TEXT NULL,
    `dimensions` LONGTEXT NULL,
    `rawAnswers` LONGTEXT NULL,
    `evaluationLevel` VARCHAR(191) NULL,
    `alertScore` INTEGER NULL DEFAULT 0,
    `attachments` LONGTEXT NULL,
    `date` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NULL,
    `isDeleted` BOOLEAN NOT NULL DEFAULT false,
    `createdById` INTEGER NULL,
    `createdByNameSnapshot` VARCHAR(191) NULL,
    `createdByRoleSnapshot` VARCHAR(191) NULL,
    `sourceChannel` VARCHAR(191) NULL,

    INDEX `test_result_createdById_idx`(`createdById`),
    INDEX `test_result_sourceChannel_idx`(`sourceChannel`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `assessment_result` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `studentId` INTEGER NOT NULL,
    `testName` VARCHAR(191) NOT NULL,
    `scaleId` VARCHAR(191) NULL,
    `score` DOUBLE NOT NULL DEFAULT 0,
    `suggestion` TEXT NOT NULL,
    `answers` LONGTEXT NULL,
    `detailReport` LONGTEXT NULL,
    `scores` TEXT NULL,
    `dimensions` LONGTEXT NULL,
    `rawAnswers` LONGTEXT NULL,
    `evaluationLevel` VARCHAR(191) NULL,
    `alertScore` INTEGER NULL DEFAULT 0,
    `attachments` LONGTEXT NULL,
    `date` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NULL,
    `isDeleted` BOOLEAN NOT NULL DEFAULT false,

    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `audit_log` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `userId` INTEGER NULL,
    `action` VARCHAR(191) NOT NULL,
    `targetType` VARCHAR(191) NOT NULL,
    `targetId` INTEGER NULL,
    `details` LONGTEXT NULL,
    `ipAddress` VARCHAR(191) NULL,
    `timestamp` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `actorNameSnapshot` VARCHAR(191) NULL,
    `actorRoleSnapshot` VARCHAR(191) NULL,
    `httpMethod` VARCHAR(191) NULL,
    `requestPath` VARCHAR(191) NULL,
    `requestId` VARCHAR(191) NULL,
    `statusCode` INTEGER NULL,
    `success` BOOLEAN NOT NULL DEFAULT true,
    `userAgent` TEXT NULL,
    `studentId` INTEGER NULL,

    INDEX `audit_log_timestamp_idx`(`timestamp`),
    INDEX `audit_log_userId_timestamp_idx`(`userId`, `timestamp`),
    INDEX `audit_log_action_timestamp_idx`(`action`, `timestamp`),
    INDEX `audit_log_targetType_targetId_idx`(`targetType`, `targetId`),
    INDEX `audit_log_studentId_timestamp_idx`(`studentId`, `timestamp`),
    INDEX `audit_log_requestId_idx`(`requestId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `appointment` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `studentId` INTEGER NULL,
    `studentName` VARCHAR(191) NULL,
    `studentGrade` VARCHAR(191) NULL,
    `studentClass` VARCHAR(191) NULL,
    `applicantId` INTEGER NOT NULL,
    `applicantName` VARCHAR(191) NULL,
    `applicantRole` VARCHAR(191) NULL,
    `teacherId` INTEGER NULL,
    `date` VARCHAR(191) NOT NULL,
    `timeSlot` VARCHAR(191) NOT NULL,
    `type` VARCHAR(191) NOT NULL,
    `isEmergency` BOOLEAN NOT NULL DEFAULT false,
    `status` VARCHAR(191) NOT NULL DEFAULT 'confirmed',
    `notes` TEXT NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,
    `isDeleted` BOOLEAN NOT NULL DEFAULT false,

    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `risk_case` (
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
    `updatedAt` DATETIME(3) NOT NULL,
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

-- CreateTable
CREATE TABLE `intervention_task` (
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
    `updatedAt` DATETIME(3) NOT NULL,
    `isDeleted` BOOLEAN NOT NULL DEFAULT false,

    INDEX `intervention_task_caseId_idx`(`caseId`),
    INDEX `intervention_task_studentId_idx`(`studentId`),
    INDEX `intervention_task_assigneeId_idx`(`assigneeId`),
    INDEX `intervention_task_status_idx`(`status`),
    INDEX `intervention_task_dueDate_idx`(`dueDate`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `case_log` (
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

-- CreateTable
CREATE TABLE `risk_signal` (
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
    `updatedAt` DATETIME(3) NOT NULL,

    UNIQUE INDEX `risk_signal_signalNo_key`(`signalNo`),
    INDEX `risk_signal_studentId_idx`(`studentId`),
    INDEX `risk_signal_status_idx`(`status`),
    INDEX `risk_signal_warningLevel_idx`(`warningLevel`),
    INDEX `risk_signal_priority_idx`(`priority`),
    INDEX `risk_signal_createdAt_idx`(`createdAt`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `assessment_record` (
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
    `updatedAt` DATETIME(3) NOT NULL,

    INDEX `assessment_record_signalId_idx`(`signalId`),
    INDEX `assessment_record_studentId_idx`(`studentId`),
    INDEX `assessment_record_assessorId_idx`(`assessorId`),
    INDEX `assessment_record_decision_idx`(`decision`),
    INDEX `assessment_record_createdAt_idx`(`createdAt`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `risk_level_history` (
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

-- CreateTable
CREATE TABLE `ai_config` (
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
CREATE TABLE `observation_record` (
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
CREATE TABLE `observation_follow_up` (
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
CREATE TABLE `ai_analysis_record` (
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

    INDEX `ai_analysis_student_scope_time_idx`(`studentId`, `analysisType`, `audienceScope`, `generatedAt`),
    INDEX `ai_analysis_test_scope_time_idx`(`testResultId`, `analysisType`, `audienceScope`, `generatedAt`),
    INDEX `ai_analysis_record_sourceFingerprint_idx`(`sourceFingerprint`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `notification` (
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
    INDEX `notification_recipientUserId_isRead_createdAt_idx`(`recipientUserId`, `isRead`, `createdAt`),
    INDEX `notification_dedupeKey_idx`(`dedupeKey`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `archive_access_request` (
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

    INDEX `archive_access_request_studentId_status_idx`(`studentId`, `status`),
    INDEX `archive_access_request_applicantId_status_idx`(`applicantId`, `status`),
    INDEX `archive_access_request_status_createdAt_idx`(`status`, `createdAt`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- AddForeignKey
ALTER TABLE `class` ADD CONSTRAINT `class_gradeId_fkey` FOREIGN KEY (`gradeId`) REFERENCES `grade`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `consultation` ADD CONSTRAINT `consultation_studentId_fkey` FOREIGN KEY (`studentId`) REFERENCES `student`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `consultation` ADD CONSTRAINT `consultation_gradeId_fkey` FOREIGN KEY (`gradeId`) REFERENCES `grade`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `consultation` ADD CONSTRAINT `consultation_lastModifiedById_fkey` FOREIGN KEY (`lastModifiedById`) REFERENCES `user`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `tracking` ADD CONSTRAINT `tracking_studentId_fkey` FOREIGN KEY (`studentId`) REFERENCES `student`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `incident` ADD CONSTRAINT `incident_studentId_fkey` FOREIGN KEY (`studentId`) REFERENCES `student`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `class_transfer_log` ADD CONSTRAINT `class_transfer_log_studentId_fkey` FOREIGN KEY (`studentId`) REFERENCES `student`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `test_result` ADD CONSTRAINT `test_result_studentId_fkey` FOREIGN KEY (`studentId`) REFERENCES `student`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `test_result` ADD CONSTRAINT `test_result_createdById_fkey` FOREIGN KEY (`createdById`) REFERENCES `user`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `assessment_result` ADD CONSTRAINT `assessment_result_studentId_fkey` FOREIGN KEY (`studentId`) REFERENCES `student`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `audit_log` ADD CONSTRAINT `audit_log_userId_fkey` FOREIGN KEY (`userId`) REFERENCES `user`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `risk_case` ADD CONSTRAINT `risk_case_studentId_fkey` FOREIGN KEY (`studentId`) REFERENCES `student`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `risk_case` ADD CONSTRAINT `risk_case_responsibleUserId_fkey` FOREIGN KEY (`responsibleUserId`) REFERENCES `user`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `intervention_task` ADD CONSTRAINT `intervention_task_caseId_fkey` FOREIGN KEY (`caseId`) REFERENCES `risk_case`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `intervention_task` ADD CONSTRAINT `intervention_task_studentId_fkey` FOREIGN KEY (`studentId`) REFERENCES `student`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `intervention_task` ADD CONSTRAINT `intervention_task_assigneeId_fkey` FOREIGN KEY (`assigneeId`) REFERENCES `user`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `case_log` ADD CONSTRAINT `case_log_caseId_fkey` FOREIGN KEY (`caseId`) REFERENCES `risk_case`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `case_log` ADD CONSTRAINT `case_log_studentId_fkey` FOREIGN KEY (`studentId`) REFERENCES `student`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `case_log` ADD CONSTRAINT `case_log_operatorId_fkey` FOREIGN KEY (`operatorId`) REFERENCES `user`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `risk_signal` ADD CONSTRAINT `risk_signal_studentId_fkey` FOREIGN KEY (`studentId`) REFERENCES `student`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `assessment_record` ADD CONSTRAINT `assessment_record_signalId_fkey` FOREIGN KEY (`signalId`) REFERENCES `risk_signal`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `assessment_record` ADD CONSTRAINT `assessment_record_studentId_fkey` FOREIGN KEY (`studentId`) REFERENCES `student`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `assessment_record` ADD CONSTRAINT `assessment_record_assessorId_fkey` FOREIGN KEY (`assessorId`) REFERENCES `user`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `risk_level_history` ADD CONSTRAINT `risk_level_history_studentId_fkey` FOREIGN KEY (`studentId`) REFERENCES `student`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `risk_level_history` ADD CONSTRAINT `risk_level_history_operatorId_fkey` FOREIGN KEY (`operatorId`) REFERENCES `user`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `risk_level_history` ADD CONSTRAINT `risk_level_history_approvedBy_fkey` FOREIGN KEY (`approvedBy`) REFERENCES `user`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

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

-- AddForeignKey
ALTER TABLE `notification` ADD CONSTRAINT `notification_recipientUserId_fkey` FOREIGN KEY (`recipientUserId`) REFERENCES `user`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `notification` ADD CONSTRAINT `notification_actorUserId_fkey` FOREIGN KEY (`actorUserId`) REFERENCES `user`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `notification` ADD CONSTRAINT `notification_studentId_fkey` FOREIGN KEY (`studentId`) REFERENCES `student`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `archive_access_request` ADD CONSTRAINT `archive_access_request_studentId_fkey` FOREIGN KEY (`studentId`) REFERENCES `student`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `archive_access_request` ADD CONSTRAINT `archive_access_request_applicantId_fkey` FOREIGN KEY (`applicantId`) REFERENCES `user`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `archive_access_request` ADD CONSTRAINT `archive_access_request_psychologyReviewerId_fkey` FOREIGN KEY (`psychologyReviewerId`) REFERENCES `user`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `archive_access_request` ADD CONSTRAINT `archive_access_request_adminReviewerId_fkey` FOREIGN KEY (`adminReviewerId`) REFERENCES `user`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

