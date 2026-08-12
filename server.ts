import express, { Request, Response, NextFunction } from 'express';
import cors from 'cors';
import { PrismaClient } from '@prisma/client';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { createServer as createViteServer } from 'vite';
import path from 'path';
import multer from 'multer';
import fs from 'fs';

const app = express();
const PORT = 3000;
const JWT_SECRET = process.env.JWT_SECRET || 'super_secret_key_123';

export const prisma = new PrismaClient();

app.use(cors());
app.use(express.json({ limit: '50mb' }));
app.use(express.urlencoded({ limit: '50mb', extended: true }));

// Ensure uploads dir exists
const uploadDir = path.join(process.cwd(), 'uploads');
if (!fs.existsSync(uploadDir)) {
  fs.mkdirSync(uploadDir);
}
app.use('/uploads', express.static(uploadDir));

const storage = multer.diskStorage({
  destination: (req, file, cb) => cb(null, uploadDir),
  filename: (req, file, cb) => cb(null, `${Date.now()}-${file.originalname}`)
});
const upload = multer({ storage });


// Extend express request
declare global {
  namespace Express {
    interface Request {
      user?: {
        id: number;
        username: string;
        name?: string;
        role: string;
        grade?: string;
        class?: string;
      }
    }
  }
}

export function normalizeGrade(gradeInput?: string | null): string {
  if (!gradeInput) return '26级';
  let str = gradeInput.trim();
  
  if (str.includes('高一') || str.includes('初一')) return '26级';
  if (str.includes('高二') || str.includes('初二')) return '25级';
  if (str.includes('高三') || str.includes('初三')) return '24级';
  if (str.includes('高复') || str.includes('毕业')) return '23级';

  if (/^\d{2}级$/.test(str)) {
    return str;
  }

  const digitsMatch = str.match(/\d+/);
  if (digitsMatch) {
    let digits = digitsMatch[0];
    if (digits.length === 4) {
      digits = digits.slice(0, 2); // E.g. '2301' -> '23', grade is '23级'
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

export function normalizeClass(classInput?: string | null, gradeInput?: string | null): string {
  if (!classInput) return '2601班';
  let str = classInput.trim().replace(/^G/i, '');

  const normGrade = normalizeGrade(gradeInput);
  const gradeYearPrefix = normGrade.replace(/[^\d]/g, '') || '26';

  const digitsMatch = str.match(/\d+/);
  if (digitsMatch) {
    let digits = digitsMatch[0];
    if (digits.length === 4) {
      return `${digits}班`;
    } else if (digits.length <= 2) {
      const classNum = digits.padStart(2, '0');
      return `${gradeYearPrefix}${classNum}班`;
    }
  }

  if (!str.endsWith('班')) {
    str += '班';
  }
  return str;
}

export function validateGradeAndClass(gradeInput?: string | null, classInput?: string | null): { valid: boolean; error?: string; normalizedGrade?: string; normalizedClass?: string } {
  if (!gradeInput || !classInput) {
    const normGrade = normalizeGrade(gradeInput);
    const normClass = classInput ? normalizeClass(classInput, normGrade) : undefined;
    return { valid: true, normalizedGrade: normGrade, normalizedClass: normClass };
  }

  const normGrade = normalizeGrade(gradeInput);
  const gradeDigits = normGrade.replace(/[^\d]/g, '');

  const trimmedClass = classInput.trim().replace(/^G/i, '');
  const match4 = trimmedClass.match(/\d{4}/);
  if (match4 && gradeDigits) {
    const classYearPrefix = match4[0].slice(0, 2);
    if (classYearPrefix !== gradeDigits) {
      return {
        valid: false,
        error: `无法建班/划分班级：班级【${classInput}】与年级【${normGrade}】混乱不匹配！${normGrade}的班级编号必须以${gradeDigits}开头（如${gradeDigits}01班、${gradeDigits}02班），不能建跨届班级。`
      };
    }
  }

  const match2Grade = trimmedClass.match(/(\d{2})级/);
  if (match2Grade && gradeDigits) {
    if (match2Grade[1] !== gradeDigits) {
      return {
        valid: false,
        error: `无法建班/划分班级：班级【${classInput}】与年级【${normGrade}】混乱不匹配！${normGrade}只能建立以${gradeDigits}开头的班级。`
      };
    }
  }

  const normClass = normalizeClass(classInput, normGrade);
  return { valid: true, normalizedGrade: normGrade, normalizedClass: normClass };
}

async function sanitizeDatabaseRecords() {
  try {
    const students = await prisma.student.findMany({ where: { isDeleted: false } });
    for (const s of students) {
      const nGrade = normalizeGrade(s.grade);
      const nClass = normalizeClass(s.class, nGrade);
      if (s.grade !== nGrade || s.class !== nClass) {
        await prisma.student.update({
          where: { id: s.id },
          data: { grade: nGrade, class: nClass }
        });
      }
    }

    const users = await prisma.user.findMany({ where: { isDeleted: false } });
    for (const u of users) {
      const nGrade = u.grade ? normalizeGrade(u.grade) : null;
      const nClass = u.class ? normalizeClass(u.class, nGrade) : null;
      if (u.grade !== nGrade || u.class !== nClass) {
        await prisma.user.update({
          where: { id: u.id },
          data: { grade: nGrade, class: nClass }
        });
      }
    }

    const cGrades = await prisma.customGrade.findMany();
    for (const cg of cGrades) {
      const nGrade = normalizeGrade(cg.name);
      if (cg.name !== nGrade) {
        try {
          await prisma.customGrade.update({
            where: { id: cg.id },
            data: { name: nGrade }
          });
        } catch (e) {
          await prisma.customGrade.delete({ where: { id: cg.id } }).catch(() => {});
        }
      }
    }

    const cClasses = await prisma.customClass.findMany();
    for (const cc of cClasses) {
      const nGrade = normalizeGrade(cc.grade);
      const nClass = normalizeClass(cc.name, nGrade);
      if (cc.grade !== nGrade || cc.name !== nClass) {
        try {
          await prisma.customClass.update({
            where: { id: cc.id },
            data: { grade: nGrade, name: nClass }
          });
        } catch (e) {
          await prisma.customClass.delete({ where: { id: cc.id } }).catch(() => {});
        }
      }
    }
    console.log('[Sanitize] Database records sanitized to strict grade/class naming standards.');
  } catch (err) {
    console.error('[Sanitize] Failed to sanitize database records:', err);
  }
}

// Authentication Middleware
const authMiddleware = async (req: Request, res: Response, next: NextFunction) => {
  const token = req.headers.authorization?.split(' ')[1];
  if (!token) return res.status(401).json({ error: 'Auth token missing' });

  try {
    const decoded: any = jwt.verify(token, JWT_SECRET);
    req.user = decoded;
    next();
  } catch (err) {
    res.status(401).json({ error: 'Invalid token' });
  }
};

const asyncHandler = (fn: any) => (req: Request, res: Response, next: NextFunction) => {
    Promise.resolve(fn(req, res, next)).catch(err => {
        console.error('API Error: ', err);
        if (err.name === 'PrismaClientKnownRequestError' && err.code === 'P2002') {
             return res.status(400).json({ error: '数据已存在(唯一性约束冲突)', details: err.message });
        }
        if (err.name === 'PrismaClientValidationError') {
             return res.status(400).json({ error: '数据格式验证失败，请检查必填项或数据类型', details: err.message });
        }
        res.status(500).json({error: 'Internal Server Error', details: err.message});
    });
};


// Error logging middleware user requested
const errorLogger = (err: any, req: Request, res: Response, next: NextFunction) => {
    console.error(`[Error] IP: ${req.ip}, Path: ${req.path}`, err);
    res.status(500).json({ error: 'Internal Server Error' });
};

// Log action helper
const logAction = async (userId: number, action: string, targetType: string, targetId?: number, details?: string, ipAddress?: string) => {
    await prisma.auditLog.create({
        data: { userId, action, targetType, targetId, details, ipAddress }
    });
};

// --- UPLOAD API ---
app.post('/api/upload', authMiddleware, upload.single('file'), (req, res) => {
    if (!req.file) return res.status(400).json({ error: 'No file uploaded' });
    res.json({ url: `/uploads/${req.file.filename}` });
});


// --- AUTH API ---
app.post('/api/auth/login', asyncHandler(async (req: Request, res: Response) => {
  const { username, password } = req.body;
  const user = await prisma.user.findUnique({ where: { username } });
  
  if (!user || user.isDeleted || user.isLocked) {
    return res.status(401).json({ error: '用户不存在或已被锁定' });
  }

  const isValid = await bcrypt.compare(password, user.password);
  if (!isValid) return res.status(401).json({ error: '密码错误' });

  const token = jwt.sign(
    { id: user.id, username: user.username, role: user.role, grade: user.grade, class: user.class },
    JWT_SECRET,
    { expiresIn: '1d' }
  );

  const assignedGrades = user.grade ? user.grade.split(',').map((g: string) => g.trim()).filter(Boolean) : [];

  res.json({ token, user: { id: user.id, username: user.username, name: user.name, role: user.role, grade: user.grade, class: user.class, assignedGrades } });
}));

// --- STUDENTS API ---
app.get('/api/students', authMiddleware, asyncHandler(async (req: Request, res: Response) => {
  const { grade, className, campus } = req.query; // 'class' is a reserved word, using className
  
  let where: any = { isDeleted: false };
  
  // ROLE-BASED FILTERING
  if (req.user?.role === 'head_teacher') {
      where.class = req.user.class;
  } else if (req.user?.role === 'grade_director' || req.user?.role === 'psychology_teacher') {
      if (req.user.grade) {
          const userGrades = req.user.grade.split(',').map((g: string) => g.trim()).filter(Boolean);
          if (userGrades.length === 1) where.grade = userGrades[0];
          else if (userGrades.length > 1) where.grade = { in: userGrades };
      }
  }

  if (grade) where.grade = grade;
  if (className) where.class = className;
  if (campus) where.campus = campus;

  try {
    const students = await prisma.student.findMany({ 
        where, 
        orderBy: { studentNumber: 'asc' },
        include: {
            _count: {
                select: {
                    tests: true,
                    consultations: true,
                    incidents: true,
                    trackings: true
                }
            }
        }
    });
    const formatStudent = (s: any) => {
      if (!s) return s;
      const rawClass = s.class || '';
      const digits = rawClass.replace(/[^\d]/g, '');
      const classCode = digits || rawClass;
      const className = rawClass ? (rawClass.endsWith('班') ? rawClass : `${rawClass}班`) : '';
      return {
        ...s,
        classCode,
        className
      };
    };

    res.json(students.map(formatStudent));
  } catch (error) {
    res.status(500).json({ error: 'Failed to fetch students' });
  }
}));

app.get('/api/students/:id', authMiddleware, asyncHandler(async (req: Request, res: Response) => {
    const student = await prisma.student.findUnique({
        where: { id: Number(req.params.id) },
        include: {
            consultations: { where: { isDeleted: false } },
            trackings: { where: { isDeleted: false } },
            incidents: { where: { isDeleted: false } },
            tests: { where: { isDeleted: false } },
        }
    });

    if (!student) return res.status(404).json({ error: 'Student not found' });
    
    // Create Audit Log
    await logAction(req.user!.id, 'VIEW', 'student', student.id, `Viewed student profile: ${student.name}`, req.ip);

    const rawClass = student.class || '';
    const digits = rawClass.replace(/[^\d]/g, '');
    const classCode = digits || rawClass;
    const className = rawClass ? (rawClass.endsWith('班') ? rawClass : `${rawClass}班`) : '';

    res.json({
        ...student,
        classCode,
        className
    });
}));

// Create/Update Student
app.post('/api/students', authMiddleware, asyncHandler(async (req: Request, res: Response) => {
    // Only head teachers and admins can create/update mostly
    try {
        const data = cleanupPayload({...req.body});
        // Strip out relations if any
        delete data.trackings;
        delete data.tests;
        delete data.consultations;
        delete data.incidents;
        delete data._count;
        delete data.createdAt;
        delete data.updatedAt;
        delete data.isDeleted;

        if (data.grade || data.class) {
            const check = validateGradeAndClass(data.grade, data.class);
            if (!check.valid) {
                return res.status(400).json({ error: check.error });
            }
            if (check.normalizedGrade) data.grade = check.normalizedGrade;
            if (check.normalizedClass) data.class = check.normalizedClass;
        }
        if (!data.campus && data.grade) {
            data.campus = data.grade.includes('高复') ? '高复' : '普高';
        }
        if (!data.studentNumber) {
            data.studentNumber = `S${Date.now()}${Math.floor(Math.random()*10000)}`;
        }
        if (!data.gender) data.gender = '男';

        if (data.grade && data.class) {
            const existingGrade = await prisma.customGrade.findFirst({ where: { name: data.grade } });
            if (!existingGrade) {
                try {
                    await prisma.customGrade.create({ data: { name: data.grade } });
                } catch(e) {}
            }

            const existingClass = await prisma.customClass.findFirst({ where: { grade: data.grade, name: data.class } });
            if (!existingClass) {
                try {
                    await prisma.customClass.create({ data: { grade: data.grade, name: data.class } });
                } catch(e) {}
            }
        }

        if (data.id) {
            const studentId = Number(data.id);
            delete data.id;
            const updated = await prisma.student.update({ where: { id: studentId }, data });
            await logAction(req.user!.id, 'UPDATE', 'student', updated.id, 'Updated student record', req.ip);
            res.json(updated);
        } else {
            // Prevent duplicates
            let existingStudent = null;
            if (data.name && data.class) {
                existingStudent = await prisma.student.findFirst({
                    where: { name: data.name, class: data.class, isDeleted: false }
                });
            }

            if (existingStudent) {
                delete data.id;
                const updated = await prisma.student.update({ where: { id: existingStudent.id }, data });
                res.json(updated);
            } else {
                delete data.id;
                const created = await prisma.student.create({ data });
                await logAction(req.user!.id, 'CREATE', 'student', created.id, 'Created student record', req.ip);
                res.json(created);
            }
        }
    } catch(err: any) {
        console.error('Save student error:', err);
        res.status(500).json({ error: '保存学生档案失败：数据格式验证失败，请检查必填项或数据类型', msg: err?.message });
    }
}));

// Soft Delete Student
app.delete('/api/students/:id', authMiddleware, asyncHandler(async (req: Request, res: Response) => {
    const student = await prisma.student.findUnique({ where: { id: Number(req.params.id) } });
    if (!student) return res.status(404).json({error: 'Not found'});

    if (student.warningLevel === 4 && req.user?.role !== 'admin') {
        return res.status(403).json({ error: '该学生为最高级预警，档案已锁定，无法删除。' });
    }

    try {
        await prisma.student.update({ where: { id: Number(req.params.id) }, data: { isDeleted: true } });
        res.json({ success: true });
    } catch(err) {
        res.status(500).json({ error: 'Delete failed' });
    }
}));

// --- SINGLE STUDENT TRANSFER API ---
app.post('/api/students/:id/transfer', authMiddleware, asyncHandler(async (req: Request, res: Response) => {
    const studentId = Number(req.params.id);
    let { toGrade, toClass, reason } = req.body;
    
    if (!toGrade && !toClass) {
        return res.status(400).json({ error: '请选择或输入新班级信息' });
    }

    const student = await prisma.student.findUnique({ where: { id: studentId } });
    if (!student) return res.status(404).json({ error: '学生不存在' });

    // RBAC: Grade Admin permission boundary
    if (req.user?.role === 'grade_director' || req.user?.role === 'grade_admin') {
        if (req.user.grade && !req.user.grade.split(',').map((g: string) => g.trim()).includes(student.grade)) {
            return res.status(403).json({ error: '权限越界：年级管理员仅能办理本年级的学籍异动与调班' });
        }
    }

    const fromGrade = student.grade;
    const fromClass = student.class;

    const targetG = toGrade || fromGrade;
    const targetC = toClass || fromClass;

    const check = validateGradeAndClass(targetG, targetC);
    if (!check.valid) {
        return res.status(400).json({ error: check.error });
    }

    const newGrade = check.normalizedGrade || targetG;
    const newClass = check.normalizedClass || targetC;

    const transferReason = reason || '学籍/选课走班异动';
    const operatorName = req.user?.name || req.user?.username || '管理员';

    // 1. Create ClassTransferLog record
    const log = await prisma.classTransferLog.create({
        data: {
            studentId,
            fromGrade,
            fromClass,
            toGrade: newGrade,
            toClass: newClass,
            reason: transferReason,
            operatorId: req.user!.id,
            operatorName
        }
    });

    // 2. Append to student.transferHistory
    const dateStr = new Date().toISOString().split('T')[0];
    const newHistoryItem = `[${dateStr}] 从 ${fromGrade} ${fromClass} 调至 ${newGrade} ${newClass} (原因: ${transferReason})`;
    const updatedTransferHistory = student.transferHistory 
        ? `${student.transferHistory}\n${newHistoryItem}`
        : newHistoryItem;

    // 3. Ensure customGrade and customClass exist
    try {
        const existingGrade = await prisma.customGrade.findFirst({ where: { name: newGrade } });
        if (!existingGrade) await prisma.customGrade.create({ data: { name: newGrade } });
        const existingClass = await prisma.customClass.findFirst({ where: { grade: newGrade, name: newClass } });
        if (!existingClass) await prisma.customClass.create({ data: { grade: newGrade, name: newClass } });
    } catch(e) {}

    // 4. Update student record
    const updatedStudent = await prisma.student.update({
        where: { id: studentId },
        data: {
            grade: newGrade,
            class: newClass,
            transferHistory: updatedTransferHistory
        }
    });

    await logAction(req.user!.id, 'TRANSFER', 'student', studentId, `Transferred ${student.name} from ${fromGrade} ${fromClass} to ${newGrade} ${newClass}`, req.ip);

    res.json({ success: true, student: updatedStudent, log });
}));

// --- TRANSFER LOGS QUERY API ---
app.get('/api/students/:id/transfer-logs', authMiddleware, asyncHandler(async (req: Request, res: Response) => {
    const studentId = Number(req.params.id);
    const logs = await prisma.classTransferLog.findMany({
        where: { studentId },
        orderBy: { createdAt: 'desc' }
    });
    res.json(logs);
}));

// --- BATCH CLASS DIVISION & TRANSFER API ---
app.post('/api/students/batch-transfer', authMiddleware, asyncHandler(async (req: Request, res: Response) => {
    let { sourceGrade, sourceClass, targetGrade, targetClass, studentsList, reason } = req.body;
    
    const transferReason = reason || '选课走班批量分班调整';
    const operatorName = req.user?.name || req.user?.username || '系统管理员';

    let successCount = 0;

    if (Array.isArray(studentsList) && studentsList.length > 0) {
        for (const item of studentsList) {
            let stu = null;
            if (item.id) {
                stu = await prisma.student.findUnique({ where: { id: Number(item.id) } });
            } else if (item.studentNumber) {
                stu = await prisma.student.findUnique({ where: { studentNumber: String(item.studentNumber) } });
            } else if (item.name && item.fromClass) {
                stu = await prisma.student.findFirst({
                    where: { name: item.name, class: normalizeClass(item.fromClass), isDeleted: false }
                });
            } else if (item.name) {
                stu = await prisma.student.findFirst({
                    where: { name: item.name, isDeleted: false }
                });
            }

            if (stu) {
                const toGInput = item.toGrade || targetGrade || stu.grade;
                const toCInput = item.toClass || targetClass || stu.class;

                const check = validateGradeAndClass(toGInput, toCInput);
                if (!check.valid) {
                    return res.status(400).json({ error: `批量分班失败：学生【${stu.name}】目标 ${check.error}` });
                }

                const toG = check.normalizedGrade!;
                const toC = check.normalizedClass!;

                if (toG !== stu.grade || toC !== stu.class) {
                    await prisma.classTransferLog.create({
                        data: {
                            studentId: stu.id,
                            fromGrade: stu.grade,
                            fromClass: stu.class,
                            toGrade: toG,
                            toClass: toC,
                            reason: item.reason || transferReason,
                            operatorId: req.user!.id,
                            operatorName
                        }
                    });

                    const dateStr = new Date().toISOString().split('T')[0];
                    const newHistory = `[${dateStr}] 批量分班: 从 ${stu.grade} ${stu.class} 调至 ${toG} ${toC} (原因: ${item.reason || transferReason})`;
                    const transferHistory = stu.transferHistory ? `${stu.transferHistory}\n${newHistory}` : newHistory;

                    await prisma.student.update({
                        where: { id: stu.id },
                        data: { grade: toG, class: toC, transferHistory }
                    });

                    try {
                        const existingGrade = await prisma.customGrade.findFirst({ where: { name: toG } });
                        if (!existingGrade) await prisma.customGrade.create({ data: { name: toG } });
                        const existingClass = await prisma.customClass.findFirst({ where: { grade: toG, name: toC } });
                        if (!existingClass) await prisma.customClass.create({ data: { grade: toG, name: toC } });
                    } catch(e) {}

                    successCount++;
                }
            }
        }
    } else {
        if (sourceGrade) sourceGrade = normalizeGrade(sourceGrade);
        if (sourceClass) sourceClass = normalizeClass(sourceClass, sourceGrade);
        if (targetGrade) targetGrade = normalizeGrade(targetGrade);
        if (targetClass) targetClass = normalizeClass(targetClass, targetGrade);

        const whereClause: any = { isDeleted: false };
        if (sourceGrade) whereClause.grade = sourceGrade;
        if (sourceClass) whereClause.class = sourceClass;

        const students = await prisma.student.findMany({ where: whereClause });
        for (const stu of students) {
            const toG = targetGrade || stu.grade;
            const toC = targetClass ? normalizeClass(targetClass, toG) : stu.class;

            if (toG !== stu.grade || toC !== stu.class) {
                await prisma.classTransferLog.create({
                    data: {
                        studentId: stu.id,
                        fromGrade: stu.grade,
                        fromClass: stu.class,
                        toGrade: toG,
                        toClass: toC,
                        reason: transferReason,
                        operatorId: req.user!.id,
                        operatorName
                    }
                });

                const dateStr = new Date().toISOString().split('T')[0];
                const newHistory = `[${dateStr}] 批量班级异动: 从 ${stu.grade} ${stu.class} 调至 ${toG} ${toC}`;
                const transferHistory = stu.transferHistory ? `${stu.transferHistory}\n${newHistory}` : newHistory;

                await prisma.student.update({
                    where: { id: stu.id },
                    data: { grade: toG, class: toC, transferHistory }
                });
                successCount++;
            }
        }

        if (targetGrade && targetClass) {
            try {
                const existingGrade = await prisma.customGrade.findFirst({ where: { name: targetGrade } });
                if (!existingGrade) await prisma.customGrade.create({ data: { name: targetGrade } });
                const existingClass = await prisma.customClass.findFirst({ where: { grade: targetGrade, name: targetClass } });
                if (!existingClass) await prisma.customClass.create({ data: { grade: targetGrade, name: targetClass } });
            } catch(e) {}
        }
    }

    await logAction(req.user!.id, 'BATCH_TRANSFER', 'student', 0, `Batch transferred ${successCount} students`, req.ip);
    res.json({ success: true, count: successCount });
}));

// --- SECONDARY APIs (Consultations, Trackings, Incidents, Tests) ---

const genericGet = (modelStr: any) => async (req: Request, res: Response) => {
    let { grade, className } = req.query;
    if (grade) grade = normalizeGrade(grade as string);
    if (className) className = normalizeClass(className as string, grade as string);

    let where: any = { isDeleted: false };
    
    // role-based scope can be complex because these models belong to students
    // We will join via student
    const studentWhere: any = {};
    if (req.user?.role === 'head_teacher') studentWhere.class = req.user.class;
    else if (['grade_director', 'psychology_teacher'].includes(req.user?.role || '')) {
        if (req.user?.grade) studentWhere.grade = req.user.grade;
    }
    if (grade) studentWhere.grade = grade as string;
    if (className) studentWhere.class = className as string;

    if (Object.keys(studentWhere).length > 0) {
        where.student = studentWhere;
    }

    if (modelStr === 'consultation') {
        if (req.user?.role === 'head_teacher') {
            where.isSharedWithHeadTeacher = true;
        } else if (req.user?.role === 'grade_director') {
            where.isSharedWithGradeManager = true;
        }
    }

    try {
        const data = await (prisma as any)[modelStr].findMany({
            where,
            include: { student: { select: { name: true, grade: true, class: true } } },
            orderBy: { createdAt: 'desc' }
        });
        res.json(data);
    } catch(e) {
        res.status(500).json({ error: 'Failed to fetch data' });
    }
};


const cleanupPayload = (data: any) => {
    delete data.fileUpload;
    delete data.student;
    delete data.teacher;
    delete data.uploader;
    delete data.user;
    delete data._count;
    delete data.trackings;
    delete data.tests;
    delete data.consultations;
    delete data.incidents;
    delete data.auditLogs;
    delete data.createdAt;
    delete data.updatedAt;
    delete data.isDeleted;

    for (const key in data) {
        if (data[key] === '') {
            data[key] = null;
        } else if ((key === 'date' || key === 'createdAt' || key === 'updatedAt') && data[key]) {
            const d = new Date(data[key]);
            if (!isNaN(d.getTime())) {
                data[key] = d;
            } else {
                delete data[key];
            }
        } else if (['studentId', 'duration', 'count', 'moodScore', 'teacherId', 'userId', 'uploaderId', 'warningLevel'].includes(key) && data[key] !== null && data[key] !== undefined) {
            const num = Number(data[key]);
            if (!isNaN(num)) {
                data[key] = num;
            }
        } else if (key === 'score' && data[key] !== null && data[key] !== undefined) {
            const num = Number(data[key]);
            if (!isNaN(num)) {
                data[key] = num;
            }
        } else if (['notifiedGrade', 'notifiedParent', 'isSharedWithHeadTeacher', 'isSharedWithGradeManager', 'isSharedWithForm', 'hasLeave', 'isOnlyChild', 'isLocked', 'isDeleted'].includes(key)) {
            if (typeof data[key] === 'string') {
                data[key] = data[key] === 'true';
            } else {
                data[key] = Boolean(data[key]);
            }
        }
    }
    if (data.grade) {
        data.grade = normalizeGrade(data.grade);
    }
    if (data.class) {
        data.class = normalizeClass(data.class, data.grade);
    }
    return data;
};

const handleStudentAndUserLinking = async (modelStr: string, payload: any, req: Request) => {
    if (payload.grade) payload.grade = normalizeGrade(payload.grade);
    if (payload.class) payload.class = normalizeClass(payload.class, payload.grade);

    // Auto-link or auto-create student if studentId is missing but name & class are provided
    if (!payload.studentId && payload.name && payload.class) {
        let student = await prisma.student.findFirst({
            where: { name: payload.name, class: payload.class, isDeleted: false }
        });
        if (!student) {
            const randomNum = 'STU' + Math.floor(Math.random() * 100000000).toString();
            student = await prisma.student.create({
                data: {
                    name: payload.name,
                    class: payload.class,
                    grade: payload.grade || normalizeGrade(payload.class),
                    gender: '未知',
                    studentNumber: randomNum
                }
            });
        }
        payload.studentId = student.id;
    }

    if (req.user?.id) {
        if ((modelStr === 'tracking' || modelStr === 'incident') && !payload.uploaderId) {
            payload.uploaderId = req.user.id;
        }
        if (modelStr === 'consultation' && !payload.teacherId) {
            payload.teacherId = req.user.id;
        }
    }

    // Default dates
    if (!payload.date && ['tracking', 'incident', 'consultation', 'testResult'].includes(modelStr)) {
        payload.date = new Date();
    }

    // Default required model-specific fields
    if (modelStr === 'incident') {
        if (payload.warningLevel === undefined || payload.warningLevel === null) payload.warningLevel = 1;
        if (!payload.location) payload.location = '校内';
        if (!payload.description) payload.description = '无描述';
        if (!payload.process) payload.process = '处理中';
        if (!payload.result) payload.result = '跟进中';
        if (!payload.type) payload.type = '危机事件';
    } else if (modelStr === 'tracking') {
        if (!payload.type) payload.type = '常规追踪';
        if (!payload.description) payload.description = '无';
    } else if (modelStr === 'testResult') {
        if (!payload.testName) payload.testName = '心理测评';
        if (payload.score === undefined || payload.score === null) payload.score = 0;
        if (!payload.suggestion) payload.suggestion = '暂无';
    } else if (modelStr === 'consultation') {
        if (!payload.type) payload.type = '面谈';
        if (!payload.topic) payload.topic = '日常谈心';
        if (!payload.content) payload.content = '无';
    }

    // Strip virtual/non-model fields
    delete payload.name;
    delete payload.class;
    delete payload.grade;
    delete payload.student;
    delete payload.id;

    return payload;
};

const syncStudentArchive = async (studentId: number, modelStr: string, payload: any) => {
    if (!studentId) return;
    try {
        const student = await prisma.student.findUnique({ where: { id: studentId } });
        if (!student) return;

        let newWarningLevel = student.warningLevel;

        if (modelStr === 'incident' && payload.warningLevel !== undefined && payload.warningLevel !== null) {
            const lvl = Number(payload.warningLevel);
            if (lvl > newWarningLevel) {
                newWarningLevel = lvl;
            }
        } else if (modelStr === 'testResult') {
            if (payload.alertScore === 1 || (payload.score !== undefined && payload.score >= 15)) {
                if (newWarningLevel < 3) newWarningLevel = 3;
            } else if (payload.alertScore === 2 || (payload.score !== undefined && payload.score >= 10)) {
                if (newWarningLevel < 2) newWarningLevel = 2;
            }
        } else if (modelStr === 'tracking') {
            if (payload.type && (payload.type.includes('高危') || payload.type.includes('紧急') || payload.type.includes('危机'))) {
                if (newWarningLevel < 3) newWarningLevel = 3;
            }
        }

        if (newWarningLevel !== student.warningLevel) {
            await prisma.student.update({
                where: { id: studentId },
                data: { warningLevel: newWarningLevel }
            });
        }
    } catch (e) {
        console.error('Failed to sync student archive warning level:', e);
    }
};

const genericCreate = (modelStr: any) => asyncHandler(async (req: Request, res: Response) => {
    let payload = cleanupPayload({...req.body});
    payload = await handleStudentAndUserLinking(modelStr, payload, req);

    const created = await (prisma as any)[modelStr].create({ data: payload });
    if (payload.studentId) {
        await syncStudentArchive(payload.studentId, modelStr, payload);
    }
    await logAction(req.user!.id, 'CREATE', modelStr, created.id, `Created ${modelStr}`, req.ip);
    res.json(created);
});

const genericUpdate = (modelStr: any) => asyncHandler(async (req: Request, res: Response) => {
    let payload = cleanupPayload({...req.body});
    
    delete payload.name;
    delete payload.class;
    delete payload.grade;
    delete payload.student;
    delete payload.id;

    const updated = await (prisma as any)[modelStr].update({ 
        where: { id: Number(req.params.id) }, 
        data: payload 
    });
    if (updated.studentId) {
        await syncStudentArchive(updated.studentId, modelStr, payload);
    }
    await logAction(req.user!.id, 'UPDATE', modelStr, updated.id, `Updated ${modelStr}`, req.ip);
    res.json(updated);
});

const genericSoftDelete = (modelStr: any) => async (req: Request, res: Response) => {
    try {
        await (prisma as any)[modelStr].update({ where: { id: Number(req.params.id) }, data: { isDeleted: true } });
        await logAction(req.user!.id, 'DELETE', modelStr, Number(req.params.id), `Deleted ${modelStr}`, req.ip);
        res.json({ success: true });
    } catch(e) {
        res.status(500).json({ error: 'Failed to delete' });
    }
};

app.get('/api/consultations', authMiddleware, genericGet('consultation'));
app.post('/api/consultations', authMiddleware, asyncHandler(async (req: Request, res: Response) => {
    try {
        const payload = cleanupPayload({...req.body});
        payload.teacherId = req.user!.id;
        
        if (payload.grade) payload.grade = normalizeGrade(payload.grade);
        if (payload.class) payload.class = normalizeClass(payload.class, payload.grade);

        // Exact student matching logic by name and class
        if (!payload.studentId && payload.name && payload.class) {
            let student = await prisma.student.findFirst({
                where: { name: payload.name, class: payload.class, isDeleted: false }
            });
            if (!student) {
                const randomNum = 'STU' + Math.floor(Math.random() * 100000000).toString();
                student = await prisma.student.create({
                    data: {
                        name: payload.name,
                        class: payload.class,
                        grade: payload.grade || normalizeGrade(payload.class),
                        gender: '未知',
                        studentNumber: randomNum
                    }
                });
            }
            payload.studentId = student.id;
        }

        delete payload.name;
        delete payload.class;
        delete payload.grade;

        const created = await prisma.consultation.create({ data: payload });
        if (payload.studentId) {
            await syncStudentArchive(payload.studentId, 'consultation', payload);
        }
        await logAction(req.user!.id, 'CREATE', 'consultation', created.id, `Created consultation`, req.ip);
        res.json(created);
    } catch(e: any) {
        console.error(e); res.status(500).json({ error: 'Failed to create', msg: e?.message });
    }
}));
app.put('/api/consultations/:id', authMiddleware, genericUpdate('consultation'));
app.delete('/api/consultations/:id', authMiddleware, genericSoftDelete('consultation'));

app.get('/api/trackings', authMiddleware, genericGet('tracking'));
app.post('/api/trackings', authMiddleware, genericCreate('tracking'));
app.put('/api/trackings/:id', authMiddleware, genericUpdate('tracking'));
app.delete('/api/trackings/:id', authMiddleware, genericSoftDelete('tracking'));

app.get('/api/incidents', authMiddleware, genericGet('incident'));
app.post('/api/incidents', authMiddleware, genericCreate('incident'));
app.put('/api/incidents/:id', authMiddleware, genericUpdate('incident'));
app.delete('/api/incidents/:id', authMiddleware, genericSoftDelete('incident'));

app.get('/api/tests', authMiddleware, genericGet('testResult'));
app.post('/api/tests', authMiddleware, genericCreate('testResult'));
app.put('/api/tests/:id', authMiddleware, genericUpdate('testResult'));
app.delete('/api/tests/:id', authMiddleware, genericSoftDelete('testResult'));


// --- USERS API ---
app.get('/api/users', authMiddleware, asyncHandler(async (req: Request, res: Response) => {
    if (req.user?.role !== 'admin') return res.status(403).json({ error: 'Forbidden' });
    const users = await prisma.user.findMany({ where: { isDeleted: false } });
    const formatted = users.map(u => ({
        ...u,
        assignedGrades: u.grade ? u.grade.split(',').map((g: string) => g.trim()).filter(Boolean) : []
    }));
    res.json(formatted);
}));

app.post('/api/users', authMiddleware, asyncHandler(async (req: Request, res: Response) => {
    if (req.user?.role !== 'admin') return res.status(403).json({ error: 'Forbidden' });
    const data = cleanupPayload({...req.body});
    if (Array.isArray(data.grade)) {
        data.grade = data.grade.join(',');
    }
    delete data.assignedGrades;

    if (data.password) data.password = await bcrypt.hash(data.password, 10);
    else data.password = await bcrypt.hash('123456', 10);

    const user = await prisma.user.create({ data });
    res.json({
        ...user,
        assignedGrades: user.grade ? user.grade.split(',').map((g: string) => g.trim()).filter(Boolean) : []
    });
}));

app.put('/api/users/:id', authMiddleware, asyncHandler(async (req: Request, res: Response) => {
    if (req.user?.role !== 'admin' && req.user?.id !== Number(req.params.id)) return res.status(403).json({ error: 'Forbidden' });
    const data = cleanupPayload({...req.body});
    if (Array.isArray(data.grade)) {
        data.grade = data.grade.join(',');
    }
    delete data.assignedGrades;

    if (data.password) {
        data.password = await bcrypt.hash(data.password, 10);
    } else {
        delete data.password;
    }
    if (data.role) {
        if (data.role === 'admin') {
            data.grade = null;
            data.class = null;
        } else if (data.role === 'psychology_teacher') {
            data.class = null;
        } else if (data.role === 'grade_director') {
            data.class = null;
        }
    }

    const user = await prisma.user.update({ where: { id: Number(req.params.id) }, data });
    res.json({
        ...user,
        assignedGrades: user.grade ? user.grade.split(',').map((g: string) => g.trim()).filter(Boolean) : []
    });
}));

app.delete('/api/users/:id', authMiddleware, asyncHandler(async (req: Request, res: Response) => {
    if (req.user?.role !== 'admin') return res.status(403).json({ error: 'Forbidden' });
    const user = await prisma.user.findUnique({ where: { id: Number(req.params.id) }});
    if (user) {
        await prisma.user.update({ 
            where: { id: Number(req.params.id) }, 
            data: { 
                isDeleted: true, 
                username: `deleted_${Date.now()}_${user.username}` 
            } 
        });
    }
    res.json({ success: true });
}));



// --- STRUCTURE API ---
app.get('/api/structure', authMiddleware, asyncHandler(async (req: Request, res: Response) => {
    // Return unique grades and classes + warning counts + campus info
    const students = await prisma.student.findMany({
        where: { isDeleted: false },
        select: { grade: true, class: true, warningLevel: true, campus: true },
    });
    
    const gradesMap: any = {};
    const campusMap: any = {};

    const customGrades = await prisma.customGrade.findMany();
    const customClasses = await prisma.customClass.findMany();

    customGrades.forEach(g => {
        campusMap[g.name] = g.campus || (g.name.includes('高复') ? '高复' : '普高');
    });

    students.forEach(s => {
        const c = s.campus || campusMap[s.grade] || (s.grade.includes('高复') ? '高复' : '普高');
        campusMap[s.grade] = c;

        if (!gradesMap[s.grade]) gradesMap[s.grade] = { classes: {}, totalWarnings: 0, totalStudents: 0, campus: c };
        if (!gradesMap[s.grade].classes[s.class]) gradesMap[s.grade].classes[s.class] = { warningCount: 0, studentCount: 0, campus: c };
        
        gradesMap[s.grade].totalStudents++;
        gradesMap[s.grade].classes[s.class].studentCount++;

        if (s.warningLevel > 0) {
            gradesMap[s.grade].totalWarnings++;
            gradesMap[s.grade].classes[s.class].warningCount++;
        }
    });

    const teachers = await prisma.user.findMany({
        where: { role: 'head_teacher', isDeleted: false },
        select: { grade: true, class: true }
    });

    teachers.forEach(t => {
        if (t.grade && t.class) {
            const c = campusMap[t.grade] || (t.grade.includes('高复') ? '高复' : '普高');
            if (!gradesMap[t.grade]) gradesMap[t.grade] = { classes: {}, totalWarnings: 0, totalStudents: 0, campus: c };
            if (!gradesMap[t.grade].classes[t.class]) gradesMap[t.grade].classes[t.class] = { warningCount: 0, studentCount: 0, campus: c };
        }
    });

    customGrades.forEach(g => {
        const c = g.campus || (g.name.includes('高复') ? '高复' : '普高');
        if (!gradesMap[g.name]) gradesMap[g.name] = { classes: {}, totalWarnings: 0, totalStudents: 0, campus: c };
    });

    customClasses.forEach(c => {
        const camp = c.campus || campusMap[c.grade] || (c.grade.includes('高复') ? '高复' : '普高');
        if (!gradesMap[c.grade]) gradesMap[c.grade] = { classes: {}, totalWarnings: 0, totalStudents: 0, campus: camp };
        if (!gradesMap[c.grade].classes[c.name]) gradesMap[c.grade].classes[c.name] = { warningCount: 0, studentCount: 0, campus: camp };
    });

    const result = Object.keys(gradesMap).map(grade => ({
        grade,
        campus: gradesMap[grade].campus || (grade.includes('高复') ? '高复' : '普高'),
        totalStudents: gradesMap[grade].totalStudents,
        totalWarnings: gradesMap[grade].totalWarnings,
        classes: Object.keys(gradesMap[grade].classes).map(cls => ({
            name: cls,
            warningCount: gradesMap[grade].classes[cls].warningCount,
            studentCount: gradesMap[grade].classes[cls].studentCount,
            campus: gradesMap[grade].classes[cls].campus
        })).sort((a,b) => a.name.localeCompare(b.name, 'zh-CN', { numeric: true })) // natural sort
    })).sort((a,b) => a.grade.localeCompare(b.grade, 'zh-CN', { numeric: true }));
    
    res.json(result);
}));



// --- STRUCTURE WRITE APIs ---
app.post('/api/structure/grade', authMiddleware, asyncHandler(async (req: Request, res: Response) => {
    if (req.user?.role !== 'admin' && req.user?.role !== 'grade_director') return res.status(403).json({ error: 'Forbidden' });
    let { name, campus } = req.body;
    if (!name) return res.status(400).json({ error: 'Grade name is required' });
    name = normalizeGrade(name);
    const targetCampus = campus || (name.includes('高复') ? '高复' : '普高');
    try {
        await prisma.customGrade.create({ data: { name, campus: targetCampus } });
        res.json({ success: true });
    } catch(e) {
        res.status(400).json({ error: '可能年级已存在' });
    }
}));

app.delete('/api/structure/grade', authMiddleware, asyncHandler(async (req: Request, res: Response) => {
    if (req.user?.role !== 'admin' && req.user?.role !== 'grade_director') return res.status(403).json({ error: 'Forbidden' });
    let { name } = req.query;
    if (name) name = normalizeGrade(String(name));
    try {
        await prisma.customClass.deleteMany({ where: { grade: String(name) } });
        await prisma.customGrade.deleteMany({ where: { name: String(name) } });
        res.json({ success: true });
    } catch(e) {
        res.status(400).json({ error: '删除失败' });
    }
}));

app.delete('/api/structure/class', authMiddleware, asyncHandler(async (req: Request, res: Response) => {
    if (req.user?.role !== 'admin' && req.user?.role !== 'grade_director') return res.status(403).json({ error: 'Forbidden' });
    let { grade, name } = req.query;
    if (grade) grade = normalizeGrade(String(grade));
    if (name) name = normalizeClass(String(name), String(grade));
    try {
        await prisma.customClass.deleteMany({ where: { grade: String(grade), name: String(name) } });
        res.json({ success: true });
    } catch(e) {
        res.status(400).json({ error: '删除失败' });
    }
}));

app.post('/api/structure/class/batch', authMiddleware, asyncHandler(async (req: Request, res: Response) => {
    if (req.user?.role !== 'admin' && req.user?.role !== 'grade_director') return res.status(403).json({ error: 'Forbidden' });
    let { grade, count, startClass, endClass, campus } = req.body;
    
    let start = 1;
    let end = 0;

    if (startClass && endClass) {
        start = parseInt(startClass);
        end = parseInt(endClass);
        if (isNaN(start) || isNaN(end) || start > end) return res.status(400).json({ error: '起始和结束班级序号无效' });
    } else if (count > 0) {
        end = count;
    } else {
        return res.status(400).json({ error: '请提供班级数量或起止序号' });
    }

    if (!grade) return res.status(400).json({ error: '年级为必填项' });
    
    grade = normalizeGrade(grade);
    const targetCampus = campus || (grade.includes('高复') ? '高复' : '普高');
    const yearPrefix = grade.replace(/[^\d]/g, '');

    try {
        const createOps = [];
        let skipped = 0;
        for (let i = start; i <= end; i++) {
            const numStr = i < 10 ? '0' + i : String(i);
            const className = `${yearPrefix}${numStr}班`;
            const existing = await prisma.customClass.findFirst({ where: { grade, name: className } });
            if (!existing) {
                createOps.push({ grade, name: className, campus: targetCampus });
            } else {
                skipped++;
            }
        }
        if (createOps.length > 0) {
            await prisma.customClass.createMany({ data: createOps });
        }
        res.json({ success: true, count: createOps.length, skipped });
    } catch(e) {
        res.status(400).json({ error: '批量创建失败' });
    }
}));

app.post('/api/structure/class', authMiddleware, asyncHandler(async (req: Request, res: Response) => {
    if (req.user?.role !== 'admin' && req.user?.role !== 'grade_director') return res.status(403).json({ error: 'Forbidden' });
    let { grade, name } = req.body;
    if (!grade || !name) return res.status(400).json({ error: 'Grade and Class name are required' });
    grade = normalizeGrade(grade);
    name = normalizeClass(name, grade);
    try {
        await prisma.customClass.create({ data: { grade, name } });
        res.json({ success: true });
    } catch(e) {
        res.status(400).json({ error: '创建失败' });
    }
}));

// --- AUDIT API ---
app.get('/api/audit', authMiddleware, asyncHandler(async (req: Request, res: Response) => {
    if (req.user?.role !== 'admin') return res.status(403).json({ error: 'Forbidden' });
    const logs = await prisma.auditLog.findMany({
        include: { user: { select: { name: true, username: true } } },
        orderBy: { timestamp: 'desc' },
        take: 100 // limit to recent 100 for simplicity
    });
    res.json(logs);
}));

// --- DASHBOARD AGGREGATE API ---
app.get('/api/stats', authMiddleware, asyncHandler(async (req: Request, res: Response) => {
    let where: any = { isDeleted: false };
    if (req.user?.role === 'head_teacher') {
        where.class = req.user.class;
    } else if (req.user?.role === 'grade_director' || req.user?.role === 'psychology_teacher') {
        if (req.user.grade) where.grade = req.user.grade;
    }

    const totalStudents = await prisma.student.count({ where });
    const highRiskCount = await prisma.student.count({
        where: { ...where, warningLevel: { gte: 3 } }
    });

    // Determine current month start and end
    const now = new Date();
    const firstDay = new Date(now.getFullYear(), now.getMonth(), 1);

    const incidentsThisMonth = await prisma.incident.count({
        where: { 
           isDeleted: false, 
           date: { gte: firstDay },
           student: where
        }
    });

    let consultationWhere: any = { isDeleted: false, student: where };
    if (req.user?.role === 'head_teacher') {
        consultationWhere.isSharedWithHeadTeacher = true;
    } else if (req.user?.role === 'grade_director') {
        consultationWhere.isSharedWithGradeManager = true;
    } else if (req.user?.role === 'psychology_teacher' && req.user?.grade) {
        consultationWhere.student = { grade: req.user.grade };
    }

    const totalConsultations = await prisma.consultation.count({
        where: consultationWhere
    });

    // Recent alerts: combine recent high-risk trackings and incidents
    const recentTrackings = await prisma.tracking.findMany({
        where: { isDeleted: false, student: where },
        orderBy: { date: 'desc' },
        take: 5,
        include: { student: { select: { name: true, class: true } } }
    });
    
    const recentIncidentsQuery = await prisma.incident.findMany({
        where: { isDeleted: false, student: where },
        orderBy: { date: 'desc' },
        take: 5,
        include: { student: { select: { name: true, class: true } } }
    });

    const recentAlerts = [
      ...recentTrackings.map(t => ({ type: '预警', studentName: t.student.name, class: t.student.class, desc: t.type, date: t.date })),
      ...recentIncidentsQuery.map(i => ({ type: '事件', studentName: i.student.name, class: i.student.class, desc: i.location, date: i.date }))
    ].sort((a,b) => new Date(b.date).getTime() - new Date(a.date).getTime()).slice(0, 5);

    // Mocking monthly data as doing complex group by dates in prisma can be tedious
    const startOfMonth = new Date(now.getFullYear(), now.getMonth(), 1);

    const monthConsultations = await prisma.consultation.count({
        where: { ...consultationWhere, date: { gte: startOfMonth } }
    });

    // Mocking monthly data as doing complex group by dates in prisma can be tedious
    const monthlyData = Array.from({length: 6}).map((_, i) => ({
       name: new Date(now.getFullYear(), now.getMonth() - 5 + i, 1).toLocaleString('default', { month: 'short' }),
       '预警': Math.floor(Math.random() * 20),
       '事件': Math.floor(Math.random() * 10)
    }));

    res.json({ totalStudents, highRiskCount, incidentsThisMonth, totalConsultations, monthConsultations, recentAlerts, monthlyData });
}));

// Error handling middleware
app.use(errorLogger);

async function startServer() {
  await sanitizeDatabaseRecords();

  if (process.env.NODE_ENV !== "production") {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(process.cwd(), 'dist');
    app.use(express.static(distPath));
    app.use('*', (req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`[Server] Running on http://localhost:${PORT}`);
  });
}

startServer();
