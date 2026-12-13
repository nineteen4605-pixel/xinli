# 文郡洋沙湖中学心理健康管理平台嵌入智慧校园平台融合开发文档

> **文档状态**：V1.0（基于心理平台现有生产架构编制，智慧校园侧具体协议/库表待补充后定版 V1.1）  
> **适用对象**：智慧校园平台架构师、前后端开发工程师、心理平台研发与运维团队  
> **核心融合原则**：
> 1. **功能重复项以智慧校园平台为准**（认证、组织、学籍主数据、走班调班源头、消息推送通道、基础审计、文件存储等下沉/复用智慧校园底座）。
> 2. **心理特有业务以心理平台为主**（专业量表测评、3秒微上报、风险线索研判、个案干预、心理咨询隐私隔离、两级解密审批、AI 去标识化网关等保留在心理域内闭环）。
> 3. **隐私强隔离与 Fail-Closed 原则**：心理临床诊疗数据绝不向智慧校园通用表反向明文同步；未获授权的班主任/年级主任跨班查看必须保持服务端脱敏；严禁任何流程自动修改学生官方风险等级（`warningLevel`）。

---

## ⚠️ 前置说明：当前环境未检测到智慧校园项目信息

在编制本文档时，已检索当前工作区，**未发现智慧校园平台的代码仓库、接口文档或数据库 Schema**。  
因此本文档已完成：
1. 心理平台现有全部模块、数据模型（MySQL + Prisma）、API 路由、RBAC 权限及安全合规链路的完整盘点；
2. 基于标准 K12 智慧校园底座能力的**去重划分矩阵、数据主权边界、业务链路融合方案与适配器接口契约**。

**待您提供智慧校园侧以下信息后，可直接将文中 `[待智慧校园侧对齐]` 占位项替换为精确字段与 URL：**
- 智慧校园技术栈（后端框架、数据库类型、前端框架/微前端方案如 qiankun / iframe / 同仓合并）
- 统一身份认证协议（OAuth2 / OIDC / CAS / JWT 共享公钥 / Header 透传）及用户/角色数据结构
- 学生学籍表、年级/班级/走班组织架构表、教师任课/班主任关系表的字段定义或同步接口/Webhook
- 智慧校园统一消息中心/待办中心/审批引擎/审计日志接口规范

---

## 一、总体架构与功能去重边界矩阵

### 1.1 融合架构定位

推荐采用 **“底座复用 + 心理域独立演进（Modular Monolith / 独立微服务 + 微前端/子路由嵌入）”** 架构：

```text
┌─────────────────────────────────────────────────────────────────────────┐
│                        智慧校园平台（宿主 / 底座）                          │
│  [统一门户 & 菜单]  [SSO 单点登录]  [组织/年级/班级/选课走班]  [学籍主数据]   │
│  [统一消息/待办推送]     [全局安全审计归档]      [统一对象存储 OSS]         │
└───────────────┬──────────────────────┬───────────────────────┬──────────┘
                │ 1. SSO Token/身份上下文 │ 2. 学籍/调班/组织同步   │ 3. 消息/待办回推
                ▼                      ▼                       ▼
┌─────────────────────────────────────────────────────────────────────────┐
│                    心理健康管理平台（嵌入式业务域）                         │
│  [Identity & Scope Adapter]   [Student Master Sync]   [Notify Bridge]   │
├─────────────────────────────────────────────────────────────────────────┤
│  核心自研心理专业模块（严守隐私隔离边界）：                                 │
│  • 一生一策心理隐私扩展档案 & 服务端动态脱敏引擎                            │
│  • 3秒日常微上报 → 同年级心理老师真实队列 → 转个案/转任务/闭环              │
│  • 风险线索中心 (RiskSignal) → 专业评估 (AssessmentRecord) → 等级留痕      │
│  • 风险个案 (RiskCase) → 干预任务 (InterventionTask) → 跟进日志 (CaseLog)  │
│  • 标准化心理量表测评 (SCL-90/MSSMHS 等) & 学生端答题                      │
│  • 心理咨询室笔录 vs 班主任谈心谈话 双轨隔离 (Consultation)                │
│  • 防标签化两级档案解密审批流 (ArchiveAccessRequest, 7天限时授权)          │
│  • 心理预约排班与紧急介入锁班 (Appointment) / 危机 SOP (Incident)          │
│  • AI 去标识化数据网关 (aiDataGateway) & 分众研判摘要 (AiAnalysisRecord)   │
└─────────────────────────────────────────────────────────────────────────┘
```

### 1.2 功能去重与归属矩阵

