/**
 * src/utils/warningLevelsCore.cjs
 * 
 * 风险预警等级核心推导与配置共享实现 (CommonJS)
 * 供 TypeScript 前后端与 Node.js 生产自检测试脚本直接共享引用，杜绝多套逻辑漂移。
 */

const WARNING_LEVELS = {
  0: {
    code: 0,
    name: '无预警',
    shortName: '正常',
    severity: 0,
    color: 'green',
    badgeColor: 'green',
    description: '常态健康，保持学期常态关怀'
  },
  1: {
    code: 1,
    name: '一级高危',
    shortName: '高危',
    severity: 4,
    color: 'red',
    badgeColor: 'red',
    description: '危机级/极高度危机风险，立即启动应急处置与家校医疗联动'
  },
  2: {
    code: 2,
    name: '二级重点预警',
    shortName: '重点预警',
    severity: 3,
    color: 'orange',
    badgeColor: 'orange',
    description: '二级重点预警，心理教师定点介入与每周固定辅导跟进'
  },
  3: {
    code: 3,
    name: '三级关注',
    shortName: '关注',
    severity: 2,
    color: 'gold',
    badgeColor: 'gold',
    description: '三级关注，轻度情绪波动或适应不良，双周谈心与动态观察'
  },
  4: {
    code: 4,
    name: '四级重点关怀',
    shortName: '重点关怀',
    severity: 1,
    color: 'blue',
    badgeColor: 'blue',
    description: '四级重点关怀，特殊背景或过往关注史，保持月度常态关怀观察'
  }
};

/**
 * 统一风险等级严重程度比较函数 (1级 > 2级 > 3级 > 4级 > 0级)
 * @param {number|null|undefined} a 
 * @param {number|null|undefined} b 
 * @returns {boolean} 当 a 的风险高于 b 时返回 true
 */
function isHigherRisk(a, b) {
  const getSeverity = (level) => {
    if (level === 1) return 4;
    if (level === 2) return 3;
    if (level === 3) return 2;
    if (level === 4) return 1;
    return 0;
  };
  return getSeverity(a) > getSeverity(b);
}

/**
 * 获取风险等级配置，兜底为 0 级正常
 * @param {number|string|null|undefined} level 
 */
function getWarningLevelConfig(level) {
  const num = typeof level === 'number' ? level : Number(level);
  if (num === 1 || num === 2 || num === 3 || num === 4) {
    return WARNING_LEVELS[num];
  }
  return WARNING_LEVELS[0];
}

/**
 * 核心业务语义：推导风险预警等级调整方向
 * 0 = 无预警
 * 1 = 最高风险 (危机级)
 * 2 = 次高 (重点预警)
 * 3 = 中低 (关注)
 * 4 = 最低非零风险 (重点关怀)
 * 
 * 规则：
 * - 0 -> 1/2/3/4: INITIAL (首次建档/初次纳管)
 * - 1/2/3/4 -> 0: RESTORE (危机解除/恢复常态)
 * - 非零等级之间：
 *   - 目标数字更小说明危险度提升 (例如 4->3, 3->2, 2->1, 4->1) => UPGRADE
 *   - 目标数字更大说明危险度下降 (例如 1->2, 2->3, 3->4, 1->4) => DOWNGRADE
 * 
 * @param {number|string} fromLevel 
 * @param {number|string} toLevel 
 * @returns {'INITIAL' | 'UPGRADE' | 'DOWNGRADE' | 'RESTORE'}
 */
function deriveRiskLevelChange(fromLevel, toLevel) {
  const from = Number(fromLevel);
  const to = Number(toLevel);

  if (isNaN(from) || isNaN(to) || from < 0 || from > 4 || to < 0 || to > 4) {
    throw new Error(`无效的风险等级数值：fromLevel=${fromLevel}, toLevel=${toLevel}，等级必须在 0 到 4 之间`);
  }

  if (from === to) {
    throw new Error(`目标等级(${to})与当前等级(${from})相同，无需调整`);
  }

  // 0 -> 1/2/3/4: INITIAL
  if (from === 0 && to > 0) {
    return 'INITIAL';
  }

  // 1/2/3/4 -> 0: RESTORE
  if (from > 0 && to === 0) {
    return 'RESTORE';
  }

  // 非零等级之间：
  if (to < from) {
    return 'UPGRADE';
  } else {
    return 'DOWNGRADE';
  }
}

module.exports = {
  WARNING_LEVELS,
  isHigherRisk,
  getWarningLevelConfig,
  deriveRiskLevelChange
};
