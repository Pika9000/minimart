import { useEffect, useState } from "react";
import { apiRequest } from "../api/client";
import ReceiveOrderModal from "../components/ReceiveOrderModal";
import { AuthUser, fmt, Product, PurchaseOrder, StockOutReceipt, StockReceipt } from "../types";
import { formatDate } from "../utils/format";

type HistoryTab = "in" | "out";

export default function StockHistory({ user }: { user: AuthUser }) {
  const [stockInReceipts, setStockInReceipts] = useState<StockReceipt[]>([]);
  const [stockOutReceipts, setStockOutReceipts] = useState<StockOutReceipt[]>([]);
  const [receivableOrders, setReceivableOrders] = useState<PurchaseOrder[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [tab, setTab] = useState<HistoryTab>("in");
  const [selectedOrderId, setSelectedOrderId] = useState("");
  const [poCodeInput, setPoCodeInput] = useState("");
  const [poLookupError, setPoLookupError] = useState("");
  const [showReceive, setShowReceive] = useState(false);
  const [message, setMessage] = useState("");
  const [detailReceipt, setDetailReceipt] = useState<StockReceipt | null>(null);

  const loadData = async () => {
    const [hist, poList, prods] = await Promise.all([
      apiRequest<{ stockInReceipts: StockReceipt[]; stockOutReceipts: StockOutReceipt[] }>("/api/stock-history"),
      apiRequest<PurchaseOrder[]>("/api/purchase-orders?receivable=1"),
      apiRequest<Product[]>("/api/products"),
    ]);
    setStockInReceipts(hist.stockInReceipts);
    setStockOutReceipts(hist.stockOutReceipts);
    setReceivableOrders(poList);
    setProducts(prods);
  };

  useEffect(() => {
    void loadData();
  }, []);

  const totalIn = stockInReceipts.reduce((sum, receipt) => sum + receipt.total, 0);
  const totalOut = stockOutReceipts.reduce((sum, receipt) => sum + receipt.total, 0);
  const isStaff = user.role === "staff";

  const openReceiveByInput = () => {
    setPoLookupError("");
    if (selectedOrderId) {
      setShowReceive(true);
      return;
    }
    const code = poCodeInput.trim().toLowerCase();
    if (!code) return;
    const match = receivableOrders.find((o) => o.id.toLowerCase() === code || o.supplier.toLowerCase().includes(code));
    if (!match) {
      setPoLookupError(`Không tìm thấy đơn đặt hàng đang gửi với mã "${poCodeInput.trim()}".`);
      return;
    }
    setSelectedOrderId(match.id);
    setShowReceive(true);
  };

  const selectedOrder = receivableOrders.find((order) => order.id === selectedOrderId) ?? null;

  return (
    <div className="p-6 space-y-5 max-w-[1400px]">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-slate-800">Lịch sử nhập và xuất hàng</h1>
          <p className="text-slate-400 text-sm mt-0.5">
            {isStaff ? "Các phiếu nhập và xuất kho do bạn thực hiện" : "Theo dõi toàn bộ phiếu nhập và phiếu xuất kho đã tạo"}
          </p>
        </div>
        {tab === "in" && receivableOrders.length > 0 && (
          <div className="flex flex-col items-end gap-1">
            <div className="flex flex-wrap items-center gap-2">
              <input
                value={poCodeInput}
                onChange={(event) => {
                  setPoCodeInput(event.target.value);
                  setPoLookupError("");
                }}
                onKeyDown={(event) => {
                  if (event.key === "Enter") {
                    event.preventDefault();
                    openReceiveByInput();
                  }
                }}
                placeholder="Nhập mã PO (VD: DDH001)..."
                className="w-44 rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-700 outline-none focus:border-blue-400"
              />
              <select value={selectedOrderId} onChange={(event) => { setSelectedOrderId(event.target.value); setPoLookupError(""); }}
                className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-600 outline-none focus:border-blue-400">
                <option value="">Chọn đơn đã gửi...</option>
                {receivableOrders.map((order) => <option key={order.id} value={order.id}>{order.id} · {order.supplier}</option>)}
              </select>
              <button disabled={!selectedOrderId && !poCodeInput.trim()} onClick={openReceiveByInput}
                className="rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white hover:bg-blue-700 disabled:bg-slate-200 disabled:text-slate-400">
                Nhận hàng theo đơn
              </button>
            </div>
            {poLookupError && <p className="text-xs font-medium text-red-500">{poLookupError}</p>}
          </div>
        )}
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <button
          onClick={() => setTab("in")}
          className={`text-left rounded-xl border p-4 shadow-sm transition-all ${
            tab === "in"
              ? "bg-blue-50 border-blue-200 ring-2 ring-blue-500/10"
              : "bg-white border-slate-100 hover:border-blue-100"
          }`}
        >
          <div className="flex items-center justify-between">
            <div>
              <p className="text-xs font-semibold text-blue-600 uppercase tracking-wide">Phiếu nhập</p>
              <p className="text-2xl font-bold font-mono text-slate-800 mt-1">{stockInReceipts.length}</p>
            </div>
            <div className="text-right">
              <p className="text-xs text-slate-400">Tổng giá trị</p>
              <p className="text-sm font-bold font-mono text-blue-600 mt-1">{fmt(totalIn)}</p>
            </div>
          </div>
        </button>

        <button
          onClick={() => setTab("out")}
          className={`text-left rounded-xl border p-4 shadow-sm transition-all ${
            tab === "out"
              ? "bg-violet-50 border-violet-200 ring-2 ring-violet-500/10"
              : "bg-white border-slate-100 hover:border-violet-100"
          }`}
        >
          <div className="flex items-center justify-between">
            <div>
              <p className="text-xs font-semibold text-violet-600 uppercase tracking-wide">Phiếu xuất</p>
              <p className="text-2xl font-bold font-mono text-slate-800 mt-1">{stockOutReceipts.length}</p>
            </div>
            <div className="text-right">
              <p className="text-xs text-slate-400">Tổng giá trị</p>
              <p className="text-sm font-bold font-mono text-violet-600 mt-1">{fmt(totalOut)}</p>
            </div>
          </div>
        </button>
      </div>

      <div className="bg-white rounded-xl border border-slate-100 shadow-sm overflow-hidden">
        <div className="px-4 pt-4 border-b border-slate-100">
          <div className="flex gap-1">
            <button
              onClick={() => setTab("in")}
              className={`px-4 py-2.5 text-sm font-semibold border-b-2 transition-colors ${
                tab === "in" ? "border-blue-600 text-blue-600" : "border-transparent text-slate-400 hover:text-slate-600"
              }`}
            >
              Lịch sử nhập hàng
            </button>
            <button
              onClick={() => setTab("out")}
              className={`px-4 py-2.5 text-sm font-semibold border-b-2 transition-colors ${
                tab === "out" ? "border-violet-600 text-violet-600" : "border-transparent text-slate-400 hover:text-slate-600"
              }`}
            >
              Lịch sử xuất hàng
            </button>
          </div>
        </div>

        {tab === "in" ? (
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-slate-100 bg-slate-50/60">
                {["Mã phiếu", "Đơn đặt hàng", "Ngày nhập", "Nhà cung cấp", "Số mặt hàng", "Tổng tiền", "Người tạo", "Trạng thái", "Hành động"].map((heading) => (
                  <th key={heading} className="text-left px-4 py-3 text-slate-500 font-medium text-xs uppercase tracking-wide">{heading}</th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-50">
              {stockInReceipts.map((receipt) => (
                <tr key={receipt.id} className="hover:bg-slate-50/50 transition-colors">
                  <td className="px-4 py-3 font-mono text-xs font-semibold text-blue-600">{receipt.id}</td>
                  <td className="px-4 py-3 font-mono text-xs text-indigo-600">{receipt.purchaseOrderId ?? "—"}</td>
                  <td className="px-4 py-3 text-slate-600">{formatDate(receipt.date)}</td>
                  <td className="px-4 py-3 font-medium text-slate-700">{receipt.supplier}</td>
                  <td className="px-4 py-3 font-mono text-slate-600">{receipt.items.length}</td>
                  <td className="px-4 py-3 font-mono font-semibold text-slate-800">{fmt(receipt.total)}</td>
                  <td className="px-4 py-3 text-slate-600">{receipt.createdBy}</td>
                  <td className="px-4 py-3">
                    <span className={`text-xs px-2 py-0.5 rounded-full ${
                      receipt.status === "completed" ? "bg-green-50 text-green-600" : "bg-amber-50 text-amber-600"
                    }`}>
                      {receipt.status === "completed" ? "Hoàn thành" : "Chờ xử lý"}
                    </span>
                  </td>
                  <td className="px-4 py-3">
                    <button onClick={() => setDetailReceipt(receipt)} className="rounded-lg px-2.5 py-1 text-xs font-medium text-blue-600 hover:bg-blue-50">Chi tiết</button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        ) : (
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-slate-100 bg-slate-50/60">
                {["Mã phiếu", "Ngày xuất", "Lý do", "Số mặt hàng", "Giá trị xuất", "Người tạo", "Trạng thái"].map((heading) => (
                  <th key={heading} className="text-left px-4 py-3 text-slate-500 font-medium text-xs uppercase tracking-wide">{heading}</th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-50">
              {stockOutReceipts.map((receipt) => (
                <tr key={receipt.id} className="hover:bg-slate-50/50 transition-colors">
                  <td className="px-4 py-3 font-mono text-xs font-semibold text-violet-600">{receipt.id}</td>
                  <td className="px-4 py-3 text-slate-600">{formatDate(receipt.date)}</td>
                  <td className="px-4 py-3 font-medium text-slate-700">{receipt.reason}</td>
                  <td className="px-4 py-3 font-mono text-slate-600">{receipt.items.length}</td>
                  <td className="px-4 py-3 font-mono font-semibold text-slate-800">{fmt(receipt.total)}</td>
                  <td className="px-4 py-3 text-slate-600">{receipt.createdBy}</td>
                  <td className="px-4 py-3">
                    <span className="bg-green-50 text-green-600 text-xs px-2 py-0.5 rounded-full">Hoàn thành</span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
        {((tab === "in" && stockInReceipts.length === 0) || (tab === "out" && stockOutReceipts.length === 0)) && (
          <div className="text-center py-10 text-slate-400 text-sm">Chưa có phiếu nào</div>
        )}
      </div>

      {showReceive && selectedOrder && (
        <ReceiveOrderModal
          order={selectedOrder}
          products={products}
          onClose={() => setShowReceive(false)}
          onSuccess={(receipt) => {
            setShowReceive(false);
            setSelectedOrderId("");
            setPoCodeInput("");
            setMessage(`Nhập hàng thành công · ${receipt.id}`);
            window.setTimeout(() => setMessage(""), 3000);
            void loadData();
          }}
        />
      )}

      {detailReceipt && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/45 p-4" onMouseDown={() => setDetailReceipt(null)}>
          <div className="w-[600px] max-w-full rounded-2xl bg-white p-6 shadow-2xl" onMouseDown={(event) => event.stopPropagation()}>
            <div className="mb-4 flex items-start justify-between">
              <div>
                <h2 className="text-lg font-bold text-slate-800">{detailReceipt.id}</h2>
                <p className="text-sm text-slate-400">{detailReceipt.purchaseOrderId ?? "Phiếu nhập trực tiếp"} · {detailReceipt.supplier}</p>
              </div>
              <button onClick={() => setDetailReceipt(null)} className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100">
                <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}><path d="M6 18 18 6M6 6l12 12" /></svg>
              </button>
            </div>
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-slate-100 bg-slate-50/60">
                  {["Sản phẩm", "SL đặt", "SL thực nhận", "Chênh lệch", "Đơn giá"].map((heading) => (
                    <th key={heading} className="px-3 py-2.5 text-left text-xs font-medium uppercase text-slate-500">{heading}</th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-50">
                {detailReceipt.items.map((item) => {
                  const difference = item.orderedQty === undefined ? null : item.qty - item.orderedQty;
                  return (
                    <tr key={item.productId}>
                      <td className="px-3 py-3 font-medium text-slate-700">{products.find((product) => product.id === item.productId)?.name ?? item.productId}</td>
                      <td className="px-3 py-3 text-center font-mono text-slate-500">{item.orderedQty ?? "—"}</td>
                      <td className="px-3 py-3 text-center font-mono font-bold">{item.qty}</td>
                      <td className={`px-3 py-3 text-center font-mono font-bold ${difference === null || difference === 0 ? "text-emerald-500" : difference < 0 ? "text-red-500" : "text-amber-500"}`}>
                        {difference === null ? "—" : `${difference > 0 ? "+" : ""}${difference}`}
                      </td>
                      <td className="px-3 py-3 text-right font-mono text-xs">{fmt(item.price)}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
            {detailReceipt.note && <p className="mt-4 rounded-lg bg-slate-50 px-3 py-2 text-sm text-slate-600">{detailReceipt.note}</p>}
            <div className="mt-4 flex items-center justify-between border-t border-slate-100 pt-4">
              <span className="text-sm text-slate-500">Tổng giá trị thực nhận</span>
              <span className="font-mono text-lg font-bold text-blue-600">{fmt(detailReceipt.total)}</span>
            </div>
          </div>
        </div>
      )}

      {message && <div className="fixed right-6 top-20 z-[60] rounded-xl border border-emerald-200 bg-white px-4 py-3 text-sm font-medium text-slate-700 shadow-xl">{message}</div>}
    </div>
  );
}