| 功能域 | 心理平台现有实现 | 融合后主责方 | 处置策略与衔接方式 |
| :--- | :--- | :--- | :--- |
| **登录认证与会话** | `POST /api/auth/login` + 本地 JWT | **智慧校园为准** | 下线心理独立登录页（保留管理员应急通道/学生测评免登码）；接入智慧校园 SSO/JWT 验签适配器 |
| **账号与基础用户管理** | `/users`、`User` 表 | **智慧校园为准** | 隐藏心理独立“用户管理”增删改入口；通过主数据同步或按需 JIT 映射生成本地 `User` 镜像，仅在心理端维护**心理专项角色/负责年级范围**补充配置 |
| **校区/年级/班级架构** | `/structure`、`Grade`/`Class`/`CustomGrade`/`CustomClass` | **智慧校园为准** | 下线心理独立建年级/建班入口；消费智慧校园组织树（含普高/高复校区、届别、行政班、走班教学班） |
| **选课走班与调班执行** | `/transfers`、`POST /api/students/:id/transfer` | **智慧校园为准** | 调班操作统一在智慧校园教务/走班模块完成；智慧校园通过事件/Webhook/定时增量同步通知心理平台，心理平台**自动写入 `ClassTransferLog` 并触发防标签化隐私隔离** |
| **学生基础学籍档案** | `Student` 基础字段（学号/姓名/性别/年级/班级/身份证/照片/监护人/地址/走读/休学） | **智慧校园为准** | 学籍主字段在心理端改为**只读**，以智慧校园主数据为单一事实来源（SSOT） |
| **学生心理扩展档案（一生一策）** | `Student` 心理隐私字段（预警等级/风险因素/病史/精神史/自杀风险/生活事件/诊疗记录等） | **心理平台为主** | 独立存储于心理库表，**严禁反向同步明文至智慧校园通用学籍库** |
| **全局消息通知与未读提醒** | `MainLayout` 铃铛 + `Notification` 表 + 3秒轮询 | **智慧校园为准（双通道融合）** | 保留心理库 `Notification` 作为业务留痕与幂等去重源（`dedupeKey`），通过 `NotificationBridge` 同步推送至智慧校园统一消息/待办中心（支持卡片直达心理业务路由） |
| **基础系统审计日志** | `/audit`、`AuditLog` 表 | **双层协同（智慧校园汇总 + 心理专项留存）** | 普通登录/菜单审计走智慧校园；心理敏感操作（查看脱敏/解密档案、两级审批、改风险等级、AI 调用、导出）**强制落心理 `AuditLog`**，同时可异步上报摘要事件至智慧校园安全审计中心 |
| **文件与图片上传** | `POST /api/upload`（当前内存转 Base64 存库） | **智慧校园为准（可选加密存储）** | 常规学生头像直接引用智慧校园照片 URL；心理敏感附件（医院诊断证明、安全协议等）接入智慧校园私有加密 OSS（签发短时访问凭证，禁公网裸链） |
| **工作台首页与导航壳** | `MainLayout` + `RoleWorkbenches` | **壳层归智慧校园，工作台卡片融合** | 嵌入模式隐藏心理左侧栏与顶栏（`embed=true`）；心理角色工作台（班主任 3秒微上报、心理老师待办队列、领导看板）作为智慧校园门户组件或二级子应用挂载 |
| **3秒日常微上报与跟进队列** | `QuickReportForm`、`ObservationRecord`、`ObservationFollowUp` | **心理平台为主** | 保留全链路；可向智慧校园班主任首页提供快捷上报入口微件 |
| **风险线索与专业评估** | `/risk-signals`、`RiskSignal`、`AssessmentRecord` | **心理平台为主** | 完整保留；可接收智慧校园外部异常线索（如考勤异常/请假/违纪/成绩断崖）作为 `RiskSignal` 来源（**仅生成线索，绝不自动改预警等级**） |
| **预警中心、风险个案与干预任务** | `/warnings`、`RiskCase`、`InterventionTask`、`CaseLog`、`RiskLevelHistory` | **心理平台为主** | 完整保留；干预任务可同步为智慧校园个人待办提醒 |
| **风险时间轴、趋势、证据与异常检测** | `StudentRiskTimeline` / `Trend` / `Evidence` / `Anomalies` | **心理平台为主** | 完整保留，强绑定心理 RBAC 分级脱敏规则 |
| **标准化心理量表测评** | `/tests`、`/assessment/fill/:scaleId`、`TestResult` | **心理平台为主** | 完整保留；学生答题入口可嵌入智慧校园学生端/微信小程序并免重复填学号 |
| **心理咨询室记录 & 谈心谈话** | `/consultations`、`Consultation`（`counseling`/`talk` 双轨） | **心理平台为主** | 完整保留；`counseling` 临床笔录严格物理/逻辑隔离 |
| **防标签化两级解密审批流** | `DecryptionAndArchiveFlow`、`ArchiveAccessRequest` | **心理平台为主** | 保留核心两级审批状态机（同年级心理老师初审 → 管理员/德育主任终审 → 7天限时授权）；待办通知接入智慧校园待办中心 |
| **心理预约排班 & 紧急介入** | `Appointment`、`RoleWorkbenches` 排班视图 | **心理平台为主** | 完整保留；与智慧校园课表节次（上午/下午/晚间 45 分钟节次）保持一致 |
| **危机事件与 SOP / 高危跟踪** | `/incidents`、`/tracking`、`Incident`、`Tracking` | **心理平台为主** | 完整保留；危机事件上报可触发智慧校园紧急告警通道 |
| **AI 去标识化网关与研判摘要** | `/ai-config`、`AiConfig`、`AiAnalysisRecord`、`aiDataGateway` | **心理平台为主** | 完整保留；若智慧校园提供校内统一大模型网关，只需在 `AiConfig` 中配置校内 BaseURL，**绝不绕过心理侧 `aiDataGateway` 的去标识化与 SSRF 校验** |

