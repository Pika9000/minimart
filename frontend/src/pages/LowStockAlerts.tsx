import { useEffect, useState } from "react";
import { apiRequest } from "../api/client";
import { Page } from "../components/Sidebar";
import { AuthUser, fmt, Product, SaleOrder } from "../types";
import { formatDate, getTodayIso } from "../utils/format";

export default function LowStockAlerts({ user, onNavigate }: { user: AuthUser; onNavigate?: (p: Page) => void }) {
  const [products, setProducts] = useState<Product[]>([]);
  const [saleOrders, setSaleOrders] = useState<SaleOrder[]>([]);
  const [catFilter, setCatFilter] = useState("Tất cả");

  useEffect(() => {
    void Promise.all([
      apiRequest<Product[]>("/api/products"),
      apiRequest<SaleOrder[]>("/api/orders"),
    ]).then(([prods, orders]) => {
      setProducts(prods);
      setSaleOrders(orders);
    });
  }, []);

  const todayIso = getTodayIso();
  const referenceDate = [...saleOrders.map((order) => order.date)].sort().at(-1) ?? todayIso;
  const expiryLimit = new Date(new Date(`${referenceDate}T00:00:00`).getTime() + 60 * 86400000);

  const outOfStock = products.filter((p) => p.stock === 0);
  const critical = products.filter((p) => p.stock > 0 && p.stock <= p.minStock / 2);
  const low = products.filter((p) => p.stock > p.minStock / 2 && p.stock <= p.minStock);
  const expiringSoon = products.filter((p) => p.expiry && new Date(p.expiry) >= new Date(referenceDate) && new Date(p.expiry) <= expiryLimit && p.stock > 0);

  const alertProducts = products.filter((p) => p.stock <= p.minStock);
  const categories = ["Tất cả", ...Array.from(new Set(alertProducts.map((p) => p.category)))];
  const filtered = catFilter === "Tất cả" ? alertProducts : alertProducts.filter((p) => p.category === catFilter);
  const isManager = user.role === "manager";

  const stockCoverage = (p: Product) => {
    const sold = saleOrders.reduce((sum, order) => sum + order.items.filter((item) => item.productId === p.id).reduce((itemSum, item) => itemSum + item.qty, 0), 0);
    if (sold === 0) return null;
    return Math.floor(p.stock / (sold / 30));
  };

  return (
    <div className="p-6 space-y-5 max-w-[1200px]">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-xl font-bold text-slate-800">Cảnh báo tồn kho</h1>
          <p className="text-slate-400 text-sm mt-0.5">{alertProducts.length} sản phẩm cần chú ý</p>
        </div>
        {isManager && onNavigate && (
          <button onClick={() => onNavigate("purchase-orders")} className="bg-blue-600 hover:bg-blue-700 text-white text-sm font-medium px-4 py-2 rounded-lg transition-colors flex items-center gap-2">
            <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}><path strokeLinecap="round" strokeLinejoin="round" d="M12 4v16m8-8H4"/></svg>
            Tạo đơn đặt hàng
          </button>
        )}
      </div>

      {/* Alert summary cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-red-600 rounded-xl p-5 text-white shadow-lg shadow-red-200">
          <div className="flex items-center justify-between mb-2">
            <p className="text-red-100 text-sm font-medium">Hết hàng</p>
            <span className="text-2xl">🚨</span>
          </div>
          <p className="text-3xl font-black font-mono">{outOfStock.length}</p>
          <p className="text-red-200 text-xs mt-1">sản phẩm cần nhập gấp</p>
        </div>
        <div className="bg-amber-500 rounded-xl p-5 text-white shadow-lg shadow-amber-200">
          <div className="flex items-center justify-between mb-2">
            <p className="text-amber-100 text-sm font-medium">Tồn rất thấp</p>
            <span className="text-2xl">⚠️</span>
          </div>
          <p className="text-3xl font-black font-mono">{critical.length}</p>
          <p className="text-amber-100 text-xs mt-1">dưới 50% mức tối thiểu</p>
        </div>
        <div className="bg-yellow-400 rounded-xl p-5 text-slate-800 shadow-lg shadow-yellow-200">
          <div className="flex items-center justify-between mb-2">
            <p className="text-yellow-800 text-sm font-medium">Tồn thấp</p>
            <span className="text-2xl">📉</span>
          </div>
          <p className="text-3xl font-black font-mono">{low.length}</p>
          <p className="text-yellow-700 text-xs mt-1">cần theo dõi</p>
        </div>
        <div className="bg-orange-500 rounded-xl p-5 text-white shadow-lg shadow-orange-200">
          <div className="flex items-center justify-between mb-2">
            <p className="text-orange-100 text-sm font-medium">Gần hết hạn</p>
            <span className="text-2xl">📅</span>
          </div>
          <p className="text-3xl font-black font-mono">{expiringSoon.length}</p>
          <p className="text-orange-100 text-xs mt-1">hết hạn trong 60 ngày</p>
        </div>
      </div>

      {/* Out of stock section */}
      {outOfStock.length > 0 && (
        <div className="bg-white rounded-xl border border-red-200 shadow-sm overflow-hidden">
          <div className="px-5 py-3.5 bg-red-50 border-b border-red-200 flex items-center gap-2">
            <span className="text-red-500 text-base">🚨</span>
            <h2 className="font-bold text-red-700 text-sm">Hết hàng hoàn toàn ({outOfStock.length} sản phẩm)</h2>
          </div>
          <div className="divide-y divide-slate-50">
            {outOfStock.map((p) => (
              <div key={p.id} className="flex items-center justify-between px-5 py-3 hover:bg-red-50/30 transition-colors">
                <div className="flex items-center gap-3">
                  <div className="w-9 h-9 rounded-lg bg-red-100 flex items-center justify-center text-red-500 font-bold text-sm">{p.name.charAt(0)}</div>
                  <div>
                    <p className="font-semibold text-slate-800 text-sm">{p.name}</p>
                    <p className="text-xs text-slate-400 font-mono">{p.sku} · {p.category}</p>
                  </div>
                </div>
                <div className="flex items-center gap-6">
                  <div className="text-right">
                    <p className="text-xs text-slate-400">Tồn tối thiểu</p>
                    <p className="font-mono font-bold text-slate-600">{p.minStock} {p.unit}</p>
                  </div>
                  <div className="text-right">
                    <p className="text-xs text-slate-400">Giá nhập</p>
                    <p className="font-mono font-bold text-slate-700">{fmt(p.buyPrice)}</p>
                  </div>
                  <span className="bg-red-100 text-red-600 font-bold text-xs px-3 py-1.5 rounded-full">HẾT HÀNG</span>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Expiring soon */}
      {expiringSoon.length > 0 && (
        <div className="bg-white rounded-xl border border-orange-200 shadow-sm overflow-hidden">
          <div className="px-5 py-3.5 bg-orange-50 border-b border-orange-200 flex items-center gap-2">
            <span className="text-orange-500 text-base">📅</span>
            <h2 className="font-bold text-orange-700 text-sm">Sắp hết hạn sử dụng ({expiringSoon.length} sản phẩm)</h2>
          </div>
          <div className="divide-y divide-slate-50">
            {expiringSoon.map((p) => {
              const daysLeft = Math.ceil((new Date(p.expiry!).getTime() - new Date(referenceDate).getTime()) / (1000 * 60 * 60 * 24));
              return (
                <div key={p.id} className="flex items-center justify-between px-5 py-3 hover:bg-orange-50/30 transition-colors">
                  <div className="flex items-center gap-3">
                    <div className="w-9 h-9 rounded-lg bg-orange-100 flex items-center justify-center text-orange-500 font-bold text-sm">{p.name.charAt(0)}</div>
                    <div>
                      <p className="font-semibold text-slate-800 text-sm">{p.name}</p>
                      <p className="text-xs text-slate-400 font-mono">{p.sku} · HSD: {formatDate(p.expiry)}</p>
                    </div>
                  </div>
                  <div className="flex items-center gap-6">
                    <div className="text-right">
                      <p className="text-xs text-slate-400">Tồn kho</p>
                      <p className="font-mono font-bold text-slate-600">{p.stock} {p.unit}</p>
                    </div>
                    <span className={`font-bold text-xs px-3 py-1.5 rounded-full ${daysLeft <= 10 ? "bg-red-100 text-red-600" : "bg-orange-100 text-orange-600"}`}>
                      Còn {daysLeft} ngày
                    </span>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Low stock table with filters */}
      <div className="bg-white rounded-xl border border-slate-100 shadow-sm overflow-hidden">
        <div className="px-5 py-3.5 border-b border-slate-100 flex items-center justify-between flex-wrap gap-2">
          <h2 className="font-bold text-slate-800 text-sm">Tồn kho thấp — cần nhập hàng</h2>
          <div className="flex gap-1.5">
            {categories.map((c) => (
              <button key={c} onClick={() => setCatFilter(c)}
                className={`px-2.5 py-1 rounded-lg text-xs font-medium transition-colors ${catFilter === c ? "bg-blue-600 text-white" : "bg-slate-100 text-slate-600 hover:bg-slate-200"}`}>
                {c}
              </button>
            ))}
          </div>
        </div>
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-slate-100 bg-slate-50/60">
              {["Sản phẩm", "SKU", "Danh mục", "Tồn hiện tại", "Tồn tối thiểu", "Tồn theo ngày*", "Giá nhập", "Cảnh báo"].map((h) => (
                <th key={h} className="text-left px-4 py-2.5 text-slate-500 font-medium text-xs uppercase tracking-wide">{h}</th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-50">
            {filtered.map((p) => {
              const pct = p.minStock > 0 ? (p.stock / p.minStock) * 100 : 100;
              const coverage = stockCoverage(p);
              return (
                <tr key={p.id} className="hover:bg-slate-50/50 transition-colors">
                  <td className="px-4 py-3">
                    <div className="flex items-center gap-2.5">
                      <div className={`w-8 h-8 rounded-lg flex items-center justify-center text-white text-xs font-bold ${p.stock === 0 ? "bg-red-500" : pct <= 50 ? "bg-amber-500" : "bg-yellow-400"}`}>
                        {p.name.charAt(0)}
                      </div>
                      <span className="font-medium text-slate-700 text-sm">{p.name}</span>
                    </div>
                  </td>
                  <td className="px-4 py-3 font-mono text-xs text-slate-400">{p.sku}</td>
                  <td className="px-4 py-3"><span className="text-xs bg-violet-50 text-violet-600 px-2 py-0.5 rounded-full">{p.category}</span></td>
                  <td className="px-4 py-3">
                    <div className="flex items-center gap-2">
                      <span className={`font-mono font-bold text-sm ${p.stock === 0 ? "text-red-600" : pct <= 50 ? "text-amber-600" : "text-yellow-600"}`}>
                        {p.stock}
                      </span>
                      <span className="text-xs text-slate-400">{p.unit}</span>
                    </div>
                    <div className="mt-1 h-1 w-20 bg-slate-100 rounded-full overflow-hidden">
                      <div className={`h-full rounded-full ${p.stock === 0 ? "bg-red-500" : pct <= 50 ? "bg-amber-500" : "bg-yellow-400"}`} style={{ width: `${Math.min(pct, 100)}%` }} />
                    </div>
                  </td>
                  <td className="px-4 py-3 font-mono text-xs text-slate-500">{p.minStock} {p.unit}</td>
                  <td className="px-4 py-3">
                    {coverage !== null ? (
                      <span className={`text-xs font-mono font-semibold ${coverage <= 3 ? "text-red-500" : coverage <= 7 ? "text-amber-500" : "text-slate-600"}`}>
                        ~{coverage} ngày
                      </span>
                    ) : <span className="text-slate-300 text-xs">—</span>}
                  </td>
                  <td className="px-4 py-3 font-mono text-xs text-slate-600">{fmt(p.buyPrice)}</td>
                  <td className="px-4 py-3">
                    {p.stock === 0
                      ? <span className="text-xs font-bold bg-red-100 text-red-600 px-2 py-0.5 rounded-full">Hết hàng</span>
                      : pct <= 50
                      ? <span className="text-xs font-bold bg-amber-100 text-amber-700 px-2 py-0.5 rounded-full">Rất thấp</span>
                      : <span className="text-xs font-bold bg-yellow-100 text-yellow-700 px-2 py-0.5 rounded-full">Thấp</span>}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
        {filtered.length === 0 && <div className="text-center py-10 text-slate-400 text-sm">Không có sản phẩm nào</div>}
        <div className="px-4 py-3 border-t border-slate-100 bg-slate-50/50">
          <p className="text-[10px] text-slate-400">* Tồn theo ngày: ước tính số ngày có thể bán dựa theo lượng bán trung bình</p>
        </div>
      </div>
    </div>
  );
}
