/**
 * roleAccess.ts
 *
 * 前端展示与UI交互轻量辅助函数。
 * 
 * 注意：
 * 本文件仅用于控制前端组件渲染、入口按钮及标签展示。
 * 真实的权限控制与安全边界由后端 src/server/rbacCore.cjs (isFullBusinessRole 等) 强制保护。
 */

export function isFullBusinessRoleUI(role?: string): boolean {
  return role === 'admin' || role === 'moral_leader';
}