---

## 二、核心基础链路融合设计

### 2.1 身份认证与单点登录（SSO）融合

#### 现状
心理平台当前采用本地账密登录（`POST /api/auth/login`），签发含 `{ id, username, role, name, grade, class }` 的 JWT，前端通过 `axiosInstance` 携带 `Authorization: Bearer <token>`。

#### 融合改造方案（Adapter 模式）
在 `server.ts` 中新增可插拔认证中间件 `campusAuthBridgeMiddleware`，支持两种部署形态：

1. **方案 A：智慧校园网关统一透传 / OIDC Token 验签（推荐）**
   - 智慧校园前端/网关在请求 `/api/psy/*`（原 `/api/*` 挂载到子前缀）时携带智慧校园 `Authorization: Bearer <campus_jwt>` 或统一 SSO Ticket。
   - 心理后端通过智慧校园公钥（JWKS）/内网 `introspect` 接口校验身份，获取 `campusUserId`、`employeeNo/username`、`name`、`campusRoles`、`managedGrades`、`managedClasses`。
   - 心理后端根据 `campusUserId` 查本地 `User` 映射表（新增 `externalUserId String? @unique`），完成**按需 JIT 同步**后，将标准化的 `req.user` 注入原有链路，**下游全部业务接口与 `rbacCore.cjs` 无需重写**。

2. **方案 B：独立部署 Token Exchange（跨域名/iframe 场景）**
   - 智慧校园生成一次性短时 `ssoCode`（有效期 ≤ 60 秒）重定向或 `postMessage` 给心理嵌入页。
   - 心理前端调用 `POST /api/auth/sso-exchange`，心理后端服务端向智慧校园内网接口换取用户信息并签发心理域会话 Token（或 HttpOnly Cookie）。

#### 账号禁用与登出联动
- 当智慧校园禁用/离职某教师账号时，通过 Webhook 或 Token 实时失效机制同步置位本地 `User.isLocked = true`，`authMiddleware` 拦截并返回 `401/403`。

---

### 2.2 角色体系与数据权限范围（RBAC）映射贯通

心理平台的权限核心在 `src/server/rbacCore.cjs`（单一事实来源），所有接口均依赖 `isFullBusinessRole`、`canAccessStudent`、`buildConsultationAccessWhere` 和 `normalizeGrade` / `normalizeClass`。

#### 角色映射表（智慧校园角色 → 心理平台角色）

