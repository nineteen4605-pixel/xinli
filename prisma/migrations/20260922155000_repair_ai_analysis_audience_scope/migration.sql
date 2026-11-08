-- Migration: repair_ai_analysis_audience_scope
-- Strictly additive migration with safe schema additions.

ALTER TABLE `ai_analysis_record` ADD COLUMN `audienceScope` VARCHAR(191) NOT NULL;
