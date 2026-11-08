import { PSYCHO_TESTS, ScaleDefinition } from './psychoTests';

export interface ValidationItemResult {
  scaleKey: string;
  id: string;
  name: string;
  status: 'PASS' | 'WARNING' | 'ERROR';
  messages: string[];
}

export interface ValidationSummary {
  total: number;
  passCount: number;
  warningCount: number;
  errorCount: number;
  details: ValidationItemResult[];
}

/**
 * 心理量表定义完整性检查器 (Psycho Test Definitions Validator)
 * 用于对所有注册量表的结构、选项、题库、因子映射与评估引擎进行严格自动化体检。
 */
export function validatePsychoTestDefinitions(): ValidationSummary {
  const scaleKeys = Object.keys(PSYCHO_TESTS);
  const seenIds = new Set<string>();
  const results: ValidationItemResult[] = [];

  for (const scaleKey of scaleKeys) {
    const scale: ScaleDefinition = PSYCHO_TESTS[scaleKey];
    const messages: string[] = [];
    let hasError = false;
    let hasWarning = false;

    // ==========================================
    // 一、基本结构检查 & 七、量表身份检查
    // ==========================================
    if (!scale.id || typeof scale.id !== 'string') {
      messages.push('[ERROR] 缺少 id 字段或 id 非字符串');
      hasError = true;
    } else if (seenIds.has(scale.id)) {
      messages.push(`[ERROR] id "${scale.id}" 重复，违反量表唯一性约束`);
      hasError = true;
    } else {
      seenIds.add(scale.id);
    }

    if (!scale.type || typeof scale.type !== 'string') {
      messages.push('[ERROR] 缺少 type 字段或 type 非字符串');
      hasError = true;
    }

    if (!scale.name || typeof scale.name !== 'string') {
      messages.push('[ERROR] 缺少 name 字段或 name 非字符串');
      hasError = true;
    }

    if (!scale.shortName || typeof scale.shortName !== 'string') {
      messages.push('[ERROR] 缺少 shortName 字段或 shortName 非字符串');
      hasError = true;
    }

    if (!scale.category || !['clinical', 'screening', 'school', 'career'].includes(scale.category)) {
      messages.push(`[ERROR] category 字段缺失或无效: "${scale.category}"`);
      hasError = true;
    }

    if (typeof scale.itemCount !== 'number' || scale.itemCount <= 0 || !Number.isInteger(scale.itemCount)) {
      messages.push(`[ERROR] itemCount 无效: ${scale.itemCount}`);
      hasError = true;
    }

    if (!Array.isArray(scale.questions)) {
      messages.push('[ERROR] questions 必须为数组');
      hasError = true;
    } else if (scale.questions.length !== scale.itemCount) {
      messages.push(`[ERROR] questions.length (${scale.questions.length}) 与 itemCount (${scale.itemCount}) 不一致`);
      hasError = true;
    }

    if (!Array.isArray(scale.options) || scale.options.length === 0) {
      messages.push('[ERROR] options 必须为非空数组');
      hasError = true;
    }

    if (typeof scale.evaluate !== 'function') {
      messages.push('[ERROR] evaluate 必须为可执行函数');
      hasError = true;
    }

    // 检查 object key 与 name 是否一致 (提供提示，非致命错误)
    if (scaleKey !== scale.name) {
      messages.push(`[WARNING] object key ("${scaleKey}") 与 name ("${scale.name}") 不完全相同`);
      hasWarning = true;
    }

    // ==========================================
    // 二、options 选项检查
    // ==========================================
    if (Array.isArray(scale.options) && scale.options.length > 0) {
      const seenValues = new Set<number>();
      for (let i = 0; i < scale.options.length; i++) {
        const opt = scale.options[i];
        if (!opt || typeof opt.label !== 'string' || !opt.label.trim()) {
          messages.push(`[ERROR] options[${i}] 缺少 label 或 label 为空`);
          hasError = true;
        }
        if (typeof opt.value !== 'number' || isNaN(opt.value) || !Number.isFinite(opt.value)) {
          messages.push(`[ERROR] options[${i}] value 不是有效有限数字: ${opt?.value}`);
          hasError = true;
        } else if (seenValues.has(opt.value)) {
          messages.push(`[ERROR] options[${i}] value 重复: ${opt.value}`);
          hasError = true;
        } else {
          seenValues.add(opt.value);
        }
      }
    }

    // ==========================================
    // 三、questions 题目检查
    // ==========================================
    if (Array.isArray(scale.questions)) {
      const seenQuestions = new Set<string>();
      scale.questions.forEach((q, idx) => {
        if (typeof q !== 'string' || !q.trim()) {
          messages.push(`[ERROR] 题目 index ${idx} 为空字符串或 undefined`);
          hasError = true;
        } else {
          // 清理题号前缀进行同量表重复比对
          const normalized = q.replace(/^\d+[\.、\s]+/, '').trim();
          if (seenQuestions.has(normalized)) {
            messages.push(`[WARNING] 题目 index ${idx} ("${q}") 存在完全相同或高度重复的题干`);
            hasWarning = true;
          } else {
            seenQuestions.add(normalized);
          }
        }
      });
    }

    // ==========================================
    // 四、factors 因子映射检查
    // ==========================================
    if (scale.factors) {
      if (!Array.isArray(scale.factors)) {
        messages.push('[ERROR] factors 必须为数组');
        hasError = true;
      } else {
        scale.factors.forEach((f, fIdx) => {
          if (!f || !f.name || typeof f.name !== 'string') {
            messages.push(`[ERROR] factors[${fIdx}] 缺少 name 或 name 非字符串`);
            hasError = true;
          }
          if (!Array.isArray(f.items) || f.items.length === 0) {
            messages.push(`[ERROR] factor "${f?.name || fIdx}" items 为空或非数组`);
            hasError = true;
          } else {
            const seenFactorItems = new Set<number>();
            f.items.forEach(itemNo => {
              if (typeof itemNo !== 'number' || !Number.isInteger(itemNo)) {
                messages.push(`[ERROR] factor "${f.name}" 包含非整数题号: ${itemNo}`);
                hasError = true;
              } else if (itemNo < 1 || itemNo > scale.itemCount) {
                messages.push(`[ERROR] factor "${f.name}" 题号越界: ${itemNo} (题号范围应为 1~${scale.itemCount})`);
                hasError = true;
              } else if (seenFactorItems.has(itemNo)) {
                messages.push(`[ERROR] factor "${f.name}" 包含重复题号: ${itemNo}`);
                hasError = true;
              } else {
                seenFactorItems.add(itemNo);
              }
            });
          }
        });
      }
    }

    // ==========================================
    // 五、evaluate 返回值与六、特殊风险逻辑检查
    // ==========================================
    if (typeof scale.evaluate === 'function' && Array.isArray(scale.options) && scale.options.length > 0) {
      const validVal = scale.options[0].value;
      const testAnswers: Record<string, number> = {};
      for (let i = 0; i < scale.itemCount; i++) {
        testAnswers[`q${i}`] = validVal;
        testAnswers[i] = validVal;
      }

      try {
        const evalRes = scale.evaluate(testAnswers);
        if (!evalRes || typeof evalRes !== 'object') {
          messages.push('[ERROR] evaluate() 返回值不是有效对象');
          hasError = true;
        } else {
          // totalScore
          if (typeof evalRes.totalScore !== 'number' || !Number.isFinite(evalRes.totalScore)) {
            messages.push(`[ERROR] evaluate() 返回的 totalScore 不是有效数字: ${evalRes.totalScore}`);
            hasError = true;
          }

          // level
          if (typeof evalRes.level !== 'string' || !evalRes.level.trim()) {
            messages.push(`[ERROR] evaluate() 返回的 level 不是非空字符串: ${evalRes.level}`);
            hasError = true;
          }

          // tip
          if (typeof evalRes.tip !== 'string' || !evalRes.tip.trim()) {
            messages.push(`[ERROR] evaluate() 返回的 tip 不是非空字符串`);
            hasError = true;
          }

          // alertScore
          if (typeof evalRes.alertScore !== 'number' || !Number.isFinite(evalRes.alertScore)) {
            messages.push(`[ERROR] evaluate() 返回的 alertScore 不是有效数字: ${evalRes.alertScore}`);
            hasError = true;
          }

          // detailReport
          if (typeof evalRes.detailReport !== 'string' || !evalRes.detailReport.trim()) {
            messages.push(`[ERROR] evaluate() 返回的 detailReport 不是非空字符串`);
            hasError = true;
          }

          // dimensionScores
          if (evalRes.dimensionScores) {
            if (typeof evalRes.dimensionScores !== 'object') {
              messages.push('[ERROR] evaluate() dimensionScores 结构无效');
              hasError = true;
            } else {
              for (const [dimKey, dimVal] of Object.entries(evalRes.dimensionScores)) {
                if (!dimVal || typeof dimVal.score !== 'number' || typeof dimVal.avg !== 'number' || typeof dimVal.level !== 'string') {
                  messages.push(`[ERROR] dimensionScores["${dimKey}"] 缺少必要属性 (score/avg/level)`);
                  hasError = true;
                }
              }
            }
          }
        }
      } catch (err: any) {
        messages.push(`[ERROR] evaluate() 执行时抛出异常: ${err?.message || err}`);
        hasError = true;
      }
    }

    const itemStatus: 'PASS' | 'WARNING' | 'ERROR' = hasError ? 'ERROR' : hasWarning ? 'WARNING' : 'PASS';
    results.push({
      scaleKey,
      id: scale.id,
      name: scale.name,
      status: itemStatus,
      messages
    });
  }

  const passCount = results.filter(r => r.status === 'PASS').length;
  const warningCount = results.filter(r => r.status === 'WARNING').length;
  const errorCount = results.filter(r => r.status === 'ERROR').length;

  return {
    total: results.length,
    passCount,
    warningCount,
    errorCount,
    details: results
  };
}

/**
 * 仅在开发环境或控制台打印格式化检查报告
 */
export function printPsychoTestValidationReport(): void {
  const summary = validatePsychoTestDefinitions();
  console.log('========== 心理量表完整性检查 ==========');

  for (const item of summary.details) {
    if (item.status === 'PASS') {
      console.log(`\n[PASS]\n${item.name} (${item.scaleKey})`);
    } else if (item.status === 'WARNING') {
      console.warn(`\n[WARNING]\n${item.name} (${item.scaleKey})\n${item.messages.join('\n')}`);
    } else {
      console.error(`\n[ERROR]\n${item.name} (${item.scaleKey})\n${item.messages.join('\n')}`);
    }
  }

  console.log('\n================ 汇总 ================');
  console.log(`总量表：${summary.total}`);
  console.log(`PASS：${summary.passCount}`);
  console.log(`WARNING：${summary.warningCount}`);
  console.log(`ERROR：${summary.errorCount}`);
  console.log('=======================================');
}