| 智慧校园角色 / 岗位 `[待智慧校园侧对齐]` | 心理平台映射角色 (`role`) | 数据范围来源 | 权限边界说明 |
| :--- | :--- | :--- | :--- |
| 超级管理员 / 心理中心主任 | `admin` | 全校 | 全业务权限 + 两级解密终审 + 审计日志 + AI 配置 + 系统级归档 |
| 德育副校长 / 德育处主任 | `moral_leader` | 全校 | 全业务权限（`isFullBusinessRole=true`）+ 两级解密终审 + 审计日志 |
| 专职心理教师 | `psychology_teacher` | 智慧校园分管年级或心理扩展表 `assignedGrades` | 管辖年级内全部学生完整心理档案、3秒微上报接收与队列处置、两级解密**第一级初审**、风险线索评估、个案介入 |
| 年级主任 / 年级组长 | `grade_director` | 智慧校园任职年级 (`grade`) | 仅管辖年级摘要视图；**隐藏个体临床咨询记录、深度临床测评与高危私密正文**；不可接收 3秒微上报 |
| 班主任 | `head_teacher`（兼容 `homeroom_teacher`） | 智慧校园所带行政班 (`grade` + `class`) | 仅本班学生基础与共享信息；可提交 3秒微上报、谈心谈话 (`talk`)、档案解密申请；未获 7天解密授权前，**服务端强制脱敏敏感医疗/精神/临床字段** |
| 学生（智慧校园学生端/小程序） | `student`（新增或免登校验） | 仅本人 | 仅可访问分配给本人的量表答题页（`/assessment/fill/:scaleId`），提交时直接带入已认证学号，防止代填冒填 |

> **关键融合规则 — 多角色兼任（例如：某教师既是班主任，又兼任心理老师）**：  
> 同步映射时按心理业务权限优先级取最高合法角色，或扩展 `roles: string[]`；同时确保 `user.grade` 与 `user.class` 经由现有 `normalizeGrade` / `normalizeClass` 标准化，禁止直接做字符串 `includes` 匹配。

---

### 2.3 主数据同步与防标签化联动（核心融合点）

#### 1. 组织架构与学籍主数据同步
在心理库中为需要对接智慧校园的核心实体增加外部主数据映射字段（严格增量迁移，不破坏现有 MySQL 表结构）：

| 心理平台表 | 新增映射字段 | 主数据主权归属 | 同步策略 |
| :--- | :--- | :--- | :--- |
| `user` | `externalUserId String? @unique`, `departmentName String?`, `syncedAt DateTime?` | 智慧校园 | 登录时 JIT 同步 + 每日凌晨全量对账 + 组织变更 Webhook |
| `grade` | `externalGradeId String? @unique` | 智慧校园 | 组织变更 Webhook + 定时全量对账 |
| `class` | `externalClassId String? @unique`, `classType String @default("ADMIN")`（行政班/走班） | 智慧校园 | 组织变更 Webhook + 定时全量对账 |
| `student` | `externalStudentId String? @unique`, `enrollmentStatus String @default("ACTIVE")`（在读/休学/转出/毕业）, `syncedAt DateTime?` | 基础字段归智慧校园；心理扩展字段归心理平台 | 以 `externalStudentId` 为第一关联键、`studentNumber`（学号）为业务兜底唯一键进行 Upsert，**同步时严禁覆盖心理扩展字段** |

#### 2. 选课走班 / 调班事件 → 防标签化自动闭环（极其关键）
当智慧校园发生**学生分班、选课走班调整、跨班调动**时：

```text
智慧校园教务系统执行调班 (学生 S: 2601班 → 2605班)
   │
   ▼  Webhook / MQ / 增量同步任务触发
心理平台 StudentSyncService 检测到 (oldGrade, oldClass) !== (newGrade, newClass)
   │
   ├─ 1. 在同一事务中更新 Student.grade / Student.class / Student.headTeacher
   ├─ 2. 自动写入 ClassTransferLog (fromGrade, fromClass, toGrade, toClass, reason="智慧校园同步调班")
   ├─ 3. 自动废止原班主任对学生 S 尚未过期的临时档案调阅授权 (ArchiveAccessRequest → REVOKED)
   ├─ 4. 写 AuditLog (action="SYNC_CLASS_TRANSFER")
   └─ 5. 防标签化生效：新班主任立即可见学生 S 基础信息与日常谈心入口，但深度心理诊疗/病史自动保持脱敏锁定；
         若确需了解历史干预建议，须走标准【两级解密审批流】获取 7 天限时授权。
```

#### 3. 毕业归档联动
当智慧校园执行学年升级 / 毕业结转（某届标记 `isGraduated = true`）时，心理平台收到通知后将其标记为归档状态，冻结常规风险预警计算，仅保留合规审计查询入口（对应 `/api/graduated-archives`）。

---

### 2.4 跨系统业务链路贯通（端到端场景）

