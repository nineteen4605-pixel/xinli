import core from './warningLevelsCore.cjs';

export type WarningLevel = 0 | 1 | 2 | 3 | 4;

export interface WarningLevelConfig {
  code: WarningLevel;
  name: string;
  shortName: string;
  severity: number;
  color: string;
  badgeColor: string;
  description: string;
}

export const WARNING_LEVELS: Record<WarningLevel, WarningLevelConfig> = core.WARNING_LEVELS as Record<WarningLevel, WarningLevelConfig>;

/**
 * 统一风险等级严重程度比较函数 (1级 > 2级 > 3级 > 4级 > 0级)
 * @returns 当 a 的风险高于 b 时返回 true
 */
export const isHigherRisk: (a: number | undefined | null, b: number | undefined | null) => boolean = core.isHigherRisk;

/**
 * 获取风险等级配置，兜底为 0 级正常
 */
export const getWarningLevelConfig = (level: number | undefined | null): WarningLevelConfig => {
  return core.getWarningLevelConfig(level) as WarningLevelConfig;
};

export type RiskLevelChangeType = 'INITIAL' | 'UPGRADE' | 'DOWNGRADE' | 'RESTORE';

/**
 * 核心业务语义：推导风险预警等级调整方向
 * 0 = 无预警
 * 1 = 最高风险 (危机级)
 * 2 = 次高 (重点预警)
 * 3 = 中低 (关注)
 * 4 = 最低非零风险 (重点关怀)
 */
export const deriveRiskLevelChange: (fromLevel: number, toLevel: number) => RiskLevelChangeType = core.deriveRiskLevelChange;



