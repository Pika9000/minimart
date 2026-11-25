import { useEffect, useState } from "react";
import { apiRequest } from "../api/client";
import { StockOutReceipt, StockReceipt, fmt } from "../types";

type HistoryTab = "in" | "out";

export default function StockHistory() {
  const [tab, setTab] = useState<HistoryTab>("in");
  const [stockInReceipts, setStockInReceipts] = useState<StockReceipt[]>([]);
  const [stockOutReceipts, setStockOutReceipts] = useState<StockOutReceipt[]>([]);

  useEffect(() => {
    void apiRequest<{ stockInReceipts: StockReceipt[]; stockOutReceipts: StockOutReceipt[] }>("/api/stock-history")
      .then((res) => {
        setStockInReceipts(res.stockInReceipts);
        setStockOutReceipts(res.stockOutReceipts);
      });
  }, []);

  const totalIn = stockInReceipts.reduce((sum, receipt) => sum + receipt.total, 0);
  const totalOut = stockOutReceipts.reduce((sum, receipt) => sum + receipt.total, 0);

  return (
    <div className="p-6 space-y-5 max-w-[1400px]">
      <div>
        <h1 className="text-xl font-bold text-slate-800">Lịch sử nhập và xuất hàng</h1>
        <p className="text-slate-400 text-sm mt-0.5">Theo dõi toàn bộ phiếu nhập và phiếu xuất kho đã tạo</p>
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
                {["Mã phiếu", "Ngày nhập", "Nhà cung cấp", "Số mặt hàng", "Tổng tiền", "Người tạo", "Trạng thái"].map((heading) => (
                  <th key={heading} className="text-left px-4 py-3 text-slate-500 font-medium text-xs uppercase tracking-wide">{heading}</th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-50">
              {stockInReceipts.map((receipt) => (
                <tr key={receipt.id} className="hover:bg-slate-50/50 transition-colors">
                  <td className="px-4 py-3 font-mono text-xs font-semibold text-blue-600">{receipt.id}</td>
                  <td className="px-4 py-3 text-slate-600">{receipt.date}</td>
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
                  <td className="px-4 py-3 text-slate-600">{receipt.date}</td>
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
      </div>
    </div>
  );
}
