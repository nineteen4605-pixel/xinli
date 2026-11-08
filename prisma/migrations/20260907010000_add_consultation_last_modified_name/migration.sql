-- Add missing consultation modifier name field
-- Strict additive migration only

ALTER TABLE `consultation`
ADD COLUMN `lastModifiedByName` VARCHAR(191) NULL;
