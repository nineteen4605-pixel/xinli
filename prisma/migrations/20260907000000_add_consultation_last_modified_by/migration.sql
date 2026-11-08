-- Add missing audit relation column for consultation
-- Strict additive migration only

ALTER TABLE `consultation`
ADD COLUMN `lastModifiedById` INTEGER NULL;

CREATE INDEX `consultation_lastModifiedById_idx`
ON `consultation`(`lastModifiedById`);

ALTER TABLE `consultation`
ADD CONSTRAINT `consultation_lastModifiedById_fkey`
FOREIGN KEY (`lastModifiedById`)
REFERENCES `user`(`id`)
ON DELETE SET NULL
ON UPDATE CASCADE;
