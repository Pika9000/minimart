import { useEffect, useState } from "react";
import { AreaChart, Area, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, BarChart, Bar } from "recharts";
import { apiRequest } from "../api/client";
import { AuthUser, DashboardData, fmt, fmtShort } from "../types";

const Tip = ({ active, payload, label }: any) => {
  if (!active || !payload?.length) return null;
  return (
    <div className="bg-slate-900 text-white px-3 py-2 rounded-xl text-xs shadow-xl">
      <p className="text-slate-400 mb-0.5">{label}</p>
      <p className="font-mono font-bold">{fmtShort(payload[0].value)}</p>
    </div>
  );
};

export default function Dashboard({ user }: { user: AuthUser }) {
  const [data, setData] = useState<DashboardData | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    apiRequest<DashboardData>("/api/dashboard")
      .then((res) => {
        if (active) setData(res);
      })
      .catch((err) => {
        if (active) setError(err instanceof Error ? err.message : "Không thể tải dữ liệu tổng quan.");
      });
    return () => {
      active = false;
    };
  }, []);

  if (error) {
    return <div className="p-6 text-sm text-red-600">{error}</div>;
  }

  if (!data) {
    return <div className="p-6 text-sm text-slate-400">Đang tải tổng quan...</div>;
  }

  const isManager = user.role === "manager";
  const { kpis, products, recentSales, recentReceipts, revenueByDay, revenueByMonth, topProducts } = data;
  const lowStock = products.filter((p) => p.stock > 0 && p.stock <= p.minStock);
  const outOfStock = products.filter((p) => p.stock === 0);
  const profitMargin = kpis.todayRevenue > 0 ? Math.round((kpis.todayProfit / kpis.todayRevenue) * 100) : 0;
  const currentMonthLabel = `Doanh thu tháng ${new Date().getMonth() + 1}`;
  const todayFormatted = new Date().toLocaleDateString("vi-VN", {
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
  });

  return (
    <div className="p-6 space-y-6 max-w-[1400px]">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-xl font-bold text-slate-800">
            Xin chào, {user.name.split(" ").pop()} 👋
          </h1>
          <p className="text-slate-400 text-sm mt-0.5 capitalize">{todayFormatted}</p>
        </div>
        <div className="flex items-center gap-2">
          <span className="bg-emerald-50 text-emerald-600 text-xs font-semibold px-3 py-1.5 rounded-full border border-emerald-200 flex items-center gap-1.5">
            <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse inline-block" />
            Hệ thống hoạt động
          </span>
        </div>
      </div>

      {/* Alerts */}
      {(outOfStock.length > 0 || lowStock.length > 0) && (
        <div className="flex gap-3 flex-wrap">
          {outOfStock.length > 0 && (
            <div className="flex-1 min-w-[280px] bg-red-50 border border-red-200 rounded-xl px-4 py-3 flex items-center gap-3">
              <span className="text-xl shrink-0">🚨</span>
              <div>
                <p className="text-sm font-bold text-red-700">{outOfStock.length} sản phẩm hết hàng</p>
                <p className="text-xs text-red-400 mt-0.5">{outOfStock.map((p) => p.name).join(" · ")}</p>
              </div>
            </div>
          )}
          {lowStock.length > 0 && (
            <div className="flex-1 min-w-[280px] bg-amber-50 border border-amber-200 rounded-xl px-4 py-3 flex items-center gap-3">
              <span className="text-xl shrink-0">⚠️</span>
              <div>
                <p className="text-sm font-bold text-amber-700">{lowStock.length} sản phẩm sắp hết</p>
                <p className="text-xs text-amber-500 mt-0.5">{lowStock.slice(0, 3).map((p) => `${p.name} (${p.stock})`).join(" · ")}{lowStock.length > 3 ? "..." : ""}</p>
              </div>
            </div>
          )}
        </div>
      )}

      {/* KPI Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white rounded-xl p-5 border border-slate-100 shadow-sm">
          <p className="text-slate-500 text-xs font-medium mb-1.5">Doanh thu hôm nay</p>
          <p className="text-2xl font-bold text-blue-600 font-mono">{fmtShort(kpis.todayRevenue)}</p>
          <p className="text-slate-400 text-xs mt-1">↑ 12.4% so với hôm qua</p>
        </div>
        <div className="bg-white rounded-xl p-5 border border-slate-100 shadow-sm">
          <p className="text-slate-500 text-xs font-medium mb-1.5">{currentMonthLabel}</p>
          <p className="text-2xl font-bold text-indigo-600 font-mono">{fmtShort(kpis.monthRevenue)}</p>
          <p className="text-slate-400 text-xs mt-1">{kpis.todayOrders} đơn hàng hôm nay</p>
        </div>
        {isManager ? (
          <>
            <div className="bg-white rounded-xl p-5 border border-slate-100 shadow-sm">
              <p className="text-slate-500 text-xs font-medium mb-1.5">Lợi nhuận hôm nay</p>
              <p className="text-2xl font-bold text-emerald-600 font-mono">{fmtShort(kpis.todayProfit)}</p>
              <p className="text-slate-400 text-xs mt-1">Biên {profitMargin}%</p>
            </div>
            <div className="bg-white rounded-xl p-5 border border-slate-100 shadow-sm">
              <p className="text-slate-500 text-xs font-medium mb-1.5">Giá trị tồn kho</p>
              <p className="text-2xl font-bold text-amber-600 font-mono">{fmtShort(kpis.inventoryValue)}</p>
              <p className="text-slate-400 text-xs mt-1">{products.length} sản phẩm</p>
            </div>
          </>
        ) : (
          <>
            <div className="bg-white rounded-xl p-5 border border-slate-100 shadow-sm">
              <p className="text-slate-500 text-xs font-medium mb-1.5">Tổng sản phẩm</p>
              <p className="text-2xl font-bold text-violet-600 font-mono">{products.length}</p>
              <p className="text-slate-400 text-xs mt-1">{products.reduce((a, p) => a + p.stock, 0).toLocaleString()} đơn vị</p>
            </div>
            <div className="bg-white rounded-xl p-5 border border-red-100 shadow-sm">
              <p className="text-slate-500 text-xs font-medium mb-1.5">Cảnh báo kho</p>
              <p className="text-2xl font-bold text-red-500 font-mono">{outOfStock.length + lowStock.length}</p>
              <p className="text-red-400 text-xs mt-1">{outOfStock.length} hết · {lowStock.length} thấp</p>
            </div>
          </>
        )}
      </div>

      {/* Charts */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <div className="lg:col-span-2 bg-white rounded-xl p-5 border border-slate-100 shadow-sm">
          <div className="flex items-center justify-between mb-4">
            <h2 className="font-semibold text-slate-800 text-sm">Doanh thu 7 ngày gần nhất</h2>
            <span className="text-xs text-slate-400 bg-slate-100 px-2 py-0.5 rounded-full font-mono">VNĐ</span>
          </div>
          <ResponsiveContainer width="100%" height={190}>
            <AreaChart data={revenueByDay} margin={{ top: 0, right: 0, left: 0, bottom: 0 }}>
              <defs>
                <linearGradient id="rg" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor="#2563EB" stopOpacity={0.15} />
                  <stop offset="95%" stopColor="#2563EB" stopOpacity={0} />
                </linearGradient>
              </defs>
              <CartesianGrid strokeDasharray="3 3" stroke="#F1F5F9" />
              <XAxis dataKey="date" tick={{ fontSize: 11, fill: "#94A3B8" }} axisLine={false} tickLine={false} />
              <YAxis tickFormatter={(v) => fmtShort(v)} tick={{ fontSize: 10, fill: "#94A3B8" }} axisLine={false} tickLine={false} width={52} />
              <Tooltip content={<Tip />} />
              <Area type="monotone" dataKey="revenue" stroke="#2563EB" strokeWidth={2} fill="url(#rg)" dot={{ fill: "#2563EB", r: 3 }} />
            </AreaChart>
          </ResponsiveContainer>
        </div>
        <div className="bg-white rounded-xl p-5 border border-slate-100 shadow-sm">
          <h2 className="font-semibold text-slate-800 text-sm mb-4">Doanh thu theo tháng</h2>
          <ResponsiveContainer width="100%" height={190}>
            <BarChart data={revenueByMonth} margin={{ top: 0, right: 0, left: 0, bottom: 0 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="#F1F5F9" />
              <XAxis dataKey="month" tick={{ fontSize: 11, fill: "#94A3B8" }} axisLine={false} tickLine={false} />
              <YAxis tickFormatter={(v) => fmtShort(v)} tick={{ fontSize: 10, fill: "#94A3B8" }} axisLine={false} tickLine={false} width={40} />
              <Tooltip content={<Tip />} />
              <Bar dataKey="revenue" fill="#6366F1" radius={[4, 4, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </div>

      {/* Bottom grid */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        {/* Recent sales */}
        <div className="lg:col-span-2 bg-white rounded-xl border border-slate-100 shadow-sm overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between">
            <h2 className="font-semibold text-slate-800 text-sm">Giao dịch gần đây</h2>
            <span className="text-xs text-slate-400">Gần nhất ({recentSales.length} đơn)</span>
          </div>
          <div className="divide-y divide-slate-50">
            {recentSales.map((o) => (
              <div key={o.id} className="flex items-center justify-between px-5 py-3 hover:bg-slate-50/60 transition-colors">
                <div className="flex items-center gap-3">
                  <div className={`w-8 h-8 rounded-lg flex items-center justify-center text-sm ${o.paymentMethod === "cash" ? "bg-emerald-100 text-emerald-600" : "bg-blue-100 text-blue-600"}`}>
                    {o.paymentMethod === "cash" ? "💵" : "📱"}
                  </div>
                  <div>
                    <p className="text-sm font-semibold text-slate-700">{o.id}</p>
                    <p className="text-xs text-slate-400">{o.time} · {o.cashier.split(" ").pop()} · {o.items.length} sp</p>
                  </div>
                </div>
                <div className="text-right">
                  <p className="font-bold text-slate-800 font-mono text-sm">{fmt(o.total)}</p>
                  {o.discount > 0 && <p className="text-xs text-emerald-500">-{fmt(o.discount)}</p>}
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Right column */}
        <div className="space-y-4">
          {/* Top products */}
          {isManager && (
            <div className="bg-white rounded-xl border border-slate-100 shadow-sm overflow-hidden">
              <div className="px-4 py-3.5 border-b border-slate-100">
                <h2 className="font-semibold text-slate-800 text-sm">Bán chạy trong tháng</h2>
              </div>
              <div className="divide-y divide-slate-50">
                {topProducts.slice(0, 4).map((p, i) => (
                  <div key={p.id} className="flex items-center gap-3 px-4 py-2.5">
                    <span className={`text-xs font-black font-mono w-4 text-center ${i === 0 ? "text-amber-500" : i === 1 ? "text-slate-400" : i === 2 ? "text-orange-400" : "text-slate-300"}`}>
                      {i + 1}
                    </span>
                    <div className="flex-1 min-w-0">
                      <p className="text-xs font-medium text-slate-700 truncate">{p.name}</p>
                      <div className="h-1 bg-slate-100 rounded-full mt-0.5 overflow-hidden w-full">
                        <div className="h-full bg-blue-500 rounded-full" style={{ width: `${topProducts[0]?.sold ? (p.sold / topProducts[0].sold) * 100 : 0}%` }} />
                      </div>
                    </div>
                    <span className="text-xs font-mono font-bold text-slate-600 shrink-0">{p.sold}</span>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Recent receipts */}
          <div className="bg-white rounded-xl border border-slate-100 shadow-sm overflow-hidden">
            <div className="px-4 py-3.5 border-b border-slate-100">
              <h2 className="font-semibold text-slate-800 text-sm">Nhập hàng gần đây</h2>
            </div>
            <div className="divide-y divide-slate-50">
              {recentReceipts.map((r) => (
                <div key={r.id} className="flex items-center justify-between px-4 py-2.5">
                  <div>
                    <p className="text-xs font-semibold text-slate-700">{r.id}</p>
                    <p className="text-[10px] text-slate-400">{r.date} · {r.supplier.split(" ").slice(-2).join(" ")}</p>
                  </div>
                  <div className="text-right">
                    <p className="text-xs font-mono font-bold text-slate-700">{fmtShort(r.total)}</p>
                    <span className={`text-[10px] font-medium ${r.status === "completed" ? "text-emerald-500" : "text-amber-500"}`}>
                      {r.status === "completed" ? "Hoàn tất" : "Chờ xử lý"}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
