import React from "react";
import { AuthUser } from "../types";

export type Page =
  | "dashboard" | "sales" | "invoices"
  | "products" | "suppliers" | "stock-history" | "purchase-orders" | "stocktaking" | "discrepancy" | "lowstock"
  | "reports" | "employees";

interface SidebarProps {
  current: Page;
  onChange: (p: Page) => void;
  user: AuthUser;
  lowStockCount?: number;
}

interface NavItem {
  id: Page;
  label: string;
  icon: React.ReactElement;
  managerOnly?: boolean;
  badge?: string;
}

interface NavGroup {
  label: string;
  items: NavItem[];
}

// Icon components
const I = {
  grid: <svg className="w-[15px] h-[15px]" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.8}><rect x="3" y="3" width="7" height="7" rx="1.5"/><rect x="14" y="3" width="7" height="7" rx="1.5"/><rect x="3" y="14" width="7" height="7" rx="1.5"/><rect x="14" y="14" width="7" height="7" rx="1.5"/></svg>,
  cart: <svg className="w-[15px] h-[15px]" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.8}><path strokeLinecap="round" strokeLinejoin="round" d="M16 11V7a4 4 0 00-8 0v4M5 9h14l1 12H4L5 9z"/></svg>,
  receipt: <svg className="w-[15px] h-[15px]" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.8}><path strokeLinecap="round" strokeLinejoin="round" d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z"/></svg>,
  transfer: <svg className="w-[15px] h-[15px]" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.8}><path strokeLinecap="round" strokeLinejoin="round" d="M7 7h11m0 0l-3-3m3 3l-3 3M17 17H6m0 0l3 3m-3-3l3-3"/></svg>,
  box: <svg className="w-[15px] h-[15px]" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.8}><path strokeLinecap="round" strokeLinejoin="round" d="M20 7l-8-4-8 4m16 0l-8 4m8-4v10l-8 4m0-10L4 7m8 10V11"/></svg>,
  supplier: <svg className="w-[15px] h-[15px]" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.8}><path strokeLinecap="round" strokeLinejoin="round" d="M3 21h18M5 21V7l7-4 7 4v14M9 10h.01M9 14h.01M9 18h.01M15 10h.01M15 14h.01M15 18h.01"/></svg>,
  order: <svg className="w-[15px] h-[15px]" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.8}><path strokeLinecap="round" strokeLinejoin="round" d="M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2m-3 7h3m-3 4h3m-6-4h.01M9 16h.01"/></svg>,
  check: <svg className="w-[15px] h-[15px]" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.8}><path strokeLinecap="round" strokeLinejoin="round" d="M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2m-6 9l2 2 4-4"/></svg>,
  flag: <svg className="w-[15px] h-[15px]" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.8}><path strokeLinecap="round" strokeLinejoin="round" d="M3 21v-4m0 0V5a2 2 0 012-2h6.5l1 1H21l-3 6 3 6H9.5l-1-1H5a2 2 0 00-2 2zm9-13.5V9"/></svg>,
  alert: <svg className="w-[15px] h-[15px]" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.8}><path strokeLinecap="round" strokeLinejoin="round" d="M12 9v2m0 4h.01M10.29 3.86L1.82 18a2 2 0 001.71 3h16.94a2 2 0 001.71-3L13.71 3.86a2 2 0 00-3.42 0z"/></svg>,
  chart: <svg className="w-[15px] h-[15px]" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.8}><path strokeLinecap="round" strokeLinejoin="round" d="M9 19v-6a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2a2 2 0 002-2zm0 0V9a2 2 0 012-2h2a2 2 0 012 2v10m-6 0a2 2 0 002 2h2a2 2 0 002-2m0 0V5a2 2 0 012-2h2a2 2 0 012 2v14a2 2 0 01-2 2h-2a2 2 0 01-2-2z"/></svg>,
  users: <svg className="w-[15px] h-[15px]" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.8}><path strokeLinecap="round" strokeLinejoin="round" d="M17 20h5v-2a3 3 0 00-5.356-1.857M17 20H7m10 0v-2c0-.656-.126-1.283-.356-1.857M7 20H2v-2a3 3 0 015.356-1.857M7 20v-2c0-.656.126-1.283.356-1.857m0 0a5.002 5.002 0 019.288 0M15 7a3 3 0 11-6 0 3 3 0 016 0z"/></svg>,
};

