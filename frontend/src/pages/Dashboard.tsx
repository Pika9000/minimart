import { useEffect, useState } from "react";
import { AreaChart, Area, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, BarChart, Bar } from "recharts";
import { apiRequest } from "../api/client";
import { AuthUser, DashboardData, fmt, fmtShort } from "../types";
import { formatDate, formatLongDate } from "../utils/format";

function formatVndAxis(value: number) {
  const format = (num: number) => num.toLocaleString("vi-VN", { maximumFractionDigits: 1 });
  if (value >= 1_000_000_000) return `${format(value / 1_000_000_000)} tỷ`;
  if (value >= 1_000_000) return `${format(value / 1_000_000)} triệu`;
  if (value >= 1_000) return `${format(value / 1_000)} nghìn`;
  return `${format(value)}₫`;
}

const Tip = ({ active, payload, label }: { active?: boolean; payload?: { value: number }[]; label?: string }) => {
  if (!active || !payload?.length) return null;
  return (
    <div className="bg-slate-900 text-white px-3 py-2 rounded-xl text-xs shadow-xl">
      <p className="text-slate-400 mb-0.5">{label && String(label).includes("-") ? formatDate(label) : label}</p>
      <p className="font-mono font-bold">{fmtShort(payload[0].value)}</p>
    </div>
  );
};

const MonthlyTip = ({ active, payload, label }: { active?: boolean; payload?: { value: number }[]; label?: string }) => {
  if (!active || !payload?.length) return null;
  return (
    <div className="rounded-xl bg-slate-900 px-3 py-2 text-xs text-white shadow-xl">
      <p className="mb-0.5 text-slate-400">Tháng {String(label ?? "").replace("T", "")}</p>
      <p className="font-mono font-bold">Doanh thu: {fmt(payload[0].value)}</p>
    </div>
  );
};

