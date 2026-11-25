import { useEffect, useState } from "react";
import { Area, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, BarChart, Bar, ComposedChart, Line, PieChart, Pie, Cell } from "recharts";
import { apiRequest } from "../api/client";
import { AuthUser, ReportsData, fmt, fmtShort } from "../types";

type Period = "day" | "week" | "month";

const COLORS = ["#2563EB", "#6366F1", "#8B5CF6", "#06B6D4", "#94A3B8"];

const CustomTooltip = ({ active, payload, label }: any) => {
  if (active && payload?.length) {
    return (
      <div className="bg-slate-900 text-white px-3 py-2.5 rounded-xl text-xs shadow-xl space-y-1">
        <p className="text-slate-400 font-medium">{label}</p>
        {payload.map((p: any, i: number) => (
          <div key={i} className="flex items-center gap-2">
            <span className="w-2 h-2 rounded-full" style={{ background: p.color }} />
            <span className="text-slate-300">{p.name === "revenue" ? "Doanh thu" : p.name === "cost" ? "Chi phí" : "Lợi nhuận"}:</span>
            <span className="font-mono font-semibold">{fmtShort(p.value)}</span>
          </div>
        ))}
      </div>
    );
  }
  return null;
};

export default function Reports({ user }: { user: AuthUser }) {
  const [period, setPeriod] = useState<Period>("week");
  const [data, setData] = useState<ReportsData | null>(null);
  const isManager = user.role === "manager";

  useEffect(() => {
    if (!isManager) return;
    void apiRequest<ReportsData>("/api/reports").then(setData);
  }, [isManager]);

  if (!isManager) {
    return (
      <div className="flex items-center justify-center h-full">
        <div className="text-center">
          <div className="text-6xl mb-4">🔒</div>
          <h2 className="text-lg font-bold text-slate-700 mb-2">Truy cập bị hạn chế</h2>
          <p className="text-slate-400 text-sm">Bạn không có quyền xem trang báo cáo.</p>
        </div>
      </div>
    );
  }

  if (!data) {
    return <div className="p-6 text-sm text-slate-400">Đang tải báo cáo...</div>;
  }

  const { revenueByDay, revenueByWeek, revenueByMonth, categoryBreakdown, topProducts, products, stockInReceipts, stockOutReceipts } = data;

  const chartData = period === "day"
    ? revenueByDay.map((d) => ({ label: d.date, revenue: d.revenue, cost: d.cost, profit: d.revenue - d.cost, orders: d.orders }))
    : period === "week"
    ? revenueByWeek.map((d) => ({ label: d.label, revenue: d.revenue, cost: d.cost, profit: d.revenue - d.cost, orders: d.orders }))
    : revenueByMonth.map((m) => ({ label: m.month, revenue: m.revenue, cost: m.cost, profit: m.revenue - m.cost, orders: 0 }));

  const totalRevenue = chartData.reduce((a, d) => a + d.revenue, 0);
  const totalCost = chartData.reduce((a, d) => a + d.cost, 0);
  const totalProfit = totalRevenue - totalCost;
  const totalOrders = chartData.reduce((a, d) => a + (d.orders ?? 0), 0);
  const avgOrder = totalOrders > 0 ? totalRevenue / totalOrders : 0;
  const margin = totalRevenue > 0 ? (totalProfit / totalRevenue) * 100 : 0;
  const totalImportValue = stockInReceipts.filter((r) => r.status === "completed").reduce((a, r) => a + r.total, 0);
  const totalExportValue = stockOutReceipts.reduce((a, r) => a + r.total, 0);
  const maxSold = topProducts[0]?.sold || 1;

  return (
    <div className="p-6 space-y-6 max-w-[1400px]">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-xl font-bold text-slate-800">Báo cáo & Thống kê</h1>
          <p className="text-slate-400 text-sm mt-0.5">Doanh thu, lợi nhuận và tồn kho</p>
        </div>
        <div className="flex gap-1 bg-slate-100 rounded-xl p-1">
          {(["day", "week", "month"] as Period[]).map((p) => (
            <button key={p} onClick={() => setPeriod(p)}
              className={`px-4 py-1.5 rounded-lg text-sm font-medium transition-all ${period === p ? "bg-white shadow text-slate-800" : "text-slate-500 hover:text-slate-700"}`}>
              {p === "day" ? "7 ngày" : p === "week" ? "Tuần này" : "7 tháng"}
            </button>
          ))}
        </div>
      </div>

      {/* KPI row */}
      <div className="grid grid-cols-2 lg:grid-cols-5 gap-4">
        {[
          { label: "Tổng doanh thu", value: fmtShort(totalRevenue), color: "text-blue-600", border: "border-blue-100" },
          { label: "Tổng chi phí", value: fmtShort(totalCost), color: "text-slate-600", border: "border-slate-100" },
          { label: "Lợi nhuận", value: fmtShort(totalProfit), color: "text-emerald-600", border: "border-emerald-100" },
          { label: "Biên lợi nhuận", value: `${margin.toFixed(1)}%`, color: "text-violet-600", border: "border-violet-100" },
          { label: "Đơn trung bình", value: avgOrder > 0 ? fmtShort(avgOrder) : "—", color: "text-amber-600", border: "border-amber-100" },
        ].map((s) => (
          <div key={s.label} className={`bg-white rounded-xl p-4 border ${s.border} shadow-sm`}>
            <p className="text-slate-500 text-xs mb-1">{s.label}</p>
            <p className={`text-xl font-bold font-mono ${s.color}`}>{s.value}</p>
          </div>
        ))}
      </div>

      {/* Revenue + Profit chart */}
      <div className="bg-white rounded-xl p-5 border border-slate-100 shadow-sm">
        <div className="flex items-center justify-between mb-4">
          <h2 className="font-semibold text-slate-800 text-sm">Doanh thu & Lợi nhuận</h2>
          <div className="flex items-center gap-4 text-xs">
            <span className="flex items-center gap-1.5"><span className="w-3 h-0.5 bg-blue-500 inline-block rounded" />Doanh thu</span>
            <span className="flex items-center gap-1.5"><span className="w-3 h-0.5 bg-emerald-500 inline-block rounded" />Lợi nhuận</span>
            <span className="flex items-center gap-1.5"><span className="w-3 h-0.5 bg-red-400 inline-block rounded border-dashed" />Chi phí</span>
          </div>
        </div>
        <ResponsiveContainer width="100%" height={260}>
          <ComposedChart data={chartData} margin={{ top: 0, right: 0, left: 0, bottom: 0 }}>
            <defs>
              <linearGradient id="revGrad3" x1="0" y1="0" x2="0" y2="1">
                <stop offset="5%" stopColor="#2563EB" stopOpacity={0.12} />
                <stop offset="95%" stopColor="#2563EB" stopOpacity={0} />
              </linearGradient>
              <linearGradient id="profGrad" x1="0" y1="0" x2="0" y2="1">
                <stop offset="5%" stopColor="#10B981" stopOpacity={0.12} />
                <stop offset="95%" stopColor="#10B981" stopOpacity={0} />
              </linearGradient>
            </defs>
            <CartesianGrid strokeDasharray="3 3" stroke="#F1F5F9" />
            <XAxis dataKey="label" tick={{ fontSize: 11, fill: "#94A3B8" }} axisLine={false} tickLine={false} />
            <YAxis tickFormatter={(v) => fmtShort(v)} tick={{ fontSize: 10, fill: "#94A3B8" }} axisLine={false} tickLine={false} width={52} />
            <Tooltip content={<CustomTooltip />} />
            <Area type="monotone" dataKey="revenue" stroke="#2563EB" strokeWidth={2} fill="url(#revGrad3)" dot={false} name="revenue" />
            <Area type="monotone" dataKey="profit" stroke="#10B981" strokeWidth={2} fill="url(#profGrad)" dot={false} name="profit" />
            <Line type="monotone" dataKey="cost" stroke="#F87171" strokeWidth={1.5} strokeDasharray="5 4" dot={false} name="cost" />
          </ComposedChart>
        </ResponsiveContainer>
      </div>

      {/* Orders + Category pie */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <div className="lg:col-span-2 bg-white rounded-xl p-5 border border-slate-100 shadow-sm">
          <h2 className="font-semibold text-slate-800 text-sm mb-4">Số đơn hàng</h2>
          <ResponsiveContainer width="100%" height={180}>
            <BarChart data={chartData.filter((d) => d.orders > 0)} margin={{ top: 0, right: 0, left: 0, bottom: 0 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="#F1F5F9" />
              <XAxis dataKey="label" tick={{ fontSize: 11, fill: "#94A3B8" }} axisLine={false} tickLine={false} />
              <YAxis tick={{ fontSize: 10, fill: "#94A3B8" }} axisLine={false} tickLine={false} width={30} />
              <Bar dataKey="orders" fill="#6366F1" radius={[4, 4, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </div>

        <div className="bg-white rounded-xl border border-slate-100 shadow-sm p-5">
          <h2 className="font-semibold text-slate-800 text-sm mb-3">Tỷ trọng theo danh mục</h2>
          <ResponsiveContainer width="100%" height={140}>
            <PieChart>
              <Pie data={categoryBreakdown} cx="50%" cy="50%" innerRadius={38} outerRadius={60} dataKey="value" paddingAngle={3}>
                {categoryBreakdown.map((_, i) => <Cell key={i} fill={COLORS[i % COLORS.length]} />)}
              </Pie>
              <Tooltip />
            </PieChart>
          </ResponsiveContainer>
          <div className="space-y-1.5 mt-1">
            {categoryBreakdown.map((d, i) => (
              <div key={d.name} className="flex items-center justify-between text-xs">
                <div className="flex items-center gap-2">
                  <div className="w-2 h-2 rounded-full shrink-0" style={{ background: COLORS[i % COLORS.length] }} />
                  <span className="text-slate-600">{d.name}</span>
                </div>
                <span className="font-mono font-semibold text-slate-700">{d.value}%</span>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Top products */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="bg-white rounded-xl border border-slate-100 shadow-sm overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-100">
            <h2 className="font-semibold text-slate-800 text-sm">Top sản phẩm bán chạy</h2>
          </div>
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-slate-50 bg-slate-50/60">
                {["#", "Sản phẩm", "Đã bán", "Doanh thu", "Lợi nhuận"].map((h) => (
                  <th key={h} className="text-left px-4 py-2.5 text-slate-400 font-medium text-xs">{h}</th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-50">
              {topProducts.map((p, i) => (
                <tr key={p.id} className="hover:bg-slate-50/50 transition-colors">
                  <td className="px-4 py-3">
                    <span className={`text-xs font-bold font-mono ${i === 0 ? "text-amber-500" : i === 1 ? "text-slate-400" : i === 2 ? "text-orange-400" : "text-slate-300"}`}>{i + 1}</span>
                  </td>
                  <td className="px-4 py-3">
                    <p className="font-medium text-slate-700 text-xs">{p.name}</p>
                    <div className="mt-0.5 h-1 bg-slate-100 rounded-full w-28">
                      <div className="h-full bg-blue-500 rounded-full" style={{ width: `${(p.sold / maxSold) * 100}%` }} />
                    </div>
                  </td>
                  <td className="px-4 py-3 font-mono text-xs text-slate-600">{p.sold}</td>
                  <td className="px-4 py-3 font-mono text-xs font-semibold text-slate-800">{fmtShort(p.revenue)}</td>
                  <td className="px-4 py-3 font-mono text-xs font-semibold text-emerald-600">{fmtShort(p.revenue - p.cost)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {/* Import/export stats */}
        <div className="bg-white rounded-xl border border-slate-100 shadow-sm overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-100">
            <h2 className="font-semibold text-slate-800 text-sm">Thống kê nhập / xuất kho</h2>
          </div>
          <div className="p-5 space-y-4">
            <div className="grid grid-cols-2 gap-3">
              <div className="bg-blue-50 rounded-xl p-3 border border-blue-100">
                <p className="text-xs text-blue-500 font-medium mb-1">Tổng nhập kho</p>
                <p className="text-lg font-bold text-blue-700 font-mono">{fmt(totalImportValue)}</p>
                <p className="text-xs text-blue-400 mt-0.5">{stockInReceipts.filter((r) => r.status === "completed").length} phiếu hoàn tất</p>
              </div>
              <div className="bg-violet-50 rounded-xl p-3 border border-violet-100">
                <p className="text-xs text-violet-500 font-medium mb-1">Tổng xuất kho</p>
                <p className="text-lg font-bold text-violet-700 font-mono">{fmt(totalExportValue)}</p>
                <p className="text-xs text-violet-400 mt-0.5">{stockOutReceipts.length} phiếu xuất</p>
              </div>
            </div>

            <div className="border-t border-slate-100 pt-4">
              <p className="text-xs font-semibold text-slate-600 mb-3">Giá trị tồn kho hiện tại</p>
              <div className="space-y-2">
                {products.slice(0, 5).map((p) => (
                  <div key={p.id} className="flex items-center justify-between">
                    <span className="text-xs text-slate-600 truncate flex-1 pr-2">{p.name}</span>
                    <span className="text-xs font-mono font-semibold text-slate-700 shrink-0">{fmt(p.stock * p.buyPrice)}</span>
                  </div>
                ))}
                <div className="flex items-center justify-between border-t border-slate-100 pt-2 mt-2">
                  <span className="text-xs font-bold text-slate-700">Tổng cộng</span>
                  <span className="text-sm font-black text-blue-600 font-mono">{fmt(products.reduce((a, p) => a + p.stock * p.buyPrice, 0))}</span>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