#### 链路 1：智慧校园班主任工作台 → 3秒微上报 → 心理老师闭环
1. **入口嵌入**：智慧校园班主任首页/班级管理页嵌入轻量入口按钮或微件（打开 `QuickReportForm` 或调用 `POST /api/psy/observations`）。
2. **事务闭环**：
   - 心理后端校验 `canAccessStudent(req.user, student)`，写入 `ObservationRecord`（**实名记录提交班主任，严禁匿名描述**）；
   - 按现有规则必要时生成 `RiskSignal`（**不自动更改 `Student.warningLevel`**）；
   - 通过标准化 grade scope 查找该学生同年级全部 `psychology_teacher`（不含跨年级心理老师、不含 `admin`/年级主任）；
   - 写入心理库 `Notification`（防重复 `dedupeKey`），并调用 `CampusNotifyBridge.push()` 推送至智慧校园站内信/企业微信/钉钉/App 提醒，点击卡片直达心理老师微上报队列；
   - 若该年级未配置心理老师，仍保存 `ObservationRecord`，并返回 `warning: "NO_PSYCHOLOGY_RECIPIENT", notificationRecipientCount: 0`，前端明确提示联系管理员。
3. **反馈回流**：心理老师在队列中执行【转咨询个案 / 转干预任务 / 添加跟进 / 关闭观察】后，写入 `ObservationFollowUp`，并反向推送脱敏进度通知给原上报班主任（**通知正文中严禁包含心理咨询私密内容**）。

#### 链路 2：防标签化两级档案解密审批 → 智慧校园统一待办
```text
班主任申请调阅 (POST /api/psy/students/:id/archive-access-requests)
   │  校验：仅班主任角色 + canAccessStudent + 防重复有效申请
   ▼
状态：PENDING_PSYCHOLOGY
   ├── 心理库写 Notification + 推智慧校园【待办】给同年级所有 psychology_teacher
   │
   ├── 若心理老师驳回 → REJECTED_PSYCHOLOGY → 通知申请人（终止）
   └── 若任意同年级心理老师通过 (POST .../psychology-review)
         ▼
       状态：PENDING_ADMIN
         ├── 心理库写 Notification + 推智慧校园【待办】给所有 admin / moral_leader
         │
         ├── 若终审驳回 → REJECTED_ADMIN → 同时通知申请人 + 初审心理老师（终止）
         └── 若任意终审人批准 (POST .../admin-review)
               ▼
             状态：APPROVED（approvedAt = now, expiresAt = approvedAt + 7 days）
               ├── 通知申请人并关闭智慧校园侧对应审批待办
               └── 申请人访问 GET /api/psy/students/:id 时，服务端实时校验 expiresAt > now 动态解除脱敏；到期自动失效，不依赖定时任务
```

#### 链路 3：智慧校园校园行为数据 → 心理风险线索聚合（单向赋能，人工研判）
若智慧校园已有考勤、请假/休学、德育违纪、学业成绩波动模块，可按需配置规则向心理平台推送外部预警线索：
- **接入接口**：`POST /api/psy/internal/risk-signals/ingest`（内网签名鉴权，服务间调用）
- **铁律约束**：外部线索仅写入 `RiskSignal`（`status = PENDING`）并进入心理老师研判池，**绝对禁止直接修改 `Student.warningLevel` 或自动立案 `RiskCase`**，必须经心理老师专业评估（`AssessmentRecord`）并人工决策。

#### 链路 4：标准化心理量表测评 → 智慧校园学生端闭环
- 智慧校园可在“心理普测任务”中下发测评链接：`/psy/assessment/fill/:scaleId?taskId=xxx`
- 学生在智慧校园端已登录，前端自动透传经过智慧校园签名的学生身份票据，后端直接锁定 `studentId` 并记录 `TestResult`（含 `createdById` / `sourceChannel = 'SMART_CAMPUS_STUDENT_PORTAL'` 溯源字段），彻底杜绝学生手输学号错填/替填问题。
- 测评高危分值仅写入 `Tracking` 与 `RiskSignal` 线索队列，**不自动覆盖学生官方风险等级**。

#### 链路 5：安全审计与 AI 隐私合规贯通
- **审计双写**：心理平台 `logAction` 继续记录所有写操作、登录/登出、风险等级变更、微上报及跟进、两级审批、敏感档案实际查看、数据导出、AI 配置修改与测试（过滤静态资源、health check 和轮询）。可选配置异步事件适配器将**脱敏后的审计摘要**（不含心理咨询正文和隐私详情）同步至智慧校园统一安全日志中心。
- **AI 隐私防线**：心理 AI 研判（`POST /api/psy/students/:id/ai-analysis`、`ai-case-summary/generate` 等）必须始终经过 `src/server/ai/aiDataGateway.ts` 完成姓名/学号/身份证/手机号剥离、临时化名替换（`generateEphemeralStudentAlias`）、分众视角裁剪（`FULL` / `GRADE_SUMMARY` / `HOMEROOM_SUMMARY`）以及外部端点 SSRF 校验。API Key 继续使用 `AES-256-GCM` 密文落库（`AiConfig`）。

