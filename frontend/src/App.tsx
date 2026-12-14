import { useEffect, useState } from "react";
import { AuthProvider, useAuth } from "./auth/AuthContext";
import { apiRequest } from "./api/client";
import { Product } from "./types";
import Login from "./pages/Login";
import Sidebar, { Page } from "./components/Sidebar";
import ProfileMenu from "./components/ProfileMenu";
import Dashboard from "./pages/Dashboard";
import Sales from "./pages/Sales";
import Invoices from "./pages/Invoices";
import Products from "./pages/Products";
import Suppliers from "./pages/Suppliers";
import StockHistory from "./pages/StockHistory";
import PurchaseOrders from "./pages/PurchaseOrders";
import Stocktaking from "./pages/Stocktaking";
import DiscrepancyReports from "./pages/DiscrepancyReports";
import LowStockAlerts from "./pages/LowStockAlerts";
import Reports from "./pages/Reports";
import Employees from "./pages/Employees";

const PAGE_TITLES: Record<Page, string> = {
  dashboard: "Tổng quan",
  sales: "Bán hàng (POS)",
  invoices: "Lịch sử hóa đơn",
  products: "Sản phẩm",
  suppliers: "Nhà cung cấp",
  "stock-history": "Lịch sử nhập và xuất hàng",
  "purchase-orders": "Đặt hàng nhà cung cấp",
  stocktaking: "Kiểm kho",
  discrepancy: "Báo cáo lệch kho",
  lowstock: "Cảnh báo tồn kho",
  reports: "Báo cáo & Thống kê",
  employees: "Quản lý nhân viên",
};

function formatClock(d: Date) {
  const dd = String(d.getDate()).padStart(2, "0");
  const mm = String(d.getMonth() + 1).padStart(2, "0");
  const yyyy = d.getFullYear();
  const hh = String(d.getHours()).padStart(2, "0");
  const min = String(d.getMinutes()).padStart(2, "0");
  return `${dd}/${mm}/${yyyy} · ${hh}:${min}`;
}

function AppShell() {
  const { user, loading } = useAuth();
  const [page, setPage] = useState<Page>("dashboard");
  const [lowStockCount, setLowStockCount] = useState(0);
  const [nowText, setNowText] = useState(() => formatClock(new Date()));

  useEffect(() => {
    const timer = setInterval(() => setNowText(formatClock(new Date())), 30000);
    return () => clearInterval(timer);
  }, []);

  useEffect(() => {
    if (!user) {
      setPage("dashboard");
      setLowStockCount(0);
      return;
    }
    let active = true;
    apiRequest<Product[]>("/api/products")
      .then((list) => {
        if (active) {
          setLowStockCount(list.filter((p) => p.stock <= p.minStock).length);
        }
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [user, page]);

  if (loading) {
    return (
      <div className="min-h-screen bg-slate-100 flex items-center justify-center">
        <div className="text-center space-y-2">
          <div className="w-8 h-8 border-2 border-blue-600 border-t-transparent rounded-full animate-spin mx-auto" />
          <p className="text-xs text-slate-500">Đang tải hệ thống...</p>
        </div>
      </div>
    );
  }

  if (!user) return <Login />;

  const isSales = page === "sales";

  const navigateTo = (p: Page) => {
    const managerOnly: Page[] = ["suppliers", "purchase-orders", "reports", "employees"];
    if (managerOnly.includes(p) && user.role !== "manager") return;
    setPage(p);
  };

  const renderPage = () => {
    switch (page) {
      case "dashboard": return <Dashboard user={user} />;
      case "sales": return <Sales user={user} />;
      case "invoices": return <Invoices user={user} />;
      case "products": return <Products user={user} />;
      case "suppliers": return user.role === "manager" ? <Suppliers /> : null;
      case "stock-history": return <StockHistory user={user} />;
      case "purchase-orders": return user.role === "manager" ? <PurchaseOrders /> : null;
      case "stocktaking": return <Stocktaking user={user} />;
      case "discrepancy": return <DiscrepancyReports user={user} />;
      case "lowstock": return <LowStockAlerts user={user} onNavigate={navigateTo} />;
      case "reports": return user.role === "manager" ? <Reports user={user} /> : null;
      case "employees": return user.role === "manager" ? <Employees /> : null;
    }
  };

  return (
    <div className="flex h-full bg-slate-100 overflow-hidden">
      <Sidebar current={page} onChange={navigateTo} user={user} lowStockCount={lowStockCount} />

      <div className="flex-1 flex flex-col overflow-hidden min-w-0">
        {/* Topbar */}
        <header className="bg-white border-b border-slate-200 px-6 shrink-0 h-14 flex items-center justify-between">
          <div className="flex items-center gap-2 text-sm">
            <span className="text-slate-400 text-xs font-medium">Mini Mart</span>
            <svg className="w-3 h-3 text-slate-300" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}><path strokeLinecap="round" strokeLinejoin="round" d="M9 5l7 7-7 7"/></svg>
            <span className="text-slate-700 font-semibold text-sm">{PAGE_TITLES[page]}</span>
          </div>

          <div className="flex items-center gap-3">
            <span className="text-xs text-slate-400 font-mono hidden lg:block">{nowText}</span>

            {/* Notifications */}
            <button
              onClick={() => navigateTo("lowstock")}
              title="Xem cảnh báo tồn kho"
              className="relative w-9 h-9 rounded-xl hover:bg-slate-100 flex items-center justify-center transition-colors text-slate-500"
            >
              <svg className="w-[18px] h-[18px]" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.8}>
                <path strokeLinecap="round" strokeLinejoin="round" d="M15 17h5l-1.405-1.405A2.032 2.032 0 0118 14.158V11a6.002 6.002 0 00-4-5.659V5a2 2 0 10-4 0v.341C7.67 6.165 6 8.388 6 11v3.159c0 .538-.214 1.055-.595 1.436L4 17h5m6 0v1a3 3 0 11-6 0v-1m6 0H9" />
              </svg>
              {lowStockCount > 0 && (
                <span className="absolute top-1.5 right-1.5 w-2 h-2 bg-red-500 rounded-full border-2 border-white" />
              )}
            </button>

            <div className="w-px h-6 bg-slate-200" />

            <ProfileMenu user={user} onLowStock={() => navigateTo("lowstock")} />
          </div>
        </header>

        {/* Content */}
        <main className={`flex-1 ${isSales ? "overflow-hidden flex flex-col" : "overflow-y-auto"}`}>
          {renderPage()}
        </main>
      </div>
    </div>
  );
}

export default function App() {
  return (
    <AuthProvider>
      <AppShell />
    </AuthProvider>
  );
}
