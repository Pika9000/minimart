import { useEffect, useState } from "react";
import { apiRequest } from "../api/client";
import ReceiveOrderModal from "../components/ReceiveOrderModal";
import { fmt, Product, PurchaseOrder, Supplier } from "../types";
import { formatDate } from "../utils/format";

type POStatus = "draft" | "sent" | "received" | "cancelled";

const STATUS_META: Record<POStatus, { label: string; color: string; bg: string }> = {
  draft: { label: "Nháp", color: "text-slate-600", bg: "bg-slate-100" },
  sent: { label: "Đã gửi NCC", color: "text-blue-600", bg: "bg-blue-50" },
  received: { label: "Đã nhận hàng", color: "text-emerald-600", bg: "bg-emerald-50" },
  cancelled: { label: "Đã hủy", color: "text-red-500", bg: "bg-red-50" },
};

interface CartItem { productId: string; qty: number; unitPrice: number; }

export default function PurchaseOrders() {
  const [suppliers, setSuppliers] = useState<Supplier[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [orders, setOrders] = useState<PurchaseOrder[]>([]);
  const [tab, setTab] = useState<"list" | "create">("list");
  const [statusFilter, setStatusFilter] = useState<"all" | POStatus>("all");
  const [search, setSearch] = useState("");
  const [productSearch, setProductSearch] = useState("");
  const [cart, setCart] = useState<CartItem[]>([]);
  const [supplier, setSupplier] = useState("");
  const [expectedDate, setExpectedDate] = useState("");
  const [note, setNote] = useState("");
  const [detailOrder, setDetailOrder] = useState<PurchaseOrder | null>(null);
  const [receivingOrder, setReceivingOrder] = useState<PurchaseOrder | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [message, setMessage] = useState("");

  const loadData = async () => {
    const [poList, prodList, supList] = await Promise.all([
      apiRequest<PurchaseOrder[]>("/api/purchase-orders"),
      apiRequest<Product[]>("/api/products"),
      apiRequest<Supplier[]>("/api/suppliers"),
    ]);
    setOrders(poList);
    setProducts(prodList);
    setSuppliers(supList);
    const active = supList.filter((s) => s.status === "active");
    setSupplier((prev) => prev || active[0]?.name || "");
  };

  useEffect(() => {
    void loadData();
  }, []);

  const activeSuppliers = suppliers.filter((item) => item.status === "active");
  const lowStockProducts = products.filter((p) => p.stock <= p.minStock);
  const filteredOrders = orders.filter((o) => {
    const matchStatus = statusFilter === "all" || o.status === statusFilter;
    const q = search.trim().toLowerCase();
    const matchSearch = !q || o.id.toLowerCase().includes(q) || o.supplier.toLowerCase().includes(q);
    return matchStatus && matchSearch;
  });
  const filteredProducts = products.filter((p) =>
    p.name.toLowerCase().includes(productSearch.toLowerCase()) || p.sku.toLowerCase().includes(productSearch.toLowerCase()),
  );

  const notify = (text: string) => {
    setMessage(text);
    window.setTimeout(() => setMessage(""), 3000);
  };

  const addToCart = (pid: string) => {
    const p = products.find((x) => x.id === pid);
    if (!p) return;
    setCart((prev) => {
      const ex = prev.find((c) => c.productId === pid);
      if (ex) return prev.map((c) => c.productId === pid ? { ...c, qty: c.qty + 1 } : c);
      return [...prev, { productId: pid, qty: 1, unitPrice: p.buyPrice }];
    });
  };

  const removeFromCart = (pid: string) => setCart((prev) => prev.filter((c) => c.productId !== pid));
  const updateField = (pid: string, field: "qty" | "unitPrice", val: number) => {
    setCart((prev) => prev.map((c) => c.productId === pid ? { ...c, [field]: val } : c));
  };

  const totalAmount = cart.reduce((a, c) => a + c.qty * c.unitPrice, 0);

  const saveOrder = async (asDraft: boolean) => {
    if (cart.length === 0 || !supplier || cart.some((item) => item.qty <= 0 || item.unitPrice < 0)) return;
    setSubmitting(true);
    try {
      await apiRequest<PurchaseOrder>("/api/purchase-orders", {
        method: "POST",
        body: JSON.stringify({
          supplier,
          items: cart,
          status: asDraft ? "draft" : "sent",
          expectedDate: expectedDate || undefined,
          note: note || undefined,
        }),
      });
      setCart([]);
      setSupplier(activeSuppliers[0]?.name ?? "");
      setExpectedDate("");
      setNote("");
      setTab("list");
      await loadData();
      notify(asDraft ? "Đã lưu đơn đặt hàng nháp" : "Đã tạo và gửi đơn đặt hàng");
    } catch (err) {
      notify(err instanceof Error ? err.message : "Không thể tạo đơn đặt hàng.");
    } finally {
      setSubmitting(false);
    }
  };

  const updateStatus = async (id: string, status: POStatus) => {
    try {
      await apiRequest<PurchaseOrder>(`/api/purchase-orders/${id}/status`, {
        method: "PATCH",
        body: JSON.stringify({ status }),
      });
      await loadData();
      notify(status === "sent" ? "Đã gửi đơn đến nhà cung cấp" : "Đã hủy đơn đặt hàng");
    } catch (err) {
      notify(err instanceof Error ? err.message : "Không thể cập nhật trạng thái đơn.");
    }
  };

  return (
    <div className="p-6 space-y-5 max-w-[1400px]">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-xl font-bold text-slate-800">Đặt hàng nhà cung cấp</h1>
          <p className="text-slate-400 text-sm mt-0.5">{orders.length} đơn đặt hàng · {lowStockProducts.length} sản phẩm cần nhập</p>
        </div>
        <div className="flex gap-2">
          <button onClick={() => setTab("list")} className={`px-4 py-2 rounded-lg text-sm font-medium transition-colors ${tab === "list" ? "bg-blue-600 text-white" : "bg-white border border-slate-200 text-slate-600 hover:bg-slate-50"}`}>Danh sách đơn</button>
          <button onClick={() => setTab("create")} className={`px-4 py-2 rounded-lg text-sm font-medium transition-colors ${tab === "create" ? "bg-blue-600 text-white" : "bg-white border border-slate-200 text-slate-600 hover:bg-slate-50"}`}>+ Tạo đơn đặt hàng</button>
        </div>
      </div>

      {tab === "list" ? (
        <>
          {lowStockProducts.length > 0 && (
            <div className="bg-amber-50 border border-amber-200 rounded-xl p-4 flex items-start gap-3">
              <span className="text-xl shrink-0">⚠️</span>
              <div>
                <p className="text-sm font-semibold text-amber-800 mb-1">{lowStockProducts.length} sản phẩm tồn kho thấp — cần lên đơn nhập</p>
                <div className="flex flex-wrap gap-2">
                  {lowStockProducts.map((p) => (
                    <span key={p.id} className="text-xs bg-amber-100 text-amber-700 px-2 py-0.5 rounded-full">
                      {p.name} ({p.stock}/{p.minStock} {p.unit})
                    </span>
                  ))}
                </div>
              </div>
            </div>
          )}

          <div className="bg-white rounded-xl border border-slate-100 shadow-sm p-4 flex gap-3 flex-wrap items-center">
            <div className="relative flex-1 min-w-[200px]">
              <svg className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}><circle cx="11" cy="11" r="8"/><path d="M21 21l-4.35-4.35"/></svg>
              <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Tìm theo mã đơn, nhà cung cấp..."
                className="w-full pl-9 pr-3 py-2 border border-slate-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-blue-500/30 focus:border-blue-400" />
            </div>
            <div className="flex gap-2">
              {(["all", "draft", "sent", "received", "cancelled"] as const).map((s) => (
                <button key={s} onClick={() => setStatusFilter(s)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors ${statusFilter === s ? "bg-blue-600 text-white" : "bg-slate-100 text-slate-600 hover:bg-slate-200"}`}>
                  {s === "all" ? "Tất cả" : STATUS_META[s].label}
                </button>
              ))}
            </div>
          </div>

          <div className="bg-white rounded-xl border border-slate-100 shadow-sm overflow-hidden">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-slate-100 bg-slate-50/60">
                  {["Mã đơn", "Ngày tạo", "Nhà cung cấp", "Ngày dự kiến", "Số mặt hàng", "Tổng tiền", "Trạng thái", "Hành động"].map((h) => (
                    <th key={h} className="text-left px-4 py-3 text-slate-500 font-medium text-xs uppercase tracking-wide">{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-50">
                {filteredOrders.map((o) => {
                  const meta = STATUS_META[o.status];
                  return (
                    <tr key={o.id} className="hover:bg-slate-50/50 transition-colors">
                      <td className="px-4 py-3 font-mono text-xs font-bold text-blue-600">{o.id}</td>
                      <td className="px-4 py-3 text-slate-600 text-sm">{formatDate(o.date)}</td>
                      <td className="px-4 py-3 font-medium text-slate-700">{o.supplier}</td>
                      <td className="px-4 py-3 text-slate-500 text-sm">{formatDate(o.expectedDate)}</td>
                      <td className="px-4 py-3 font-mono text-center text-slate-600">{o.items.length}</td>
                      <td className="px-4 py-3 font-mono font-bold text-slate-800">{fmt(o.total)}</td>
                      <td className="px-4 py-3">
                        <span className={`text-xs font-semibold px-2.5 py-1 rounded-full ${meta.bg} ${meta.color}`}>{meta.label}</span>
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex gap-1">
                          <button onClick={() => setDetailOrder(o)} className="text-xs text-blue-600 hover:bg-blue-50 px-2 py-1 rounded-lg transition-colors font-medium">Chi tiết</button>
                          {o.status === "sent" && (
                            <button onClick={() => setReceivingOrder(o)} className="text-xs text-emerald-600 hover:bg-emerald-50 px-2 py-1 rounded-lg transition-colors font-medium">Nhận hàng</button>
                          )}
                          {o.status === "draft" && (
                            <>
                              <button onClick={() => void updateStatus(o.id, "sent")} className="text-xs text-blue-600 hover:bg-blue-50 px-2 py-1 rounded-lg transition-colors font-medium">Gửi NCC</button>
                              <button onClick={() => void updateStatus(o.id, "cancelled")} className="text-xs text-red-400 hover:bg-red-50 px-2 py-1 rounded-lg transition-colors font-medium">Hủy</button>
                            </>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
            {filteredOrders.length === 0 && <div className="text-center py-10 text-slate-400 text-sm">Không có đơn đặt hàng nào</div>}
          </div>
        </>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-5 gap-4">
          <div className="lg:col-span-3 space-y-3">
            <div className="bg-white rounded-xl border border-slate-100 shadow-sm p-4">
              <p className="text-sm font-semibold text-slate-700 mb-2">Sản phẩm cần nhập (tồn thấp)</p>
              <div className="flex flex-wrap gap-2">
                {lowStockProducts.map((p) => (
                  <button key={p.id} onClick={() => addToCart(p.id)}
                    className="flex items-center gap-2 bg-amber-50 hover:bg-amber-100 border border-amber-200 rounded-lg px-3 py-1.5 text-xs transition-colors">
                    <span className="font-medium text-amber-800">{p.name}</span>
                    <span className={`font-mono ${p.stock === 0 ? "text-red-500 font-bold" : "text-amber-600"}`}>{p.stock}/{p.minStock}</span>
                  </button>
                ))}
              </div>
            </div>

            <div className="bg-white rounded-xl border border-slate-100 shadow-sm p-4 space-y-3">
              <p className="text-sm font-semibold text-slate-700">Tìm & thêm sản phẩm</p>
              <input value={productSearch} onChange={(e) => setProductSearch(e.target.value)} placeholder="Tìm theo tên, SKU..."
                className="w-full border border-slate-200 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500/30 focus:border-blue-400" />
              <div className="max-h-80 overflow-y-auto space-y-0.5">
                {filteredProducts.map((p) => {
                  const inCart = cart.some((c) => c.productId === p.id);
                  return (
                    <button key={p.id} onClick={() => addToCart(p.id)}
                      className={`w-full flex items-center justify-between px-3 py-2.5 rounded-lg text-left transition-all hover:bg-blue-50 ${inCart ? "bg-blue-50/60 border border-blue-100" : "hover:border-blue-100 border border-transparent"}`}>
                      <div>
                        <p className="text-sm font-medium text-slate-700">{p.name}</p>
                        <p className="text-xs text-slate-400 font-mono">{p.sku} · Tồn: <span className={p.stock <= p.minStock ? "text-red-500 font-bold" : ""}>{p.stock}</span>/{p.minStock} {p.unit}</p>
                      </div>
                      <span className="text-xs font-mono text-blue-600 font-bold">{fmt(p.buyPrice)}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          <div className="lg:col-span-2 bg-white rounded-xl border border-slate-100 shadow-sm p-5 space-y-4">
            <h2 className="font-bold text-slate-800">Đơn đặt hàng mới</h2>
            <div>
              <label className="text-xs font-medium text-slate-600 mb-1 block">Nhà cung cấp</label>
              <select value={supplier} onChange={(e) => setSupplier(e.target.value)}
                className="w-full border border-slate-200 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500/30">
                {activeSuppliers.map((item) => <option key={item.id} value={item.name}>{item.name}</option>)}
              </select>
              {activeSuppliers.length === 0 && <p className="text-xs text-red-500 mt-1">Chưa có nhà cung cấp đang hoạt động.</p>}
            </div>
            <div>
              <label className="text-xs font-medium text-slate-600 mb-1 block">Ngày nhận dự kiến</label>
              <input type="date" value={expectedDate} onChange={(e) => setExpectedDate(e.target.value)}
                className="w-full border border-slate-200 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500/30" />
            </div>

            {cart.length === 0 ? (
              <div className="text-center py-8 text-slate-300 text-sm">Chưa có sản phẩm nào</div>
            ) : (
              <div className="space-y-2 max-h-56 overflow-y-auto">
                {cart.map((item) => {
                  const p = products.find((x) => x.id === item.productId);
                  if (!p) return null;
                  return (
                    <div key={item.productId} className="bg-slate-50 rounded-xl p-3 space-y-2">
                      <div className="flex justify-between items-start">
                        <p className="text-xs font-semibold text-slate-700 leading-tight flex-1 pr-2">{p.name}</p>
                        <button onClick={() => removeFromCart(item.productId)} className="text-slate-300 hover:text-red-400 transition-colors">
                          <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.5}><path d="M6 18L18 6M6 6l12 12"/></svg>
                        </button>
                      </div>
                      <div className="flex gap-2">
                        <div className="flex-1">
                          <p className="text-[10px] text-slate-400 mb-0.5">Số lượng</p>
                          <input type="number" min="1" value={item.qty} onChange={(e) => updateField(item.productId, "qty", +e.target.value)}
                            className="w-full border border-slate-200 rounded px-2 py-1 text-xs font-mono focus:outline-none focus:ring-1 focus:ring-blue-400" />
                        </div>
                        <div className="flex-1">
                          <p className="text-[10px] text-slate-400 mb-0.5">Đơn giá (₫)</p>
                          <input type="number" min="0" value={item.unitPrice} onChange={(e) => updateField(item.productId, "unitPrice", +e.target.value)}
                            className="w-full border border-slate-200 rounded px-2 py-1 text-xs font-mono focus:outline-none focus:ring-1 focus:ring-blue-400" />
                        </div>
                      </div>
                      <p className="text-right text-xs font-mono font-bold text-slate-700">{fmt(item.qty * item.unitPrice)}</p>
                    </div>
                  );
                })}
              </div>
            )}

            <div>
              <label className="text-xs font-medium text-slate-600 mb-1 block">Ghi chú</label>
              <textarea value={note} onChange={(e) => setNote(e.target.value)} rows={2} placeholder="Ghi chú cho nhà cung cấp..."
                className="w-full border border-slate-200 rounded-lg px-3 py-2 text-sm resize-none focus:outline-none focus:ring-2 focus:ring-blue-500/30" />
            </div>

            <div className="border-t border-slate-100 pt-3">
              <div className="flex justify-between items-center mb-3">
                <span className="text-sm text-slate-600">Tổng cộng</span>
                <span className="text-lg font-black text-blue-600 font-mono">{fmt(totalAmount)}</span>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <button onClick={() => void saveOrder(true)} disabled={submitting || cart.length === 0 || !supplier}
                  className="py-2.5 border border-slate-200 text-slate-600 hover:bg-slate-50 disabled:opacity-40 rounded-lg text-sm font-medium transition-colors">
                  Lưu nháp
                </button>
                <button onClick={() => void saveOrder(false)} disabled={submitting || cart.length === 0 || !supplier}
                  className="py-2.5 bg-blue-600 hover:bg-blue-700 disabled:bg-slate-200 disabled:text-slate-400 text-white rounded-lg text-sm font-semibold transition-colors">
                  Gửi nhà cung cấp
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {detailOrder && (
        <div className="fixed inset-0 bg-black/40 z-50 flex items-center justify-center p-4" onClick={() => setDetailOrder(null)}>
          <div className="bg-white rounded-2xl shadow-2xl p-6 w-[500px] max-w-full max-h-[90vh] overflow-y-auto" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center justify-between mb-4">
              <div>
                <h2 className="text-base font-bold text-slate-800">{detailOrder.id}</h2>
                <p className="text-xs text-slate-400">Tạo ngày {formatDate(detailOrder.date)} bởi {detailOrder.createdBy}</p>
              </div>
              <span className={`text-xs font-bold px-2.5 py-1 rounded-full ${STATUS_META[detailOrder.status].bg} ${STATUS_META[detailOrder.status].color}`}>
                {STATUS_META[detailOrder.status].label}
              </span>
            </div>
            <div className="bg-slate-50 rounded-xl p-3 mb-4 space-y-1.5 text-sm">
              <div className="flex justify-between"><span className="text-slate-500">Nhà cung cấp</span><span className="font-medium">{detailOrder.supplier}</span></div>
              {detailOrder.expectedDate && <div className="flex justify-between"><span className="text-slate-500">Ngày nhận dự kiến</span><span className="font-medium">{formatDate(detailOrder.expectedDate)}</span></div>}
              {detailOrder.note && <div className="flex justify-between"><span className="text-slate-500">Ghi chú</span><span className="text-slate-600 text-right max-w-[60%]">{detailOrder.note}</span></div>}
            </div>
            <table className="w-full text-sm mb-4">
              <thead><tr className="border-b border-slate-100"><th className="text-left py-2 text-xs text-slate-500 font-medium">Sản phẩm</th><th className="text-right py-2 text-xs text-slate-500 font-medium">SL</th><th className="text-right py-2 text-xs text-slate-500 font-medium">Đơn giá</th><th className="text-right py-2 text-xs text-slate-500 font-medium">Thành tiền</th></tr></thead>
              <tbody className="divide-y divide-slate-50">
                {detailOrder.items.map((item) => {
                  const p = products.find((x) => x.id === item.productId);
                  return (
                    <tr key={item.productId}>
                      <td className="py-2.5 text-slate-700">{p?.name ?? item.productId}</td>
                      <td className="py-2.5 text-right font-mono">{item.qty}</td>
                      <td className="py-2.5 text-right font-mono text-xs text-slate-500">{fmt(item.unitPrice)}</td>
                      <td className="py-2.5 text-right font-mono font-semibold">{fmt(item.qty * item.unitPrice)}</td>
                    </tr>
                  );
                })}
              </tbody>
              <tfoot><tr className="border-t-2 border-slate-200"><td colSpan={3} className="pt-3 font-bold text-slate-700">Tổng cộng</td><td className="pt-3 text-right font-black text-blue-600 font-mono">{fmt(detailOrder.total)}</td></tr></tfoot>
            </table>
            <button onClick={() => setDetailOrder(null)} className="w-full py-2.5 border border-slate-200 rounded-xl text-sm text-slate-600 hover:bg-slate-50 transition-colors">Đóng</button>
          </div>
        </div>
      )}

      {receivingOrder && (
        <ReceiveOrderModal
          order={receivingOrder}
          products={products}
          onClose={() => setReceivingOrder(null)}
          onSuccess={(receipt) => {
            setReceivingOrder(null);
            notify(`Nhập hàng thành công · ${receipt.id}`);
            void loadData();
          }}
        />
      )}

      {message && (
        <div className={`fixed right-6 top-20 z-[60] rounded-xl border bg-white px-4 py-3 text-sm font-medium shadow-xl ${message.startsWith("Không") ? "border-red-200 text-red-600" : "border-emerald-200 text-slate-700"}`}>
          {message}
        </div>
      )}
    </div>
  );
}