---

## 三、前端嵌入与交互融合方案

### 3.1 推荐嵌入模式对比

| 方案 | 适用场景 | 优点 | 注意事项 |
| :--- | :--- | :--- | :--- |
| **方案 1：qiankun / Module Federation 微前端（推荐）** | 智慧校园为现代 SPA（Vue3/React） | 共享路由体验、无 iframe 滚动条/弹窗遮罩割裂、可按模块输出独立微件（如 3秒微上报卡片） | 需做好 Tailwind v4 与 Ant Design 6 样式隔离（CSS Scope / Prefix） |
| **方案 2：同域路由反代 + 无壳 iframe 嵌入（最快落地）** | 智慧校园技术栈异构或急需快速上线 | 零样式冲突、心理前端改动最小、可独立发布 | 需实现 `postMessage` 协议用于 Token 刷新、路由同步、高度自适应与消息跳转 |

### 3.2 心理前端嵌入态改造清单（`src/`）

1. **无壳嵌入模式开关**：
   - 在 `MainLayout.tsx` 中支持 `isEmbedded` 模式（通过 URL 参数 `?embed=1`、微前端 props 或 `window.__SMART_CAMPUS_SHELL__` 判断）。
   - 嵌入态下：**隐藏心理侧边栏、顶部用户信息条与独立退出按钮**，由智慧校园主菜单承接导航；保留页面内业务 Tab 与必要操作区。
2. **菜单裁剪清单（隐藏与智慧校园重复的导航项）**：
   - 隐藏 `/users`（用户管理 → 归智慧校园，仅保留心理侧“心理老师管辖年级配置”轻量弹窗/子页）
   - 隐藏 `/structure` 中的建年级/建班 Tab（组织架构 → 归智慧校园），保留 `/structure` 下的**“防标签化解密审批与冷存”**并升级为独立一级菜单 `/archive-access`
   - 隐藏 `/transfers` 中的手动调班提交（调班执行 → 归智慧校园），改为只读的**“调班心理衔接与隐私隔离记录”**视图
3. **API 前缀与统一请求层（`src/utils/request.ts`）**：
   - 支持可配置 `VITE_API_BASE_URL`（如 `/api/psy`），消除硬编码路径；
   - Token 获取改为回调注入 `getAccessToken()`，优先读取智慧校园宿主提供的认证凭证，严格禁止在 `localStorage` 降级写死假 Token；
   - 当收到 `401` 时，在嵌入态通知宿主触发统一重新登录，而非直接跳转到心理独立 `/login`。
4. **消息通知联动**：
   - 嵌入态若由智慧校园顶栏统一展示未读消息，可关闭 `MainLayout` 内的 3 秒轮询铃铛，避免重复轮询；
   - 智慧校园点击消息卡片时，按 `actionPath`（加上挂载前缀如 `/psy/students/123`、`/psy/archive-access`、`/psy/warnings`）直接路由至心理子页面。

---

## 四、后端接口契约与适配器改造规范

### 4.1 路由前缀与部署规范
- 后端支持环境变量 `API_PREFIX`（默认 `/api`，嵌入智慧校园网关后可设为 `/api/psy` 或由 Nginx/Gateway 执行 `/api/psy/* -> /api/*` 路径重写）。
- 健康检查接口保留：`GET /health/liveliness`、`GET /health/readiness`。
- 启动 Fail-Closed 门禁保留：`verifyDatabaseSchemaAndDrift()` 继续在启动时校验所有核心业务表与字段，杜绝带伤上线。

### 4.2 需新增的 4 个智慧校园融合适配层接口

在 `src/server/integrations/smartCampus/` 下新建独立适配模块（与核心业务解耦，便于对接不同厂商智慧校园）：

1. **`CampusAuthAdapter`（认证适配）**
   - `verifyToken(req): Promise<CampusIdentity | null>`
   - `syncUserFromIdentity(identity): Promise<User>`
2. **`CampusMasterDataSyncService`（主数据同步服务）**
   - `POST /api/internal/sync/org`：接收智慧校园年级/班级变更
   - `POST /api/internal/sync/users`：接收教师账号、角色及带班/分管年级变更
   - `POST /api/internal/sync/students`：接收学生新增、学籍变更、**走班调班**（自动触发 `ClassTransferLog` 与旧班主任解密授权废止）、毕业归档
   - 同步接口采用 **HMAC-SHA256 签名 + 时间戳防重放 + IP 白名单** 保护，不走普通用户 JWT。
