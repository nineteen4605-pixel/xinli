-- Migration: repair_ai_analysis_audience_scope_v2
-- Strictly additive migration with safe schema additions.

CREATE INDEX `ai_analysis_student_scope_time_idx` ON `ai_analysis_record`(`studentId`, `analysisType`, `audienceScope`, `generatedAt`);
CREATE INDEX `ai_analysis_test_scope_time_idx` ON `ai_analysis_record`(`testResultId`, `analysisType`, `audienceScope`, `generatedAt`);
