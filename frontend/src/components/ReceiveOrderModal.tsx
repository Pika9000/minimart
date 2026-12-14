import { useState } from "react";
import { apiRequest } from "../api/client";
import { fmt, Product, PurchaseOrder, StockReceipt } from "../types";

interface ReceiveOrderModalProps {
  order: PurchaseOrder;
  products: Product[];
  onClose: () => void;
  onSuccess: (receipt: StockReceipt) => void;
}

export default function ReceiveOrderModal({ order, products, onClose, onSuccess }: ReceiveOrderModalProps) {
  const [quantities, setQuantities] = useState<Record<string, number>>(
    Object.fromEntries(order.items.map((item) => [item.productId, item.qty])),
  );
  const [note, setNote] = useState("");
  const [acknowledged, setAcknowledged] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");

  const hasDifference = order.items.some((item) => (quantities[item.productId] ?? 0) !== item.qty);
  const total = order.items.reduce((sum, item) => sum + (quantities[item.productId] ?? 0) * item.unitPrice, 0);

  const submit = async () => {
    setError("");
    for (const item of order.items) {
      const val = quantities[item.productId];
      if (!Number.isInteger(val) || val < 0) {
        setError("Số lượng thực nhận phải là số nguyên >= 0.");
        return;
      }
    }
    if (hasDifference && !acknowledged) {
      setError("Vui lòng xác nhận đã kiểm tra chênh lệch số lượng.");
      return;
    }
    setSubmitting(true);
    try {
      const res = await apiRequest<{ order: PurchaseOrder; receipt: StockReceipt }>(
        `/api/purchase-orders/${order.id}/receive`,
        {
          method: "POST",
          body: JSON.stringify({
            items: order.items.map((item) => ({
              productId: item.productId,
              actualQty: quantities[item.productId] ?? 0,
            })),
            note,
          }),
        },
      );
      onSuccess(res.receipt);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Không thể tạo phiếu nhập hàng.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/45 p-4" onMouseDown={onClose}>
      <div className="max-h-[92vh] w-[680px] max-w-full overflow-y-auto rounded-2xl bg-white shadow-2xl" onMouseDown={(event) => event.stopPropagation()}>
        <div className="flex items-start justify-between border-b border-slate-100 px-6 py-5">
          <div>
            <h2 className="text-lg font-bold text-slate-800">Xác nhận nhận hàng</h2>
            <p className="mt-0.5 text-sm text-slate-400">{order.id} · {order.supplier}</p>
          </div>
          <button onClick={onClose} className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100" aria-label="Đóng">
            <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}><path d="M6 18 18 6M6 6l12 12" /></svg>
          </button>
        </div>

        <div className="px-6 py-5">
          <div className="overflow-hidden rounded-xl border border-slate-100">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-slate-100 bg-slate-50/70">
                  {["Sản phẩm", "SL đặt", "SL thực nhận", "Chênh lệch", "Thành tiền"].map((heading) => (
                    <th key={heading} className="px-3 py-2.5 text-left text-xs font-medium uppercase tracking-wide text-slate-500">{heading}</th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-50">
                {order.items.map((item) => {
                  const product = products.find((current) => current.id === item.productId);
                  const actual = quantities[item.productId] ?? 0;
                  const difference = actual - item.qty;
                  return (
                    <tr key={item.productId}>
                      <td className="px-3 py-3">
                        <p className="font-medium text-slate-700">{product?.name ?? item.productId}</p>
                        <p className="font-mono text-[10px] text-slate-400">{product?.sku}</p>
                      </td>
                      <td className="px-3 py-3 text-center font-mono text-slate-600">{item.qty}</td>
                      <td className="px-3 py-3">
                        <input
                          type="number"
                          min="0"
                          step="1"
                          value={Number.isNaN(actual) ? "" : actual}
                          onChange={(event) => {
                            const raw = event.target.value;
                            setQuantities((current) => ({
                              ...current,
                              [item.productId]: raw === "" ? 0 : Math.max(0, Math.floor(Number(raw))),
                            }));
                          }}
                          className="w-24 rounded-lg border border-slate-200 px-2 py-1.5 text-right font-mono text-sm outline-none focus:border-blue-400 focus:ring-2 focus:ring-blue-500/20"
                        />
                      </td>
                      <td className={`px-3 py-3 text-center font-mono font-bold ${difference === 0 ? "text-emerald-500" : difference < 0 ? "text-red-500" : "text-amber-500"}`}>
                        {difference > 0 ? "+" : ""}{difference}
                      </td>
                      <td className="px-3 py-3 text-right font-mono text-xs font-semibold text-slate-700">{fmt(actual * item.unitPrice)}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          {hasDifference && (
            <label className="mt-4 flex cursor-pointer items-start gap-3 rounded-xl border border-amber-200 bg-amber-50 p-3">
              <input type="checkbox" checked={acknowledged} onChange={(event) => setAcknowledged(event.target.checked)} className="mt-0.5 h-4 w-4 accent-amber-600" />
              <span>
                <span className="block text-sm font-semibold text-amber-800">Đơn hàng có chênh lệch số lượng</span>
                <span className="text-xs text-amber-600">Tôi đã kiểm tra và xác nhận nhập kho theo số lượng thực nhận ở trên.</span>
              </span>
            </label>
          )}

          <div className="mt-4">
            <label className="mb-1 block text-xs font-medium text-slate-600">Ghi chú nhận hàng</label>
            <textarea value={note} onChange={(event) => setNote(event.target.value)} rows={2} placeholder="Tình trạng hàng hóa, lý do nhận thiếu..."
              className="w-full resize-none rounded-lg border border-slate-200 px-3 py-2 text-sm outline-none focus:border-blue-400 focus:ring-2 focus:ring-blue-500/20" />
          </div>
          {error && <p className="mt-3 rounded-lg bg-red-50 px-3 py-2 text-xs font-medium text-red-600">{error}</p>}
        </div>

        <div className="flex items-center justify-between border-t border-slate-100 bg-slate-50/60 px-6 py-4">
          <div>
            <p className="text-xs text-slate-400">Giá trị thực nhận</p>
            <p className="font-mono text-lg font-bold text-blue-600">{fmt(total)}</p>
          </div>
          <div className="flex gap-3">
            <button onClick={onClose} disabled={submitting} className="rounded-lg border border-slate-200 bg-white px-5 py-2.5 text-sm font-medium text-slate-600 hover:bg-slate-50 disabled:opacity-50">Hủy</button>
            <button onClick={submit} disabled={submitting} className="rounded-lg bg-blue-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-blue-700 disabled:bg-slate-300">
              {submitting ? "Đang lưu..." : "Xác nhận nhập kho"}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