3. **`CampusNotificationBridge`（消息与待办桥接）**
   - 在 `createNotification()` 落库后异步触发推送至智慧校园消息中心；
   - 支持**待办创建与待办办结回写**（针对两级档案解密审批、心理老师微上报待处理队列），推送失败仅记录告警与重试队列，**绝不阻塞主业务事务，也不伪造成功**。
4. **`CampusSignalIngestController`（外部线索接入，可选）**
   - `POST /api/internal/risk-signals/ingest`：接收考勤/违纪/休学等异常线索，写入 `RiskSignal`（幂等键防重复）。

### 4.3 心理平台核心对外开放/嵌入路由清单一览

| 业务模块 | 核心路由 | 权限要求 | 嵌入说明 |
| :--- | :--- | :--- | :--- |
| **学生档案（含服务端脱敏）** | `GET /api/students`, `GET /api/students/:id` | `canAccessStudent` + 敏感字段动态脱敏 | 基础字段只读（智慧校园同步），心理扩展字段心理端读写 |
| **3秒微上报与处置队列** | `POST /api/observations`, `GET /api/observations/pending-queue`, `POST /api/observations/:id/{convert-to-case,convert-to-task,close}` | 班主任上报 / 同年级心理老师处置 | 班主任快捷入口可独立嵌入智慧校园首页 |
| **两级档案解密审批** | `POST /api/students/:id/archive-access-requests`, `GET /api/archive-access-requests/pending`, `POST /api/archive-access-requests/:id/{psychology-review,admin-review}` | 班主任申请 → 同年级心理老师初审 → admin/moral_leader 终审 | 待办同步至智慧校园统一待办中心 |
| **风险线索与评估** | `GET/POST /api/risk-signals`, `POST /api/risk-signals/:id/assessments`, `POST /api/assessments/:id/decision` | 心理老师 / 全业务角色 | 独立专业模块 |
| **风险个案与干预任务** | `GET/POST /api/risk-cases`, `PUT /api/risk-cases/:id/status`, `POST /api/risk-cases/:id/tasks`, `PUT /api/tasks/:id` | 按 `canAccessStudent` 与角色隔离 | 干预任务可推智慧校园待办 |
| **风险等级与全景分析** | `POST /api/students/:id/risk-level-change`, `GET /api/students/:id/{risk-level-history,risk-timeline,risk-trend,risk-evidence,risk-anomalies}` | 仅授权角色可手动调级；时间轴按角色自动脱敏 | 严禁自动改级 |
| **咨询室记录 & 谈心谈话** | `GET/POST/PUT/DELETE /api/consultations` | `buildConsultationAccessWhere` 双轨严格隔离 | 临床记录绝不泄露至智慧校园普通表 |
| **心理测评与量表提交** | `POST /api/assessments/submit`, `GET /api/tests` | 接入智慧校园学生端 SSO 身份 | 学生普测入口嵌入学生端 |
| **心理预约与危机 SOP** | `/api/appointments`, `/api/incidents`, `/api/trackings` | 按角色权限与年级/班级范围 | 紧急危机可联动智慧校园告警 |
| **AI 研判与配置** | `/api/ai-config`, `/api/students/:id/ai-analysis`, `/api/students/:id/ai-case-summary` | `admin` 配置；研判结果按 `audienceScope` 分众隔离 | 必经 `aiDataGateway` 去标识化 |
| **通知与安全审计** | `/api/notifications/*`, `/api/audit-logs`, `/api/audit-logs/export` | 仅限本人消息；审计仅限 `admin` / `moral_leader` | 与智慧校园消息/审计中心桥接 |

---

## 五、数据库融合与迁移策略

### 5.1 强烈建议：**同实例分库（独立 Schema `school_psy`）**，禁止直接合并入智慧校园业务表

原因：
1. **隐私合规隔离**：心理诊疗记录、精神病史、自杀风险评估属于高度敏感个人数据，独立数据库账号与权限可防止智慧校园其他业务模块（教务、后勤、一卡通等）误查或越权联表读取。
2. **迁移安全可控**：心理平台已具备完整的 Prisma 增量迁移体系（11 个历史迁移 + `check-migration-coverage.cjs` 校验 + 启动防漂移检查），独立库可避免与智慧校园 ORM/表结构冲突。

### 5.2 本次融合所需增量 Prisma 迁移（Strictly Additive）