export default function Dashboard({ user }: { user: AuthUser }) {
  const [data, setData] = useState<DashboardData | null>(null);
  const isManager = user.role === "manager";

  useEffect(() => {
    void apiRequest<DashboardData>("/api/dashboard").then(setData);
  }, []);

  if (!data) {
    return (
      <div className="p-6 text-sm text-slate-400">Đang tải dữ liệu tổng quan...</div>
    );
  }

  const { kpis, products, recentSales, recentReceipts, revenueByDay, revenueByMonth, topProducts, staffMetrics } = data;
  const lowStock = products.filter((p) => p.stock > 0 && p.stock <= p.minStock);
  const outOfStock = products.filter((p) => p.stock === 0);

  return (
    <div className="p-6 space-y-6 max-w-[1400px]">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-xl font-bold text-slate-800">
            Xin chào, {user.name.split(" ").pop()} 👋
          </h1>
          <p className="text-slate-400 text-sm mt-0.5">{formatLongDate()}</p>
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

      {/* KPI Cards: strictly RBAC-separated */}
      {isManager ? (
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="bg-white rounded-xl p-5 border border-slate-100 shadow-sm">
            <p className="text-slate-500 text-xs font-medium mb-1.5">Doanh thu hôm nay</p>
            <p className="text-2xl font-bold text-blue-600 font-mono">{fmtShort(kpis.todayRevenue)}</p>
            <p className="text-slate-400 text-xs mt-1">{kpis.todayOrders} đơn hàng hôm nay</p>
          </div>
          <div className="bg-white rounded-xl p-5 border border-slate-100 shadow-sm">
            <p className="text-slate-500 text-xs font-medium mb-1.5">Doanh thu tháng này</p>
            <p className="text-2xl font-bold text-indigo-600 font-mono">{fmtShort(kpis.monthRevenue)}</p>
            <p className="text-slate-400 text-xs mt-1">Tổng kết toàn cửa hàng</p>
          </div>
          <div className="bg-white rounded-xl p-5 border border-slate-100 shadow-sm">
            <p className="text-slate-500 text-xs font-medium mb-1.5">Lợi nhuận hôm nay</p>
            <p className="text-2xl font-bold text-emerald-600 font-mono">{fmtShort(kpis.todayProfit)}</p>
            <p className="text-slate-400 text-xs mt-1">Biên {kpis.todayRevenue ? Math.round((kpis.todayProfit / kpis.todayRevenue) * 100) : 0}%</p>
          </div>
          <div className="bg-white rounded-xl p-5 border border-slate-100 shadow-sm">
            <p className="text-slate-500 text-xs font-medium mb-1.5">Giá trị tồn kho</p>
            <p className="text-2xl font-bold text-amber-600 font-mono">{fmtShort(kpis.inventoryValue)}</p>
            <p className="text-slate-400 text-xs mt-1">{products.length} sản phẩm</p>
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="bg-white rounded-xl p-5 border border-slate-100 shadow-sm">
            <p className="text-slate-500 text-xs font-medium mb-1.5">Đơn của bạn hôm nay</p>
            <p className="text-2xl font-bold text-blue-600 font-mono">{staffMetrics?.myTodayOrders ?? kpis.todayOrders}</p>
            <p className="text-slate-400 text-xs mt-1">Hóa đơn bạn đã lập</p>
          </div>
          <div className="bg-white rounded-xl p-5 border border-slate-100 shadow-sm">
            <p className="text-slate-500 text-xs font-medium mb-1.5">Tổng đơn của bạn</p>
            <p className="text-2xl font-bold text-indigo-600 font-mono">{staffMetrics?.myTotalOrders ?? recentSales.length}</p>
            <p className="text-slate-400 text-xs mt-1">Lịch sử bán hàng cá nhân</p>
          </div>
          <div className="bg-white rounded-xl p-5 border border-slate-100 shadow-sm">
            <p className="text-slate-500 text-xs font-medium mb-1.5">Tổng sản phẩm</p>
            <p className="text-2xl font-bold text-violet-600 font-mono">{products.length}</p>
            <p className="text-slate-400 text-xs mt-1">{products.reduce((a, p) => a + p.stock, 0).toLocaleString()} đơn vị tồn</p>
          </div>
          <div className="bg-white rounded-xl p-5 border border-red-100 shadow-sm">
            <p className="text-slate-500 text-xs font-medium mb-1.5">Cảnh báo kho</p>
            <p className="text-2xl font-bold text-red-500 font-mono">{outOfStock.length + lowStock.length}</p>
            <p className="text-red-400 text-xs mt-1">{outOfStock.length} hết · {lowStock.length} thấp</p>
          </div>
        </div>
      )}

      {/* Revenue Charts: Manager only */}
      {isManager && (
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
            <div className="mb-4 flex items-center justify-between">
              <h2 className="font-semibold text-slate-800 text-sm">Doanh thu theo tháng</h2>
              <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-mono text-slate-400">VNĐ</span>
            </div>
            <ResponsiveContainer width="100%" height={190}>
              <BarChart data={revenueByMonth} margin={{ top: 0, right: 0, left: -4, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#F1F5F9" />
                <XAxis dataKey="month" interval={0} tick={{ fontSize: 10, fill: "#94A3B8" }} axisLine={false} tickLine={false} />
                <YAxis tickFormatter={formatVndAxis} tick={{ fontSize: 9, fill: "#94A3B8" }} axisLine={false} tickLine={false} width={58} />
                <Tooltip content={<MonthlyTip />} cursor={{ fill: "#F8FAFC" }} />
                <Bar dataKey="revenue" fill="#6366F1" radius={[3, 3, 0, 0]} maxBarSize={22} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      )}

      {/* Bottom grid */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <div className="lg:col-span-2 bg-white rounded-xl border border-slate-100 shadow-sm overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between">
            <h2 className="font-semibold text-slate-800 text-sm">{isManager ? "Giao dịch gần đây" : "Đơn hàng gần đây của bạn"}</h2>
            <span className="text-xs text-slate-400">{recentSales.length} đơn gần nhất</span>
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
            {recentSales.length === 0 && (
              <div className="px-5 py-8 text-center text-xs text-slate-400">Chưa có giao dịch nào</div>
            )}
          </div>
        </div>

        <div className="space-y-4">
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

          <div className="bg-white rounded-xl border border-slate-100 shadow-sm overflow-hidden">
            <div className="px-4 py-3.5 border-b border-slate-100">
              <h2 className="font-semibold text-slate-800 text-sm">{isManager ? "Nhập hàng gần đây" : "Phiếu nhập bạn tạo gần đây"}</h2>
            </div>
            <div className="divide-y divide-slate-50">
              {recentReceipts.map((r) => (
                <div key={r.id} className="flex items-center justify-between px-4 py-2.5">
                  <div>
                    <p className="text-xs font-semibold text-slate-700">{r.id}</p>
                    <p className="text-[10px] text-slate-400">{formatDate(r.date)} · {r.supplier.split(" ").slice(-2).join(" ")}</p>
                  </div>
                  <div className="text-right">
                    <p className="text-xs font-mono font-bold text-slate-700">{fmtShort(r.total)}</p>
                    <span className={`text-[10px] font-medium ${r.status === "completed" ? "text-emerald-500" : "text-amber-500"}`}>
                      {r.status === "completed" ? "Hoàn tất" : "Chờ xử lý"}
                    </span>
                  </div>
                </div>
              ))}
              {recentReceipts.length === 0 && (
                <div className="px-4 py-6 text-center text-xs text-slate-400">Chưa có phiếu nhập nào</div>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
