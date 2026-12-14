import { useEffect, useRef, useState } from "react";
import { apiRequest } from "../api/client";
import { AuthUser, fmt, Product, SaleOrder } from "../types";
import { addDays, formatDate, formatTime } from "../utils/format";

export default function Invoices({ user }: { user: AuthUser }) {
  const [saleOrders, setSaleOrders] = useState<SaleOrder[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [search, setSearch] = useState("");
  const [payFilter, setPayFilter] = useState<"all" | "cash" | "transfer">("all");
  const [dateFilter, setDateFilter] = useState<"all" | "today" | "yesterday">("all");
  const [detail, setDetail] = useState<SaleOrder | null>(null);
  const printRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    void Promise.all([
      apiRequest<SaleOrder[]>("/api/orders"),
      apiRequest<Product[]>("/api/products"),
    ]).then(([ordersData, productsData]) => {
      setSaleOrders(ordersData);
      setProducts(productsData);
    });
  }, []);

  const isManager = user.role === "manager";
  const latestDate = [...saleOrders.map((order) => order.date)].sort().at(-1) ?? "";
  const previousDate = latestDate ? addDays(latestDate, -1) : "";

  const filtered = saleOrders.filter((o) => {
    const q = search.trim().toLowerCase();
    const matchSearch =
      !q ||
      o.id.toLowerCase().includes(q) ||
      o.cashier.toLowerCase().includes(q) ||
      (o.customerName ?? "").toLowerCase().includes(q) ||
      (o.customerPhone ?? "").includes(q);
    const matchPay = payFilter === "all" || o.paymentMethod === payFilter;
    const matchDate = dateFilter === "all"
      ? true
      : dateFilter === "today" ? o.date === latestDate
      : o.date === previousDate;
    return matchSearch && matchPay && matchDate;
  });

  const totalRevenue = filtered.reduce((a, o) => a + o.total, 0);
  const totalDiscount = filtered.reduce((a, o) => a + o.discount, 0);
  const cashCount = filtered.filter((o) => o.paymentMethod === "cash").length;
  const transferCount = filtered.filter((o) => o.paymentMethod === "transfer").length;

  const exportCsv = () => {
    const rows = [
      ["Mã hóa đơn", "Ngày", "Giờ", "Khách hàng", "SĐT", "Thu ngân", "Thanh toán", "Tổng tiền"],
      ...filtered.map((order) => [
        order.id,
        order.date,
        order.time,
        order.customerName ?? "",
        order.customerPhone ?? "",
        order.cashier,
        order.paymentMethod === "cash" ? "Tiền mặt" : "Chuyển khoản",
        String(order.total),
      ]),
    ];
    const content = "\uFEFF" + rows.map((row) => row.map((cell) => `"${String(cell).replace(/"/g, '""')}"`).join(",")).join("\n");
    const url = URL.createObjectURL(new Blob([content], { type: "text/csv;charset=utf-8" }));
    const link = document.createElement("a");
    link.href = url;
    link.download = "lich-su-hoa-don.csv";
    link.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="p-6 space-y-5 max-w-[1400px]">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-xl font-bold text-slate-800">Lịch sử hóa đơn</h1>
          <p className="text-slate-400 text-sm mt-0.5">{isManager ? "Tất cả hóa đơn" : "Hóa đơn của bạn"} · {saleOrders.length} hóa đơn</p>
        </div>
        <button onClick={exportCsv} className="border border-slate-200 text-slate-600 hover:bg-slate-50 text-sm font-medium px-4 py-2 rounded-lg transition-colors flex items-center gap-2">
          <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}><path strokeLinecap="round" strokeLinejoin="round" d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-4l-4 4m0 0l-4-4m4 4V4"/></svg>
          Xuất báo cáo
        </button>
      </div>

      {/* Summary */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        {[
          { label: "Số hóa đơn", value: String(filtered.length), color: "text-slate-800", sub: "hóa đơn trong kỳ" },
          { label: "Tổng doanh thu", value: (totalRevenue / 1_000_000).toFixed(2) + "M₫", color: "text-blue-600", sub: `Trừ ${fmt(totalDiscount)} giảm giá` },
          { label: "Tiền mặt", value: String(cashCount), color: "text-emerald-600", sub: `${Math.round((cashCount / filtered.length) * 100) || 0}% tổng đơn` },
          { label: "Chuyển khoản", value: String(transferCount), color: "text-violet-600", sub: `${Math.round((transferCount / filtered.length) * 100) || 0}% tổng đơn` },
        ].map((s) => (
          <div key={s.label} className="bg-white rounded-xl p-4 border border-slate-100 shadow-sm">
            <p className="text-slate-500 text-xs mb-1">{s.label}</p>
            <p className={`text-2xl font-bold font-mono ${s.color}`}>{s.value}</p>
            <p className="text-slate-400 text-xs mt-1">{s.sub}</p>
          </div>
        ))}
      </div>

      {/* Filters */}
      <div className="bg-white rounded-xl border border-slate-100 shadow-sm p-4 flex gap-3 flex-wrap items-center">
        <div className="relative flex-1 min-w-[200px]">
          <svg className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}><circle cx="11" cy="11" r="8"/><path d="M21 21l-4.35-4.35"/></svg>
          <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Tìm mã hóa đơn, thu ngân, khách hàng..."
            className="w-full pl-9 pr-3 py-2 border border-slate-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-blue-500/30 focus:border-blue-400" />
        </div>
        <div className="flex gap-1.5">
          {(["all", "today", "yesterday"] as const).map((d) => (
            <button key={d} onClick={() => setDateFilter(d)}
              className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors ${dateFilter === d ? "bg-slate-700 text-white" : "bg-slate-100 text-slate-600 hover:bg-slate-200"}`}>
              {d === "all" ? "Tất cả" : d === "today" ? "Hôm nay" : "Hôm qua"}
            </button>
          ))}
        </div>
        <div className="flex gap-1.5">
          {(["all", "cash", "transfer"] as const).map((p) => (
            <button key={p} onClick={() => setPayFilter(p)}
              className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors ${payFilter === p ? "bg-blue-600 text-white" : "bg-slate-100 text-slate-600 hover:bg-slate-200"}`}>
              {p === "all" ? "Tất cả PT" : p === "cash" ? "💵 Tiền mặt" : "📱 Chuyển khoản"}
            </button>
          ))}
        </div>
      </div>

      {/* Table */}
      <div className="bg-white rounded-xl border border-slate-100 shadow-sm overflow-hidden">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-slate-100 bg-slate-50/60">
              {["Mã hóa đơn", "Ngày / Giờ", "Sản phẩm", "Tạm tính", "Giảm giá", "Tổng tiền", "Thanh toán", "Thu ngân", "Hành động"].map((h) => (
                <th key={h} className="text-left px-4 py-3 text-slate-500 font-medium text-xs uppercase tracking-wide">{h}</th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-50">
            {filtered.map((o) => (
              <tr key={o.id} className="hover:bg-slate-50/50 transition-colors">
                <td className="px-4 py-3 font-mono text-xs font-bold text-blue-600">{o.id}</td>
                <td className="px-4 py-3 text-slate-500 text-xs">
                  {formatDate(o.date)}<br /><span className="font-mono text-slate-400">{formatTime(o.time)}</span>
                </td>
                <td className="px-4 py-3 text-slate-600 text-xs max-w-[180px]">
                  <p className="truncate">{o.items.map((i) => `${i.name} x${i.qty}`).join(", ")}</p>
                  <p className="text-slate-400 mt-0.5">{o.items.length} sản phẩm{o.customerName ? ` · ${o.customerName}` : ""}</p>
                </td>
                <td className="px-4 py-3 font-mono text-xs text-slate-500">{fmt(o.subtotal)}</td>
                <td className="px-4 py-3 font-mono text-xs text-emerald-600">{o.discount > 0 ? `-${fmt(o.discount)}` : "—"}</td>
                <td className="px-4 py-3 font-mono font-bold text-slate-800">{fmt(o.total)}</td>
                <td className="px-4 py-3">
                  <span className={`text-xs px-2 py-0.5 rounded-full font-medium ${o.paymentMethod === "cash" ? "bg-emerald-50 text-emerald-600" : "bg-blue-50 text-blue-600"}`}>
                    {o.paymentMethod === "cash" ? "Tiền mặt" : "Chuyển khoản"}
                  </span>
                </td>
                <td className="px-4 py-3 text-xs text-slate-600">{o.cashier}</td>
                <td className="px-4 py-3">
                  <button onClick={() => setDetail(o)} className="text-xs text-blue-600 hover:bg-blue-50 px-2.5 py-1 rounded-lg transition-colors font-medium">
                    Xem / In
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
          <tfoot>
            <tr className="border-t-2 border-slate-200 bg-slate-50">
              <td colSpan={5} className="px-4 py-3 text-sm font-bold text-slate-700">Tổng cộng ({filtered.length} hóa đơn)</td>
              <td className="px-4 py-3 font-mono font-black text-blue-600 text-base">{fmt(totalRevenue)}</td>
              <td colSpan={3} />
            </tr>
          </tfoot>
        </table>
        {filtered.length === 0 && <div className="text-center py-10 text-slate-400 text-sm">Không có hóa đơn nào</div>}
      </div>

      {/* Invoice detail modal */}
      {detail && (
        <div className="fixed inset-0 bg-black/40 z-50 flex items-center justify-center p-4" onClick={() => setDetail(null)}>
          <div className="bg-white rounded-2xl shadow-2xl w-80" onClick={(e) => e.stopPropagation()}>
            <div ref={printRef} className="p-6">
              <div className="text-center mb-5">
                <div className="w-12 h-12 bg-blue-600 rounded-xl flex items-center justify-center mx-auto mb-3 text-white font-black text-xl">M</div>
                <h3 className="font-black text-slate-800 text-base">Mini Mart Management</h3>
                <p className="text-slate-400 text-xs">123 Đường Lê Lợi, Q.1, TP.HCM</p>
                <p className="text-slate-400 text-xs">ĐT: 028.1234.5678</p>
              </div>

              <div className="border-t border-dashed border-slate-200 pt-3 pb-3 mb-3">
                <p className="text-center text-sm font-black text-slate-800 uppercase tracking-widest mb-2">Hóa đơn bán hàng</p>
                <div className="space-y-0.5 text-xs">
                  <div className="flex justify-between"><span className="text-slate-500">Mã HĐ</span><span className="font-mono font-bold text-blue-600">{detail.id}</span></div>
                  <div className="flex justify-between"><span className="text-slate-500">Ngày giờ</span><span className="font-mono">{formatDate(detail.date)} · {formatTime(detail.time)}</span></div>
                  <div className="flex justify-between"><span className="text-slate-500">Thu ngân</span><span className="font-medium">{detail.cashier}</span></div>
                  <div className="flex justify-between"><span className="text-slate-500">Thanh toán</span><span>{detail.paymentMethod === "cash" ? "Tiền mặt" : "Chuyển khoản"}</span></div>
                  {detail.customerName && <div className="flex justify-between"><span className="text-slate-500">Khách hàng</span><span>{detail.customerName}</span></div>}
                  {detail.customerPhone && <div className="flex justify-between"><span className="text-slate-500">SĐT khách</span><span className="font-mono">{detail.customerPhone}</span></div>}
                </div>
              </div>

              <div className="border-t border-dashed border-slate-200 pt-3 mb-3 space-y-1.5">
                <p className="text-[10px] text-slate-400 font-semibold uppercase tracking-wider mb-2">Chi tiết sản phẩm</p>
                {detail.items.map((item) => {
                  const p = products.find((x) => x.id === item.productId);
                  return (
                    <div key={item.productId}>
                      <p className="text-xs text-slate-700 font-medium">{p?.name ?? item.name}</p>
                      <div className="flex justify-between text-xs text-slate-500">
                        <span>{item.qty} × {fmt(item.price)}</span>
                        <span className="font-semibold text-slate-700">{fmt(item.qty * item.price)}</span>
                      </div>
                    </div>
                  );
                })}
              </div>

              <div className="border-t border-slate-200 pt-3 space-y-1">
                <div className="flex justify-between text-sm"><span className="text-slate-500">Tạm tính</span><span className="font-mono">{fmt(detail.subtotal)}</span></div>
                {detail.discount > 0 && <div className="flex justify-between text-sm"><span className="text-slate-500">Giảm giá</span><span className="font-mono text-emerald-600">-{fmt(detail.discount)}</span></div>}
                <div className="flex justify-between text-base font-black border-t border-slate-200 pt-1.5 mt-1.5">
                  <span>TỔNG CỘNG</span><span className="font-mono text-blue-600">{fmt(detail.total)}</span>
                </div>
              </div>
              <p className="text-center text-[10px] text-slate-400 mt-4 italic">Cảm ơn quý khách! Hẹn gặp lại.</p>
            </div>
            <div className="px-6 pb-5 flex gap-2">
              <button onClick={() => setDetail(null)} className="flex-1 py-2.5 border border-slate-200 text-slate-600 rounded-xl text-sm hover:bg-slate-50 transition-colors">Đóng</button>
              <button onClick={() => window.print()} className="flex-1 py-2.5 bg-blue-600 hover:bg-blue-700 text-white rounded-xl text-sm font-semibold transition-colors flex items-center justify-center gap-1.5">
                <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}><path strokeLinecap="round" strokeLinejoin="round" d="M17 17h2a2 2 0 002-2v-4a2 2 0 00-2-2H5a2 2 0 00-2 2v4a2 2 0 002 2h2m2 4h6a2 2 0 002-2v-4a2 2 0 00-2-2H9a2 2 0 00-2 2v4a2 2 0 002 2zm8-12V5a2 2 0 00-2-2H9a2 2 0 00-2 2v4h10z"/></svg>
                In hóa đơn
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
