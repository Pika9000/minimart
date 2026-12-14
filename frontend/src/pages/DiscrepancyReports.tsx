import { useEffect, useState } from "react";
import { apiRequest } from "../api/client";
import { AuthUser, DiscrepancyReport, Product } from "../types";
import { formatDate } from "../utils/format";

type ReportStatus = "pending" | "reviewed" | "resolved" | "rejected";
const STATUS_META: Record<ReportStatus, { label: string; color: string; bg: string }> = {
  pending: { label: "Chờ xử lý", color: "text-amber-600", bg: "bg-amber-50" },
  reviewed: { label: "Đã xem xét", color: "text-blue-600", bg: "bg-blue-50" },
  resolved: { label: "Đã giải quyết", color: "text-emerald-600", bg: "bg-emerald-50" },
  rejected: { label: "Từ chối", color: "text-red-600", bg: "bg-red-50" },
};

const REASONS = [
  "Hàng hư hỏng chưa cập nhật",
  "Thất thoát không rõ nguyên nhân",
  "Hàng trả về chưa nhập hệ thống",
  "Nhập liệu sai số lượng",
  "Hàng hết hạn đã bỏ",
  "Khác",
];

export default function DiscrepancyReports({ user }: { user: AuthUser }) {
  const [products, setProducts] = useState<Product[]>([]);
  const [reports, setReports] = useState<DiscrepancyReport[]>([]);
  const [showCreate, setShowCreate] = useState(false);
  const [statusFilter, setStatusFilter] = useState<"all" | ReportStatus>("all");
  const [detail, setDetail] = useState<DiscrepancyReport | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const [form, setForm] = useState({
    productId: "",
    location: "",
    actualQty: "",
    reason: REASONS[0],
    note: "",
  });

  const isManager = user.role === "manager";

  const loadData = async () => {
    const [repList, prodList] = await Promise.all([
      apiRequest<DiscrepancyReport[]>("/api/discrepancies"),
      apiRequest<Product[]>("/api/products"),
    ]);
    setReports(repList);
    setProducts(prodList);
  };

  useEffect(() => {
    void loadData();
  }, []);

  const filtered = reports.filter((r) => statusFilter === "all" || r.status === statusFilter);
  const pending = reports.filter((r) => r.status === "pending").length;

  const submitReport = async () => {
    if (!form.productId || form.actualQty === "") return;
    setSubmitting(true);
    try {
      await apiRequest<DiscrepancyReport>("/api/discrepancies", {
        method: "POST",
        body: JSON.stringify({
          productId: form.productId,
          location: form.location,
          actualQty: parseInt(form.actualQty, 10),
          reason: form.reason,
          note: form.note,
        }),
      });
      setForm({ productId: "", location: "", actualQty: "", reason: REASONS[0], note: "" });
      setShowCreate(false);
      await loadData();
    } finally {
      setSubmitting(false);
    }
  };

  const updateStatus = async (id: string, status: ReportStatus) => {
    const updated = await apiRequest<DiscrepancyReport>(`/api/discrepancies/${id}/status`, {
      method: "PATCH",
      body: JSON.stringify({ status }),
    });
    setReports((prev) => prev.map((r) => r.id === id ? updated : r));
    if (detail?.id === id) setDetail(updated);
    if (status === "resolved") {
      await loadData();
    }
  };

  return (
    <div className="p-6 space-y-5 max-w-[1160px]">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-xl font-bold text-slate-800">Báo cáo lệch kho</h1>
          <p className="text-slate-400 text-sm mt-0.5">{reports.length} báo cáo · {pending} chờ xử lý</p>
        </div>
        <button onClick={() => setShowCreate(true)} className="bg-blue-600 hover:bg-blue-700 text-white text-sm font-medium px-4 py-2 rounded-lg transition-colors flex items-center gap-2">
          <span>+</span> Báo cáo lệch kho
        </button>
      </div>

      {/* Stats */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        {([
          ["Chờ xử lý", pending, "text-amber-600", "border-amber-100"],
          ["Đã xem xét", reports.filter((r) => r.status === "reviewed").length, "text-blue-600", "border-blue-100"],
          ["Đã giải quyết", reports.filter((r) => r.status === "resolved").length, "text-emerald-600", "border-emerald-100"],
          ["Từ chối", reports.filter((r) => r.status === "rejected").length, "text-red-600", "border-red-100"],
        ] as [string, number, string, string][]).map(([label, value, color, border]) => (
          <div key={label} className={`bg-white rounded-xl p-4 border ${border} shadow-sm`}>
            <p className="text-slate-500 text-xs mb-1">{label}</p>
            <p className={`text-2xl font-bold font-mono ${color}`}>{value}</p>
          </div>
        ))}
      </div>

      {/* Filters */}
      <div className="bg-white rounded-xl border border-slate-100 shadow-sm p-4 flex gap-2 flex-wrap">
        {(["all", "pending", "reviewed", "resolved", "rejected"] as const).map((s) => (
          <button key={s} onClick={() => setStatusFilter(s)}
            className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors ${statusFilter === s ? "bg-blue-600 text-white" : "bg-slate-100 text-slate-600 hover:bg-slate-200"}`}>
            {s === "all" ? "Tất cả" : STATUS_META[s].label}
          </button>
        ))}
      </div>

      {/* Table */}
      <div className="bg-white rounded-xl border border-slate-100 shadow-sm overflow-hidden">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-slate-100 bg-slate-50/60">
              {["Mã", "Ngày", "Nhân viên", "Sản phẩm", "Vị trí", "Hệ thống", "Thực tế", "Chênh lệch", "Lý do", "Trạng thái", "Hành động"].map((h) => (
                <th key={h} className="text-left px-3 py-3 text-slate-500 font-medium text-xs uppercase tracking-wide whitespace-nowrap">{h}</th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-50">
            {filtered.map((r) => {
              const p = products.find((x) => x.id === r.productId);
              const meta = STATUS_META[r.status] ?? STATUS_META.pending;
              return (
                <tr key={r.id} className="hover:bg-slate-50/50 transition-colors">
                  <td className="px-3 py-3 font-mono text-xs font-bold text-blue-600">{r.id}</td>
                  <td className="px-3 py-3 text-slate-500 text-xs">{formatDate(r.date)}</td>
                  <td className="px-3 py-3 text-slate-600 text-xs">{r.reportedBy}</td>
                  <td className="px-3 py-3">
                    <p className="font-medium text-slate-700 text-xs leading-tight">{p?.name ?? r.productId}</p>
                    <p className="text-[10px] text-slate-400 font-mono">{p?.sku}</p>
                  </td>
                  <td className="px-3 py-3 text-slate-500 text-xs">{r.location || "—"}</td>
                  <td className="px-3 py-3 font-mono text-sm text-slate-600 text-right">{r.systemQty}</td>
                  <td className="px-3 py-3 font-mono text-sm font-bold text-right">{r.actualQty}</td>
                  <td className="px-3 py-3 text-right">
                    <span className={`font-mono text-sm font-bold ${r.diff < 0 ? "text-red-500" : r.diff > 0 ? "text-amber-500" : "text-emerald-500"}`}>
                      {r.diff > 0 ? "+" : ""}{r.diff}
                    </span>
                  </td>
                  <td className="px-3 py-3 text-xs text-slate-500 max-w-[120px] truncate">{r.reason}</td>
                  <td className="px-3 py-3">
                    <span className={`text-xs font-semibold px-2 py-0.5 rounded-full ${meta.bg} ${meta.color}`}>{meta.label}</span>
                  </td>
                  <td className="px-3 py-3">
                    <div className="flex gap-1">
                      <button onClick={() => setDetail(r)} className="text-xs text-slate-600 hover:bg-slate-100 px-2 py-1 rounded-lg transition-colors">Chi tiết</button>
                      {isManager && r.status === "pending" && (
                        <>
                          <button onClick={() => void updateStatus(r.id, "reviewed")} className="text-xs text-blue-600 hover:bg-blue-50 px-2 py-1 rounded-lg transition-colors font-medium">Xem xét</button>
                          <button onClick={() => void updateStatus(r.id, "resolved")} className="text-xs text-emerald-600 hover:bg-emerald-50 px-2 py-1 rounded-lg transition-colors font-medium">Giải quyết</button>
                          <button onClick={() => void updateStatus(r.id, "rejected")} className="text-xs text-red-500 hover:bg-red-50 px-2 py-1 rounded-lg transition-colors font-medium">Từ chối</button>
                        </>
                      )}
                      {isManager && r.status === "reviewed" && (
                        <>
                          <button onClick={() => void updateStatus(r.id, "resolved")} className="text-xs text-emerald-600 hover:bg-emerald-50 px-2 py-1 rounded-lg transition-colors font-medium">Giải quyết</button>
                          <button onClick={() => void updateStatus(r.id, "rejected")} className="text-xs text-red-500 hover:bg-red-50 px-2 py-1 rounded-lg transition-colors font-medium">Từ chối</button>
                        </>
                      )}
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
        {filtered.length === 0 && <div className="text-center py-10 text-slate-400 text-sm">Không có báo cáo nào</div>}
      </div>

      {/* Create modal */}
      {showCreate && (
        <div className="fixed inset-0 bg-black/40 z-50 flex items-center justify-center p-4" onClick={() => setShowCreate(false)}>
          <div className="bg-white rounded-2xl shadow-2xl p-6 w-[480px] max-w-full" onClick={(e) => e.stopPropagation()}>
            <h2 className="text-base font-bold text-slate-800 mb-4">Tạo báo cáo lệch kho</h2>
            <div className="space-y-3">
              <div>
                <label className="text-xs font-medium text-slate-600 mb-1 block">Sản phẩm *</label>
                <select value={form.productId} onChange={(e) => setForm((f) => ({ ...f, productId: e.target.value }))}
                  className="w-full border border-slate-200 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500/30">
                  <option value="">-- Chọn sản phẩm --</option>
                  {products.map((p) => <option key={p.id} value={p.id}>{p.name} (Tồn: {p.stock} {p.unit})</option>)}
                </select>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-xs font-medium text-slate-600 mb-1 block">Số lượng thực tế *</label>
                  <input type="number" min="0" value={form.actualQty} onChange={(e) => setForm((f) => ({ ...f, actualQty: e.target.value }))}
                    placeholder="Nhập số lượng thực..."
                    className="w-full border border-slate-200 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500/30" />
                </div>
                <div>
                  <label className="text-xs font-medium text-slate-600 mb-1 block">Vị trí kệ/kho</label>
                  <input value={form.location} onChange={(e) => setForm((f) => ({ ...f, location: e.target.value }))}
                    placeholder="VD: Kệ A-03"
                    className="w-full border border-slate-200 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500/30" />
                </div>
              </div>
              <div>
                <label className="text-xs font-medium text-slate-600 mb-1 block">Lý do lệch kho</label>
                <select value={form.reason} onChange={(e) => setForm((f) => ({ ...f, reason: e.target.value }))}
                  className="w-full border border-slate-200 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500/30">
                  {REASONS.map((r) => <option key={r}>{r}</option>)}
                </select>
              </div>
              <div>
                <label className="text-xs font-medium text-slate-600 mb-1 block">Ghi chú thêm</label>
                <textarea value={form.note} onChange={(e) => setForm((f) => ({ ...f, note: e.target.value }))} rows={2}
                  placeholder="Mô tả thêm chi tiết..."
                  className="w-full border border-slate-200 rounded-lg px-3 py-2 text-sm resize-none focus:outline-none focus:ring-2 focus:ring-blue-500/30" />
              </div>
              {form.productId && form.actualQty !== "" && (
                <div className="bg-slate-50 rounded-xl p-3 text-sm">
                  <div className="flex justify-between">
                    <span className="text-slate-500">Tồn hệ thống</span>
                    <span className="font-mono font-bold">{products.find((p) => p.id === form.productId)?.stock ?? 0}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-500">Thực tế nhập</span>
                    <span className="font-mono font-bold">{form.actualQty}</span>
                  </div>
                  <div className="flex justify-between border-t border-slate-200 mt-1.5 pt-1.5">
                    <span className="text-slate-600 font-medium">Chênh lệch</span>
                    {(() => {
                      const p = products.find((x) => x.id === form.productId);
                      const diff = parseInt(form.actualQty, 10) - (p?.stock ?? 0);
                      return <span className={`font-mono font-black ${diff < 0 ? "text-red-500" : diff > 0 ? "text-amber-500" : "text-emerald-500"}`}>{diff > 0 ? "+" : ""}{diff}</span>;
                    })()}
                  </div>
                </div>
              )}
            </div>
            <div className="flex gap-3 mt-5">
              <button onClick={() => setShowCreate(false)} className="flex-1 py-2.5 border border-slate-200 rounded-lg text-sm text-slate-600 hover:bg-slate-50 transition-colors">Hủy</button>
              <button onClick={() => void submitReport()} disabled={submitting || !form.productId || form.actualQty === ""}
                className="flex-1 py-2.5 bg-blue-600 hover:bg-blue-700 disabled:bg-slate-200 disabled:text-slate-400 text-white rounded-lg text-sm font-semibold transition-colors">
                Gửi báo cáo
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Detail modal */}
      {detail && (
        <div className="fixed inset-0 bg-black/40 z-50 flex items-center justify-center p-4" onClick={() => setDetail(null)}>
          <div className="bg-white rounded-2xl shadow-2xl p-6 w-96" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-base font-bold text-slate-800">{detail.id}</h2>
              <span className={`text-xs font-bold px-2.5 py-1 rounded-full ${STATUS_META[detail.status].bg} ${STATUS_META[detail.status].color}`}>{STATUS_META[detail.status].label}</span>
            </div>
            <div className="space-y-2 text-sm bg-slate-50 rounded-xl p-4 mb-4">
              {[
                ["Ngày báo cáo", formatDate(detail.date)],
                ["Nhân viên báo cáo", detail.reportedBy],
                ["Sản phẩm", products.find((p) => p.id === detail.productId)?.name ?? detail.productId],
                ["Vị trí", detail.location || "—"],
                ["Tồn hệ thống", String(detail.systemQty)],
                ["Thực tế", String(detail.actualQty)],
                ["Lý do", detail.reason],
                ...(detail.note ? [["Ghi chú", detail.note]] : []),
                ...(detail.reviewedBy ? [["Xem xét bởi", detail.reviewedBy]] : []),
              ].map(([k, v]) => (
                <div key={k} className="flex justify-between gap-4">
                  <span className="text-slate-500 shrink-0">{k}</span>
                  <span className="text-slate-700 font-medium text-right">{v}</span>
                </div>
              ))}
              <div className="flex justify-between border-t border-slate-200 pt-2 mt-1">
                <span className="text-slate-600 font-semibold">Chênh lệch</span>
                <span className={`font-mono font-black text-base ${detail.diff < 0 ? "text-red-500" : detail.diff > 0 ? "text-amber-500" : "text-emerald-500"}`}>
                  {detail.diff > 0 ? "+" : ""}{detail.diff}
                </span>
              </div>
            </div>
            {isManager && (detail.status === "pending" || detail.status === "reviewed") && (
              <div className="flex gap-2 mb-3">
                {detail.status === "pending" && (
                  <button onClick={() => void updateStatus(detail.id, "reviewed")} className="flex-1 py-2 bg-blue-50 text-blue-600 border border-blue-200 rounded-lg text-xs font-medium hover:bg-blue-100 transition-colors">Xem xét</button>
                )}
                <button onClick={() => void updateStatus(detail.id, "resolved")} className="flex-1 py-2 bg-emerald-50 text-emerald-600 border border-emerald-200 rounded-lg text-xs font-medium hover:bg-emerald-100 transition-colors">Giải quyết</button>
                <button onClick={() => void updateStatus(detail.id, "rejected")} className="flex-1 py-2 bg-red-50 text-red-600 border border-red-200 rounded-lg text-xs font-medium hover:bg-red-100 transition-colors">Từ chối</button>
              </div>
            )}
            <button onClick={() => setDetail(null)} className="w-full py-2.5 border border-slate-200 rounded-xl text-sm text-slate-600 hover:bg-slate-50 transition-colors">Đóng</button>
          </div>
        </div>
      )}
    </div>
  );
}
