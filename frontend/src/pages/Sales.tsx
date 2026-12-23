import { KeyboardEvent, useEffect, useRef, useState } from "react";
import { apiRequest } from "../api/client";
import { AuthUser, CATEGORIES, fmt, fmtShort, Product, SaleOrder } from "../types";
import { formatDate, formatTime, getTodayIso } from "../utils/format";

interface CartItem { productId: string; qty: number; price: number; }
type PayMethod = "cash" | "transfer";
type SalesTab = "pos" | "history";

export default function Sales({ user }: { user: AuthUser }) {
  const [products, setProducts] = useState<Product[]>([]);
  const [orders, setOrders] = useState<SaleOrder[]>([]);
  const [tab, setTab] = useState<SalesTab>("pos");
  const [cart, setCart] = useState<CartItem[]>([]);
  const [qtyDrafts, setQtyDrafts] = useState<Record<string, string>>({});
  const [search, setSearch] = useState("");
  const [catFilter, setCatFilter] = useState("Tất cả");
  const [payMethod, setPayMethod] = useState<PayMethod>("cash");
  const [cashInput, setCashInput] = useState("");
  const [discountInput, setDiscountInput] = useState("");
  const [receipt, setReceipt] = useState<SaleOrder | null>(null);
  const [historySearch, setHistorySearch] = useState("");
  const [customerName, setCustomerName] = useState("");
  const [customerPhone, setCustomerPhone] = useState("");
  const [scanError, setScanError] = useState("");
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const printRef = useRef<HTMLDivElement>(null);

  const loadData = async () => {
    const [prods, ords] = await Promise.all([
      apiRequest<Product[]>("/api/products"),
      apiRequest<SaleOrder[]>("/api/orders"),
    ]);
    setProducts(prods);
    setOrders(ords);
  };

  useEffect(() => {
    void loadData();
  }, []);

  const cats = ["Tất cả", ...CATEGORIES];

  const filtered = products.filter((p) => {
    const q = search.trim().toLowerCase();
    const matchSearch =
      !q ||
      p.name.toLowerCase().includes(q) ||
      p.sku.toLowerCase().includes(q) ||
      p.barcode.toLowerCase().includes(q);
    const matchCat = catFilter === "Tất cả" || p.category === catFilter;
    return matchSearch && matchCat && p.stock > 0;
  });

  const addToCart = (pid: string): boolean => {
    const p = products.find((x) => x.id === pid);
    if (!p) return false;
    if (p.stock <= 0) {
      setScanError(`Sản phẩm "${p.name}" đã hết hàng.`);
      return false;
    }
    const existing = cart.find((c) => c.productId === pid);
    if (existing && existing.qty >= p.stock) {
      setError(`${p.name} chỉ còn ${p.stock} ${p.unit} trong kho.`);
      setScanError(`${p.name} chỉ còn ${p.stock} ${p.unit} trong kho.`);
      return false;
    }
    setError("");
    setScanError("");
    setCart((prev) => {
      const current = prev.find((c) => c.productId === pid);
      if (current) {
        return prev.map((c) => c.productId === pid ? { ...c, qty: c.qty + 1 } : c);
      }
      return [...prev, { productId: pid, qty: 1, price: p.sellPrice }];
    });
    setQtyDrafts((prev) => {
      if (!(pid in prev)) return prev;
      const next = { ...prev };
      delete next[pid];
      return next;
    });
    return true;
  };

  const handleSearchKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key !== "Enter") return;
    const code = search.trim();
    if (!code) return;
    e.preventDefault();

    const lower = code.toLowerCase();
    const exactMatch = products.find(
      (p) => p.barcode.toLowerCase() === lower || p.sku.toLowerCase() === lower,
    );
    if (!exactMatch) {
      setScanError(`Không tìm thấy sản phẩm với mã "${code}".`);
      return;
    }
    if (exactMatch.stock === 0) {
      setScanError(`Sản phẩm "${exactMatch.name}" đã hết hàng.`);
      return;
    }
    if (addToCart(exactMatch.id)) {
      setSearch("");
      setScanError("");
    }
  };

  const clearQtyDraft = (pid: string) => {
    setQtyDrafts((prev) => {
      if (!(pid in prev)) return prev;
      const next = { ...prev };
      delete next[pid];
      return next;
    });
  };

  const removeFromCart = (pid: string) => {
    setCart((prev) => prev.filter((c) => c.productId !== pid));
    clearQtyDraft(pid);
  };

  const updateQty = (pid: string, qty: number) => {
    clearQtyDraft(pid);
    if (Number.isNaN(qty) || qty <= 0) { removeFromCart(pid); return; }
    const p = products.find((x) => x.id === pid);
    if (!p) return;
    if (qty > p.stock) {
      setError(`${p.name} chỉ còn ${p.stock} ${p.unit} trong kho.`);
      return;
    }
    setError("");
    setCart((prev) => prev.map((c) => c.productId === pid ? { ...c, qty } : c));
  };

  const handleQtyInputChange = (pid: string, raw: string) => {
    const digits = raw.replace(/\D/g, "");
    if (digits === "") {
      setQtyDrafts((prev) => ({ ...prev, [pid]: "" }));
      return;
    }
    const parsed = parseInt(digits, 10);
    if (parsed === 0) {
      setQtyDrafts((prev) => ({ ...prev, [pid]: "0" }));
      return;
    }
    const p = products.find((x) => x.id === pid);
    if (!p) return;
    if (parsed > p.stock) {
      setError(`${p.name} chỉ còn ${p.stock} ${p.unit} trong kho.`);
      setCart((prev) => prev.map((c) => c.productId === pid ? { ...c, qty: p.stock } : c));
      setQtyDrafts((prev) => ({ ...prev, [pid]: String(p.stock) }));
      return;
    }
    setError("");
    setCart((prev) => prev.map((c) => c.productId === pid ? { ...c, qty: parsed } : c));
    setQtyDrafts((prev) => ({ ...prev, [pid]: String(parsed) }));
  };

  const subtotal = cart.reduce((a, c) => a + c.qty * c.price, 0);
  const discount = Math.min(parseInt(discountInput.replace(/\D/g, "") || "0", 10), subtotal);
  const total = subtotal - discount;
  const cashAmount = parseInt(cashInput.replace(/\D/g, "") || "0", 10);
  const change = cashAmount - total;

  const checkout = async () => {
    setError("");
    if (cart.length === 0 || total < 0) {
      setError("Vui lòng chọn ít nhất một sản phẩm.");
      return;
    }
    const cleanPhone = customerPhone.replace(/\s/g, "");
    if (cleanPhone && !/^0\d{9,10}$/.test(cleanPhone)) {
      setError("Số điện thoại khách hàng không hợp lệ.");
      return;
    }
    if (payMethod === "cash" && cashAmount < total) {
      setError("Số tiền khách đưa chưa đủ để thanh toán.");
      return;
    }
    setSubmitting(true);
    try {
      const created = await apiRequest<SaleOrder>("/api/orders", {
        method: "POST",
        body: JSON.stringify({
          items: cart.map((c) => ({ productId: c.productId, qty: c.qty })),
          discount,
          paymentMethod: payMethod,
          customerName: customerName.trim(),
          customerPhone: cleanPhone,
        }),
      });
      setReceipt(created);
      setCart([]);
      setQtyDrafts({});
      setSearch("");
      setCashInput("");
      setDiscountInput("");
      setCustomerName("");
      setCustomerPhone("");
      setScanError("");
      await loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Thanh toán không thành công. Vui lòng thử lại.");
    } finally {
      setSubmitting(false);
    }
  };

  const payMethods: { id: PayMethod; label: string; icon: string }[] = [
    { id: "cash", label: "Tiền mặt", icon: "💵" },
    { id: "transfer", label: "Chuyển khoản", icon: "📱" },
  ];

  const filteredOrders = orders.filter((o) => {
    const q = historySearch.trim().toLowerCase();
    return !q || o.id.toLowerCase().includes(q) || o.cashier.toLowerCase().includes(q) || (o.customerName ?? "").toLowerCase().includes(q);
  });

  return (
    <div className="flex flex-col h-full overflow-hidden">
      {/* Tab switcher */}
      <div className="bg-white border-b border-slate-200 px-6 py-3 flex items-center gap-4 shrink-0">
        <h1 className="font-bold text-slate-800">Bán hàng</h1>
        <div className="flex gap-1 bg-slate-100 rounded-xl p-1 ml-4">
          {(["pos", "history"] as SalesTab[]).map((t) => (
            <button key={t} onClick={() => setTab(t)}
              className={`px-4 py-1.5 rounded-lg text-xs font-medium transition-all ${tab === t ? "bg-white shadow text-slate-800" : "text-slate-500 hover:text-slate-700"}`}>
              {t === "pos" ? "POS · Bán hàng" : "Lịch sử bán hàng"}
            </button>
          ))}
        </div>
      </div>

      {tab === "history" ? (
        <div className="flex-1 overflow-y-auto p-6 space-y-4">
          <div className="flex gap-3">
            <div className="relative flex-1 max-w-sm">
              <span className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 text-sm">⌕</span>
              <input value={historySearch} onChange={(e) => setHistorySearch(e.target.value)} placeholder="Tìm theo mã đơn, thu ngân, khách hàng..."
                className="w-full pl-8 pr-3 py-2 border border-slate-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-blue-500/30 focus:border-blue-400" />
            </div>
            <div className="bg-white border border-slate-100 rounded-xl px-4 py-2 text-sm text-slate-600 font-mono">
              {filteredOrders.length} đơn hàng · Tổng: <span className="font-bold text-blue-600">{fmt(filteredOrders.reduce((a, o) => a + o.total, 0))}</span>
            </div>
          </div>

          <div className="bg-white rounded-xl border border-slate-100 shadow-sm overflow-hidden">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-slate-100 bg-slate-50/60">
                  {["Mã đơn", "Ngày / Giờ", "Sản phẩm", "Tạm tính", "Giảm giá", "Tổng tiền", "Thu ngân", "TT"].map((h) => (
                    <th key={h} className="text-left px-4 py-3 text-slate-500 font-medium text-xs uppercase tracking-wide">{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-50">
                {filteredOrders.map((o) => (
                  <tr key={o.id} className="hover:bg-slate-50/50 transition-colors">
                    <td className="px-4 py-3 font-mono text-xs font-semibold text-blue-600">{o.id}</td>
                    <td className="px-4 py-3 text-slate-500 text-xs">{formatDate(o.date)}<br /><span className="font-mono">{formatTime(o.time)}</span></td>
                    <td className="px-4 py-3 text-slate-600 text-xs max-w-[180px]">
                      <p className="truncate">{o.items.map((i) => `${i.name} x${i.qty}`).join(", ")}</p>
                      {o.customerName && <p className="text-[11px] text-slate-400 mt-0.5">KH: {o.customerName}</p>}
                    </td>
                    <td className="px-4 py-3 font-mono text-xs text-slate-600">{fmt(o.subtotal)}</td>
                    <td className="px-4 py-3 font-mono text-xs text-emerald-600">{o.discount > 0 ? `-${fmt(o.discount)}` : "—"}</td>
                    <td className="px-4 py-3 font-mono font-bold text-slate-800">{fmt(o.total)}</td>
                    <td className="px-4 py-3 text-xs text-slate-600">{o.cashier}</td>
                    <td className="px-4 py-3">
                      <span className={`text-xs px-2 py-0.5 rounded-full font-medium ${o.paymentMethod === "cash" ? "bg-emerald-50 text-emerald-600" : "bg-blue-50 text-blue-600"}`}>
                        {o.paymentMethod === "cash" ? "Tiền mặt" : "CK"}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            {filteredOrders.length === 0 && <div className="text-center py-10 text-slate-400 text-sm">Không có đơn hàng nào</div>}
          </div>
        </div>
      ) : (
        <div className="flex flex-1 overflow-hidden">
          {/* Left: Products */}
          <div className="flex-1 flex flex-col overflow-hidden border-r border-slate-200 bg-slate-50/30">
            <div className="p-4 bg-white border-b border-slate-200 space-y-3 shrink-0">
              <div className="relative">
                <span className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400">
                  <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}><circle cx="11" cy="11" r="8"/><path d="M21 21l-4.35-4.35"/></svg>
                </span>
                <input
                  value={search}
                  onChange={(e) => {
                    setSearch(e.target.value);
                    if (scanError) setScanError("");
                  }}
                  onKeyDown={handleSearchKeyDown}
                  placeholder="Tìm theo tên, SKU hoặc quét mã vạch (nhấn Enter)..."
                  className="w-full pl-10 pr-3 py-2.5 border border-slate-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-blue-500/30 focus:border-blue-400 bg-white"
                />
              </div>
              {scanError && (
                <p className="rounded-lg bg-red-50 px-3 py-2 text-xs font-medium text-red-600">{scanError}</p>
              )}
              <div className="flex gap-1.5 overflow-x-auto pb-0.5">
                {cats.map((c) => (
                  <button key={c} onClick={() => setCatFilter(c)}
                    className={`shrink-0 px-3 py-1 rounded-lg text-xs font-medium transition-colors ${catFilter === c ? "bg-blue-600 text-white" : "bg-slate-100 text-slate-600 hover:bg-slate-200"}`}>
                    {c}
                  </button>
                ))}
              </div>
            </div>

            <div className="flex-1 overflow-y-auto p-4">
              <div className="grid grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4 gap-3">
                {filtered.map((p) => {
                  const inCart = cart.find((c) => c.productId === p.id);
                  const isLow = p.stock <= p.minStock;
                  return (
                    <button key={p.id} onClick={() => addToCart(p.id)}
                      className={`bg-white rounded-xl p-3.5 border text-left transition-all hover:-translate-y-0.5 hover:shadow-md ${inCart ? "border-blue-300 shadow-sm shadow-blue-100/80" : "border-slate-100 shadow-sm"}`}>
                      <div className="w-9 h-9 rounded-lg bg-gradient-to-br from-blue-50 to-indigo-100 flex items-center justify-center text-blue-600 font-bold text-base mb-2.5">
                        {p.name.charAt(0)}
                      </div>
                      <p className="text-xs font-semibold text-slate-800 leading-snug mb-1 line-clamp-2">{p.name}</p>
                      <p className="text-[10px] text-slate-400 font-mono mb-2">{p.category} · {p.sku}</p>
                      <div className="flex justify-between items-end">
                        <span className="text-blue-600 font-bold text-sm font-mono">{fmt(p.sellPrice)}</span>
                        <span className={`text-[10px] font-mono px-1.5 py-0.5 rounded-full ${isLow ? "text-amber-600 bg-amber-50" : "text-slate-400 bg-slate-50"}`}>
                          {p.stock} {p.unit}
                        </span>
                      </div>
                      {inCart && (
                        <div className="mt-2 bg-blue-600 rounded-lg px-2 py-0.5 text-[10px] text-white font-bold text-center">
                          Đã thêm: {inCart.qty}
                        </div>
                      )}
                    </button>
                  );
                })}
                {filtered.length === 0 && (
                  <div className="col-span-4 text-center py-12 text-slate-400 text-sm">Không tìm thấy sản phẩm nào</div>
                )}
              </div>
            </div>
          </div>

          {/* Right: Cart + Checkout */}
          <div className="w-80 xl:w-96 shrink-0 bg-white flex flex-col overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between">
              <div>
                <h2 className="font-bold text-slate-800 text-sm">Đơn hàng</h2>
                <p className="text-xs text-slate-400">{formatDate(getTodayIso())} · {cart.length} sản phẩm</p>
              </div>
              {cart.length > 0 && (
                <button onClick={() => { setCart([]); setQtyDrafts({}); }} className="text-xs text-red-400 hover:text-red-500 transition-colors font-medium px-2 py-1 rounded hover:bg-red-50">
                  Xóa tất cả
                </button>
              )}
            </div>

            <div className="flex-1 overflow-y-auto px-4 py-3 space-y-2">
              {cart.length === 0 ? (
                <div className="text-center py-12 text-slate-300">
                  <div className="text-4xl mb-3">🛒</div>
                  <p className="text-sm">Chọn sản phẩm hoặc quét mã vạch để bắt đầu</p>
                </div>
              ) : (
                cart.map((item) => {
                  const p = products.find((x) => x.id === item.productId);
                  if (!p) return null;
                  return (
                    <div key={item.productId} className="bg-slate-50 rounded-xl p-3">
                      <div className="flex items-start justify-between mb-2">
                        <p className="text-xs font-semibold text-slate-800 leading-tight flex-1 pr-2">{p.name}</p>
                        <button onClick={() => removeFromCart(item.productId)} className="text-slate-300 hover:text-red-400 transition-colors shrink-0">
                          <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.5}><path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12"/></svg>
                        </button>
                      </div>
                      <div className="flex justify-between items-center">
                        <div className="flex items-center gap-1">
                          <button onClick={() => updateQty(item.productId, item.qty - 1)} className="w-7 h-7 rounded-lg border border-slate-200 bg-white text-slate-600 hover:bg-slate-100 text-sm font-semibold flex items-center justify-center">−</button>
                          <input
                            type="text"
                            inputMode="numeric"
                            pattern="[0-9]*"
                            aria-label={`Số lượng ${p.name}`}
                            value={qtyDrafts[item.productId] ?? String(item.qty)}
                            onFocus={(e) => e.currentTarget.select()}
                            onChange={(e) => handleQtyInputChange(item.productId, e.target.value)}
                            onBlur={() => clearQtyDraft(item.productId)}
                            onKeyDown={(e) => {
                              if (e.key === "Enter") {
                                clearQtyDraft(item.productId);
                                e.currentTarget.blur();
                              }
                            }}
                            className="w-14 rounded-lg border border-slate-200 bg-white px-1.5 py-1 text-center font-mono text-sm font-bold outline-none focus:border-blue-400 focus:ring-2 focus:ring-blue-500/20"
                          />
                          <button onClick={() => updateQty(item.productId, item.qty + 1)} className="w-7 h-7 rounded-lg border border-slate-200 bg-white text-slate-600 hover:bg-slate-100 text-sm font-semibold flex items-center justify-center">+</button>
                        </div>
                        <span className="font-mono text-sm font-bold text-slate-800">{fmt(item.qty * item.price)}</span>
                      </div>
                    </div>
                  );
                })
              )}
            </div>

            <div className="border-t border-slate-100 p-4 space-y-3.5">
              <div className="grid grid-cols-2 gap-2">
                <input value={customerName} onChange={(event) => setCustomerName(event.target.value)} placeholder="Tên khách (tùy chọn)"
                  className="border border-slate-200 rounded-lg px-2.5 py-2 text-xs focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-400" />
                <input value={customerPhone} onChange={(event) => setCustomerPhone(event.target.value)} placeholder="SĐT khách"
                  className="border border-slate-200 rounded-lg px-2.5 py-2 text-xs font-mono focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-400" />
              </div>

              <div className="flex justify-between text-sm text-slate-500">
                <span>Tạm tính</span>
                <span className="font-mono font-medium text-slate-700">{fmt(subtotal)}</span>
              </div>

              <div className="flex items-center gap-2">
                <span className="text-sm text-slate-500 shrink-0">Giảm giá (₫)</span>
                <input
                  value={discountInput}
                  onChange={(e) => setDiscountInput(e.target.value)}
                  placeholder="0"
                  className="flex-1 border border-slate-200 rounded-lg px-2 py-1.5 text-sm font-mono text-right focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-400"
                />
              </div>

              <div className="flex justify-between items-center bg-blue-50 rounded-xl px-3 py-2.5">
                <span className="text-sm font-semibold text-slate-700">Tổng thanh toán</span>
                <span className="text-xl font-black text-blue-600 font-mono">{fmt(total)}</span>
              </div>

              <div className="grid grid-cols-2 gap-2">
                {payMethods.map((m) => (
                  <button key={m.id} onClick={() => setPayMethod(m.id)}
                    className={`flex items-center justify-center gap-2 py-2.5 rounded-xl border text-sm font-medium transition-all ${payMethod === m.id ? "border-blue-400 bg-blue-50 text-blue-700" : "border-slate-200 text-slate-500 hover:bg-slate-50"}`}>
                    <span>{m.icon}</span>{m.label}
                  </button>
                ))}
              </div>

              {payMethod === "cash" && (
                <div>
                  <input value={cashInput} onChange={(e) => setCashInput(e.target.value)} placeholder="Tiền khách đưa..."
                    className="w-full border border-slate-200 rounded-xl px-3 py-2.5 text-sm font-mono text-right focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-400" />
                  {cashAmount > 0 && (
                    <div className={`flex justify-between mt-1.5 text-xs px-1 ${change >= 0 ? "text-emerald-600" : "text-red-500"}`}>
                      <span>Tiền thối:</span>
                      <span className="font-mono font-bold">{change >= 0 ? fmt(change) : `Thiếu ${fmt(-change)}`}</span>
                    </div>
                  )}
                </div>
              )}

              {payMethod === "cash" && total > 0 && (
                <div className="flex gap-1.5 flex-wrap">
                  {[total, Math.ceil(total / 100000) * 100000, Math.ceil(total / 500000) * 500000].filter((v, i, arr) => arr.indexOf(v) === i).slice(0, 3).map((amt) => (
                    <button key={amt} onClick={() => setCashInput(String(amt))}
                      className="text-xs bg-slate-100 hover:bg-slate-200 text-slate-600 px-2 py-1 rounded-lg transition-colors font-mono">
                      {fmtShort(amt)}
                    </button>
                  ))}
                </div>
              )}

              {error && <p className="rounded-lg bg-red-50 px-3 py-2 text-xs font-medium text-red-600">{error}</p>}

              <button onClick={() => void checkout()} disabled={submitting || cart.length === 0 || (payMethod === "cash" && cashAmount < total)}
                className="w-full py-3.5 bg-blue-600 hover:bg-blue-700 disabled:bg-slate-200 disabled:text-slate-400 text-white rounded-xl text-sm font-bold transition-colors flex items-center justify-center gap-2">
                <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.5}><path strokeLinecap="round" strokeLinejoin="round" d="M5 13l4 4L19 7"/></svg>
                {submitting ? "Đang xử lý..." : `Thanh toán ${total > 0 ? fmt(total) : ""}`}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Receipt modal */}
      {receipt && (
        <div className="fixed inset-0 bg-black/40 z-50 flex items-center justify-center p-4" onClick={() => setReceipt(null)}>
          <div className="bg-white rounded-2xl shadow-2xl w-80 max-h-[90vh] overflow-y-auto" onClick={(e) => e.stopPropagation()}>
            <div ref={printRef} className="p-6">
              <div className="text-center mb-4">
                <div className="w-12 h-12 bg-emerald-100 rounded-full flex items-center justify-center mx-auto mb-3">
                  <svg className="w-6 h-6 text-emerald-500" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.5}><path strokeLinecap="round" strokeLinejoin="round" d="M5 13l4 4L19 7"/></svg>
                </div>
                <h3 className="font-black text-slate-800 text-base">Mini Mart Management</h3>
                <p className="text-slate-400 text-xs">Hóa đơn thanh toán</p>
              </div>

              <div className="bg-slate-50 rounded-xl p-3 mb-3 space-y-1">
                <div className="flex justify-between text-xs"><span className="text-slate-500">Mã hóa đơn</span><span className="font-mono font-bold text-blue-600">{receipt.id}</span></div>
                <div className="flex justify-between text-xs"><span className="text-slate-500">Ngày giờ</span><span className="font-mono">{formatDate(receipt.date)} · {formatTime(receipt.time)}</span></div>
                <div className="flex justify-between text-xs"><span className="text-slate-500">Thu ngân</span><span className="font-medium">{receipt.cashier}</span></div>
                <div className="flex justify-between text-xs"><span className="text-slate-500">Thanh toán</span><span className="font-medium">{receipt.paymentMethod === "cash" ? "Tiền mặt" : "Chuyển khoản"}</span></div>
                {receipt.customerName && <div className="flex justify-between text-xs"><span className="text-slate-500">Khách hàng</span><span className="font-medium">{receipt.customerName}</span></div>}
                {receipt.customerPhone && <div className="flex justify-between text-xs"><span className="text-slate-500">SĐT khách</span><span className="font-mono">{receipt.customerPhone}</span></div>}
              </div>

              <div className="border-t border-dashed border-slate-200 pt-3 mb-3 space-y-1.5">
                {receipt.items.map((item) => (
                  <div key={item.productId} className="flex justify-between text-xs">
                    <span className="text-slate-600 flex-1 pr-2">{item.name} x{item.qty}</span>
                    <span className="font-mono font-semibold">{fmt(item.qty * item.price)}</span>
                  </div>
                ))}
              </div>

              <div className="border-t border-slate-200 pt-3 space-y-1">
                <div className="flex justify-between text-sm"><span className="text-slate-500">Tạm tính</span><span className="font-mono">{fmt(receipt.subtotal)}</span></div>
                {receipt.discount > 0 && <div className="flex justify-between text-sm"><span className="text-slate-500">Giảm giá</span><span className="font-mono text-emerald-600">-{fmt(receipt.discount)}</span></div>}
                <div className="flex justify-between text-base font-black"><span>Tổng cộng</span><span className="font-mono text-blue-600">{fmt(receipt.total)}</span></div>
              </div>

              <p className="text-center text-slate-400 text-[10px] mt-4">Cảm ơn quý khách! Hẹn gặp lại.</p>
            </div>

            <div className="px-6 pb-5 flex gap-2">
              <button onClick={() => setReceipt(null)} className="flex-1 py-2.5 border border-slate-200 text-slate-600 rounded-xl text-sm font-medium hover:bg-slate-50 transition-colors">Đóng</button>
              <button onClick={() => window.print()} className="flex-1 py-2.5 bg-blue-600 hover:bg-blue-700 text-white rounded-xl text-sm font-semibold transition-colors">In hóa đơn</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