仅新增关联外键与同步元数据字段，零破坏性变更：
- `User`: 新增 `externalUserId String? @unique`, `syncedAt DateTime?`
- `Grade`: 新增 `externalGradeId String? @unique`
- `Class`: 新增 `externalClassId String? @unique`, `classType String @default("ADMIN")`
- `Student`: 新增 `externalStudentId String? @unique`, `enrollmentStatus String @default("ACTIVE")`, `syncedAt DateTime?`
- `Notification`: 新增 `externalPushStatus String?`, `externalMessageId String?`（追踪智慧校园消息回推状态）
- `ArchiveAccessRequest`: 新增 `revokedAt DateTime?`, `revokedReason String?`（支持调班时自动废止旧班主任临时授权）

> **注意**：所有新增索引与约束名长度须严格 `<= 64` 字符（兼容 MySQL 5.7/8.0），并通过 `npm run check:migration` 校验。

---

## 六、分阶段实施路线与联调验收清单

### 阶段 1：契约对齐与底座打通（Day 1 ~ Day 3）
- [ ] 获取智慧校园 SSO 协议、组织/学生/教师主数据字段、消息中心接口文档
- [ ] 完成角色映射表确认及 `externalUserId` / `externalStudentId` 增量迁移脚本
- [ ] 联调 `CampusAuthAdapter`：从智慧校园点击菜单免登进入心理平台，验证 5 类角色（`admin` / `moral_leader` / `psychology_teacher` / `grade_director` / `head_teacher`）权限隔离正确

### 阶段 2：主数据同步与界面嵌入（Day 4 ~ Day 6）
- [ ] 完成年级/班级/学生/教师主数据首次全量对账 + 增量 Webhook 同步
- [ ] 前端完成 `embed=1` 无壳模式、重复菜单裁剪、路由前缀适配及样式隔离
- [ ] 验证**智慧校园调班 → 心理自动写 `ClassTransferLog` → 原班主任授权自动失效 → 新班主任看到脱敏档案**端到端链路

### 阶段 3：消息、待办、测评与审计贯通（Day 7 ~ Day 9）
- [ ] 联调 3秒微上报 → 智慧校园推送给同年级全部心理老师（跨年级心理老师及 admin 不收到）
- [ ] 联调两级档案解密审批 → 智慧校园待办推送与办结 → 批准后 7 天内可看完整档案、到期自动重新脱敏
- [ ] 联调智慧校园学生端进入心理测评自动绑定学号并写入 `TestResult` 溯源字段
- [ ] 验证所有敏感操作写入 `AuditLog`，且轮询/静态资源不污染审计日志

### 阶段 4：安全红线与生产验收（Day 10）
- [ ] **越权渗透测试**：跨班班主任、跨年级心理老师、年级主任尝试直调 API 读取他人档案/通知/临床咨询记录，全部返回 `403` 或服务端脱敏
- [ ] **Fail-Closed 测试**：模拟智慧校园消息接口超时、数据库字段缺失、审批接口 500，验证前端绝无假成功、服务绝不带伤启动
- [ ] **AI 隐私验证**：抓包检查发往大模型的 Payload 不含学生真实姓名、学号、身份证号、手机号及咨询私密原文
- [ ] 运行 `npm run check:migration`、`npm run lint`、`npm run build` 全量通过

---

## 七、附录：待智慧校园项目团队补充信息清单（请填写后同步给我）

请提供以下智慧校园项目资料（源码目录、Swagger/OpenAPI 文档、数据库 DDL 或接口说明均可），收到后我将把本文档升级为 **V1.1 精确实施版（含字段级 Mapping 与可直接运行的适配层代码）**：

1. **智慧校园基础技术栈**：后端语言/框架、数据库、前端框架、是否已有微前端框架（如 qiankun）或采用 iframe？
2. **统一认证方案**：登录态传递方式（Header JWT / Cookie / OAuth2 Code / CAS）、JWT Payload 字段样例、校验接口或公钥获取方式？
3. **主数据模型/接口**：
   - 教师/用户表的唯一键、角色编码、班主任带班关系字段、心理老师分管年级字段；
   - 学生表的唯一键、学号字段、年级/班级编码格式（如是否含“高一/26级”“走班教学班”）、休学/毕业状态枚举；
   - 是否有组织/学籍/调班变更事件推送（Webhook / MQ），还是需要心理平台定时拉取？
4. **消息与待办中心 API**：站内信/企业微信/钉钉推送接口、待办任务创建与办结回调接口的入参格式？
5. **现有重复模块范围确认**：智慧校园目前是否已经包含“谈心谈话”、“家访记录”、“学生心理普测”或“审批流引擎”？如已有，请告知是否需要完全替代或保留心理平台版本。
