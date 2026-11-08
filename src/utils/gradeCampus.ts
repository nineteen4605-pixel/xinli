/**
 * Unified Grade & Campus Dynamic Resolution Rules
 *
 * Business Rules:
 * 1. School Campuses: '普高' (General High School) & '高复' (Gaokao Repeaters / Retakers)
 * 2. Grade Naming: '23级', '24级', '25级', '26级', '27级', ...
 * 3. Class Naming: '2601班', '2602班', '2701班', '2702班', ...
 * 4. Dynamic Rule: Next calendar year's grade code defaults to '高复' (e.g. in 2026, 27级 -> 高复; in 2027, 28级 -> 高复).
 *    All other standard grades default to '普高'.
 * 5. Priority:
 *    1st: Explicitly specified campus in payload / database record
 *    2nd: Campus from linked reliable grade / customGrade record
 *    3rd: Dynamic default from getDefaultCampusForGrade()
 * 6. "grade" and "campus" MUST remain two separate fields (e.g. grade: '27级', campus: '高复'), NEVER concatenated as '27级高复'.
 */

export type CampusType = '普高' | '高复';

export interface CampusResolutionOptions {
  /** Priority 1: Explicitly recorded or passed campus */
  explicitCampus?: string | null;
  /** Priority 2: Inherited campus from parent Grade / CustomGrade */
  parentGradeCampus?: string | null;
  /** Grade or Class string used for dynamic default calculation (Priority 3) */
  gradeOrClass?: string | null;
  /** Custom reference date or year (defaults to new Date()) */
  referenceDate?: Date | number | string | null;
}

/**
 * Resolves the final campus using the strict 3-tier priority hierarchy:
 * Priority 1: Explicitly recorded or passed campus (if valid '普高' | '高复')
 * Priority 2: Inherited campus from parent Grade/CustomGrade
 * Priority 3: Dynamic default rule (next calendar year's grade -> '高复', otherwise '普高')
 */
export function resolveCampus(options: CampusResolutionOptions): CampusType {
  const explicit = options.explicitCampus ? String(options.explicitCampus).trim() : '';
  if (explicit === '普高' || explicit === '高复') {
    return explicit as CampusType;
  }

  const parent = options.parentGradeCampus ? String(options.parentGradeCampus).trim() : '';
  if (parent === '普高' || parent === '高复') {
    return parent as CampusType;
  }

  return getDefaultCampusForGrade(options.gradeOrClass, options.referenceDate);
}

/**
 * Checks if a string contains historical legacy combined format (e.g. '27级高复', '26级高复', '25级普高').
 * Does not modify database data; helps detect legacy records.
 */
export function isLegacyGradeNameWithCampus(input?: string | null): boolean {
  if (!input) return false;
  const str = String(input).trim();
  return (str.includes('高复') || str.includes('普高')) && /\d+/.test(str);
}

/**
 * Extracts the 2-digit grade year code from a grade string, class string, or raw number.
 * Examples:
 * - '27级' -> 27
 * - '2701班' -> 27
 * - '27' -> 27
 * - '2027级' -> 27
 * - '2027' -> 27
 * - '高一' -> 26 (backward-compatible with current school cohort mapping)
 * - '高二' -> 25
 * - '高三' -> 24
 * - '高复' / '复读' -> 23
 */
export function getGradeYearCode(input?: string | null): number | null {
  if (input === undefined || input === null) return null;
  const str = String(input).trim();
  if (!str) return null;

  const cleanStr = str.replace(/^G/i, '');
  const digitsMatch = cleanStr.match(/\d+/);

  // 1. Primary: Extract directly from numeric digits in the input string
  if (digitsMatch) {
    const digits = digitsMatch[0];
    if (digits.length === 4) {
      // If 4-digit calendar year like 2026, 2027, 1999
      if (digits.startsWith('19') || digits.startsWith('20')) {
        return parseInt(digits.slice(2, 4), 10);
      }
      // If 4-digit class code like 2701, 2602 (first 2 digits are the grade code)
      return parseInt(digits.slice(0, 2), 10);
    } else if (digits.length === 3) {
      // If 3-digit class code like 271 (27-1)
      return parseInt(digits.slice(0, 2), 10);
    } else if (digits.length === 2) {
      return parseInt(digits, 10);
    } else if (digits.length === 1) {
      return parseInt(digits, 10);
    }
  }

  // 2. Secondary: Fallback for non-numeric traditional grade names
  if (str.includes('高一') || str.includes('初一')) return 26;
  if (str.includes('高二') || str.includes('初二')) return 25;
  if (str.includes('高三') || str.includes('初三')) return 24;

  return null;
}

/**
 * Resolves the dynamic default campus for a given grade or class.
 * "当前年份的下一年度年级，默认属于高复校区。"
 *
 * @param gradeOrClass - Grade or class string (e.g. '27级', '26级', '2701班')
 * @param currentDate - Reference date, year number, or defaults to new Date()
 * @returns '高复' if the grade corresponds to (currentYear + 1), otherwise '普高'
 */
export function getDefaultCampusForGrade(
  gradeOrClass?: string | null,
  currentDate?: Date | number | string | null
): CampusType {
  let currentYear: number;
  if (currentDate instanceof Date) {
    currentYear = currentDate.getFullYear();
  } else if (typeof currentDate === 'number') {
    if (currentDate >= 1900 && currentDate <= 2100) {
      currentYear = currentDate;
    } else {
      currentYear = new Date(currentDate).getFullYear();
    }
  } else if (typeof currentDate === 'string') {
    if (/^\d{4}$/.test(currentDate.trim())) {
      currentYear = parseInt(currentDate.trim(), 10);
    } else {
      const parsed = new Date(currentDate);
      currentYear = isNaN(parsed.getTime()) ? new Date().getFullYear() : parsed.getFullYear();
    }
  } else {
    currentYear = new Date().getFullYear();
  }

  const nextYearCode = (currentYear + 1) % 100; // e.g. 2026 -> 27, 2027 -> 28, 2028 -> 29
  const yearCode = getGradeYearCode(gradeOrClass);

  if (yearCode !== null && yearCode === nextYearCode) {
    return '高复';
  }

  return '普高';
}

/**
 * Cleans and normalizes a grade name to standard form without embedding the campus name.
 * e.g. '27级高复' -> '27级', '27' -> '27级', '2027' -> '27级'
 */
export function cleanGradeName(input?: string | null): string {
  if (!input) return '26级';
  let str = String(input).trim();

  // Strip explicit campus suffix/prefix from grade name to keep fields independent
  str = str.replace(/高复/g, '').replace(/普高/g, '').trim();

  if (!str) return '26级';

  if (str.includes('高一') || str.includes('初一')) return '26级';
  if (str.includes('高二') || str.includes('初二')) return '25级';
  if (str.includes('高三') || str.includes('初三')) return '24级';
  if (str.includes('毕业') || str.includes('复读')) return '23级';

  if (/^\d{2}级$/.test(str)) {
    return str;
  }

  const digitsMatch = str.match(/\d+/);
  if (digitsMatch) {
    let digits = digitsMatch[0];
    if (digits.length === 4) {
      if (digits.startsWith('19') || digits.startsWith('20')) {
        digits = digits.slice(2, 4);
      } else {
        digits = digits.slice(0, 2);
      }
    } else if (digits.length === 1) {
      digits = '0' + digits;
    }
    if (digits.length === 2) {
      return `${digits}级`;
    }
  }

  str = str.replace(/[^\u4e00-\u9fa5a-zA-Z0-9]/g, '');
  if (!str.endsWith('级')) {
    str += '级';
  }
  return str;
}