function makeGroups(role: "manager" | "staff", lowStockCount?: number): NavGroup[] {
  const allGroups: NavGroup[] = [
    {
      label: "Bán hàng",
      items: [
        { id: "dashboard", label: "Tổng quan", icon: I.grid },
        { id: "sales", label: "Bán hàng (POS)", icon: I.cart },
        { id: "invoices", label: "Lịch sử hóa đơn", icon: I.receipt },
      ],
    },
    {
      label: "Kho hàng",
      items: [
        { id: "products", label: "Sản phẩm", icon: I.box },
        { id: "suppliers", label: "Nhà cung cấp", icon: I.supplier, managerOnly: true },
        { id: "stock-history", label: "Lịch sử nhập và xuất hàng", icon: I.transfer },
        { id: "purchase-orders", label: "Đặt hàng", icon: I.order, managerOnly: true },
        { id: "stocktaking", label: "Phiếu kiểm kê", icon: I.check },
        { id: "discrepancy", label: "Báo cáo lệch kho", icon: I.flag },
        {
          id: "lowstock",
          label: "Cảnh báo tồn kho",
          icon: I.alert,
          badge: lowStockCount && lowStockCount > 0 ? String(lowStockCount) : undefined,
        },
      ],
    },
    {
      label: "Quản lý",
      items: [
        { id: "reports", label: "Báo cáo Thống kê", icon: I.chart, managerOnly: true },
        { id: "employees", label: "Nhân sự", icon: I.users, managerOnly: true },
      ],
    },
  ];

  if (role === "staff") {
    return allGroups
      .map((g) => ({
        ...g,
        items: g.items.filter((i) => !i.managerOnly),
      }))
      .filter((g) => g.items.length > 0);
  }
  return allGroups;
}

export default function Sidebar({ current, onChange, user, lowStockCount }: SidebarProps) {
  const groups = makeGroups(user.role, lowStockCount);
  const avatarBg = user.role === "manager" ? "bg-blue-600" : "bg-violet-600";

  return (
    <aside className="w-[220px] shrink-0 bg-slate-900 flex flex-col h-full select-none overflow-y-auto">
      {/* Logo */}
      <div className="px-4 py-4 border-b border-slate-700/50 shrink-0">
        <div className="flex items-center gap-2.5">
          <div className="w-8 h-8 rounded-lg bg-gradient-to-br from-blue-500 to-blue-700 flex items-center justify-center text-white font-black text-base shadow-lg shadow-blue-900/40 shrink-0">M</div>
          <div>
            <p className="text-white font-bold text-sm leading-tight">Mini Mart</p>
            <p className="text-slate-500 text-[10px]">Management System</p>
          </div>
        </div>
      </div>

      {/* Navigation groups */}
      <nav className="flex-1 px-2.5 py-3 space-y-4">
        {groups.map((group) => (
          <div key={group.label}>
            <p className="text-slate-600 text-[10px] font-bold uppercase tracking-widest px-2 mb-1.5">{group.label}</p>
            <div className="space-y-0.5">
              {group.items.map((item) => {
                const isActive = current === item.id;
                return (
                  <button
                    key={item.id}
                    onClick={() => onChange(item.id)}
                    className={`w-full flex items-center gap-2.5 px-2.5 py-2 rounded-lg text-[13px] font-medium text-left transition-all duration-150 ${isActive ? "bg-blue-600/20 text-blue-400" : "text-slate-400 hover:text-slate-200 hover:bg-white/5"}`}
                  >
                    <span className={`shrink-0 transition-colors ${isActive ? "text-blue-400" : "text-slate-500"}`}>
                      {item.icon}
                    </span>
                    <span className="flex-1 leading-none truncate">{item.label}</span>
                    {item.badge && (
                      <span className="bg-red-500 text-white text-[9px] font-bold px-1.5 py-0.5 rounded-full shrink-0">{item.badge}</span>
                    )}
                    {item.managerOnly && (
                      <span className="w-1.5 h-1.5 rounded-full bg-amber-400/70 shrink-0" />
                    )}
                  </button>
                );
              })}
            </div>
          </div>
        ))}
      </nav>

      {/* User footer */}
      <div className="px-3 py-3.5 border-t border-slate-700/50 shrink-0">
        <div className="flex items-center gap-2.5">
          <div className={`w-8 h-8 rounded-full ${avatarBg} flex items-center justify-center text-white text-xs font-bold shrink-0`}>
            {user.avatar}
          </div>
          <div className="flex-1 min-w-0">
            <p className="text-white text-xs font-semibold truncate leading-tight">{user.name}</p>
            <p className="text-slate-500 text-[10px]">{user.role === "manager" ? "Quản lý" : "Nhân viên"}</p>
          </div>
        </div>
      </div>
    </aside>
  );
}
