import { useEffect, useState } from "react";
import { apiRequest } from "../api/client";
import { AuthUser, Product, StocktakingSession } from "../types";
import { formatDate } from "../utils/format";

type SessionStatus = "pending" | "in_progress" | "pending_approval" | "completed";

const STATUS_META: Record<SessionStatus, { label: string; color: string; bg: string }> = {
  pending: { label: "Chờ kiểm kê", color: "text-amber-600", bg: "bg-amber-50" },
  in_progress: { label: "Đang kiểm kho", color: "text-blue-600", bg: "bg-blue-50" },
  pending_approval: { label: "Chờ duyệt", color: "text-violet-600", bg: "bg-violet-50" },
  completed: { label: "Đã hoàn thành", color: "text-emerald-600", bg: "bg-emerald-50" },
};

export default function Stocktaking({ user }: { user: AuthUser }) {
  const [products, setProducts] = useState<Product[]>([]);
  const [sessions, setSessions] = useState<StocktakingSession[]>([]);
  const [view, setView] = useState<"list" | "detail" | "create">("list");
  const [activeSession, setActiveSession] = useState<StocktakingSession | null>(null);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<"all" | SessionStatus>("all");

  const [newTitle, setNewTitle] = useState("");
  const [newDate, setNewDate] = useState("");
  const [selectedProducts, setSelectedProducts] = useState<string[]>([]);
  const [productSearch, setProductSearch] = useState("");
  const [confirming, setConfirming] = useState(false);
  const [rejecting, setRejecting] = useState(false);
  const [rejectNote, setRejectNote] = useState("");
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState<{ text: string; isError?: boolean } | null>(null);

  const isManager = user.role === "manager";

  const loadData = async () => {
    const [sessList, prodList] = await Promise.all([
      apiRequest<StocktakingSession[]>("/api/stocktaking"),
      apiRequest<Product[]>("/api/products"),
    ]);
    setSessions(sessList);
    setProducts(prodList);
  };

  useEffect(() => {
    void loadData();
  }, []);

  const notify = (text: string, isError = false) => {
    setMessage({ text, isError });
    window.setTimeout(() => setMessage(null), 3000);
  };

  const filteredSessions = sessions.filter((s) => {
    const matchStatus = statusFilter === "all" || s.status === statusFilter;
    const q = search.trim().toLowerCase();
    const matchSearch = !q || s.title.toLowerCase().includes(q) || s.id.toLowerCase().includes(q);
    return matchStatus && matchSearch;
  });

  const openSession = (s: StocktakingSession) => {
    setActiveSession(JSON.parse(JSON.stringify(s)));
    setView("detail");
  };

  const setActual = (pid: string, val: string) => {
    if (!activeSession) return;
    setActiveSession((prev) => {
      if (!prev) return prev;
      return {
        ...prev,
        items: prev.items.map((i) => i.productId === pid ? { ...i, actualQty: val === "" ? null : parseInt(val, 10) } : i),
      };
    });
  };

  const setItemNote = (pid: string, note: string) => {
    if (!activeSession) return;
    setActiveSession((prev) => {
      if (!prev) return prev;
      return {
        ...prev,
        items: prev.items.map((i) => i.productId === pid ? { ...i, note } : i),
      };
    });
  };

  const saveOrSubmit = async (action: "save" | "submit") => {
    if (!activeSession) return;
    setSaving(true);
    try {
      const updated = await apiRequest<StocktakingSession>(`/api/stocktaking/${activeSession.id}`, {
        method: "PUT",
        body: JSON.stringify({
          action,
          items: activeSession.items.map((i) => ({
            productId: i.productId,
            actualQty: i.actualQty,
            note: i.note ?? "",
          })),
        }),
      });
      setActiveSession(updated);
      await loadData();
      if (action === "submit") {
        setView("list");
        setActiveSession(null);
        notify("Đã gửi phiếu kiểm kê chờ quản lý duyệt");
      } else {
        notify("Đã lưu tiến độ kiểm kê");
      }
    } catch (err) {
      notify(err instanceof Error ? err.message : "Không thể lưu kiểm kê.", true);
    } finally {
      setSaving(false);
    }
  };

  const reviewSession = async (action: "approve" | "reject") => {
    if (!activeSession) return;
    setSaving(true);
    try {
      if (action === "approve") {
        // Save any edits made by manager first before approving
        await apiRequest<StocktakingSession>(`/api/stocktaking/${activeSession.id}`, {
          method: "PUT",
          body: JSON.stringify({
            action: "save",
            items: activeSession.items.map((i) => ({
              productId: i.productId,
              actualQty: i.actualQty,
              note: i.note ?? "",
            })),
          }),
        });
      }
      await apiRequest<StocktakingSession>(`/api/stocktaking/${activeSession.id}/review`, {
        method: "POST",
        body: JSON.stringify({
          action,
          reviewNote: action === "reject" ? rejectNote : "",
        }),
      });
      setConfirming(false);
      setRejecting(false);
      setRejectNote("");
      setView("list");
      setActiveSession(null);
      await loadData();
      notify(action === "approve" ? "Đã chốt kiểm kê và cân bằng tồn kho" : "Đã trả phiếu về cho nhân viên đếm lại");
    } catch (err) {
      notify(err instanceof Error ? err.message : "Không thể xử lý duyệt kiểm kê.", true);
    } finally {
      setSaving(false);
    }
  };

  const createSession = async () => {
    if (!newTitle || selectedProducts.length === 0) return;
    setSaving(true);
    try {
      await apiRequest<StocktakingSession>("/api/stocktaking", {
        method: "POST",
        body: JSON.stringify({
          title: newTitle,
          productIds: selectedProducts,
          scheduledDate: newDate || undefined,
        }),
      });
      setNewTitle("");
      setNewDate("");
      setSelectedProducts([]);
      setProductSearch("");
      setView("list");
      await loadData();
      notify("Đã tạo phiên kiểm kho mới");
    } catch (err) {
      notify(err instanceof Error ? err.message : "Không thể tạo phiên kiểm kho.", true);
    } finally {
      setSaving(false);
    }
  };

  const toggleProduct = (pid: string) => {
    setSelectedProducts((prev) => prev.includes(pid) ? prev.filter((x) => x !== pid) : [...prev, pid]);
  };

  const selectAll = () => setSelectedProducts(products.map((p) => p.id));

  if (view === "create" && isManager) {
    const filteredProds = products.filter((p) =>
      p.name.toLowerCase().includes(productSearch.toLowerCase()) || p.sku.toLowerCase().includes(productSearch.toLowerCase()),
    );
    return (
      <div className="p-6 space-y-5 max-w-[1000px]">
        <div className="flex items-center gap-3">
          <button onClick={() => setView("list")} className="text-slate-400 hover:text-slate-600 transition-colors">
            <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}><path strokeLinecap="round" strokeLinejoin="round" d="M15 19l-7-7 7-7"/></svg>
          </button>
          <h1 className="text-xl font-bold text-slate-800">Tạo phiên kiểm kho mới</h1>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <div className="space-y-3">
            <div className="bg-white rounded-xl border border-slate-100 shadow-sm p-4 space-y-3">
              <div>
                <label className="text-xs font-medium text-slate-600 mb-1 block">Tiêu đề phiên kiểm kho *</label>
                <input value={newTitle} onChange={(e) => setNewTitle(e.target.value)} placeholder="VD: Kiểm kho tháng 12..."
                  className="w-full border border-slate-200 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500/30 focus:border-blue-400" />
              </div>
              <div>
                <label className="text-xs font-medium text-slate-600 mb-1 block">Ngày kiểm kho</label>
                <input type="date" value={newDate} onChange={(e) => setNewDate(e.target.value)}
                  className="w-full border border-slate-200 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500/30 focus:border-blue-400" />
              </div>
            </div>

            <div className="bg-white rounded-xl border border-slate-100 shadow-sm p-4">
              <div className="flex items-center justify-between mb-2">
                <p className="text-sm font-semibold text-slate-700">Đã chọn: {selectedProducts.length} sản phẩm</p>
                <button onClick={selectAll} className="text-xs text-blue-600 hover:underline font-medium">Chọn tất cả</button>
              </div>
              {selectedProducts.length > 0 && (
                <div className="flex flex-wrap gap-1.5 max-h-28 overflow-y-auto">
                  {selectedProducts.map((pid) => {
                    const p = products.find((x) => x.id === pid);
                    if (!p) return null;
                    return (
                      <span key={pid} className="flex items-center gap-1 bg-blue-50 text-blue-700 text-xs px-2 py-0.5 rounded-full">
                        {p.name}
                        <button onClick={() => toggleProduct(pid)} className="text-blue-400 hover:text-blue-600">×</button>
                      </span>
                    );
                  })}
                </div>
              )}
            </div>
          </div>

          <div className="bg-white rounded-xl border border-slate-100 shadow-sm p-4 space-y-3">
            <div className="flex items-center justify-between">
              <p className="text-sm font-semibold text-slate-700">Chọn sản phẩm kiểm</p>
              <span className="text-xs text-slate-400">{products.length} sản phẩm</span>
            </div>
            <input value={productSearch} onChange={(e) => setProductSearch(e.target.value)} placeholder="Tìm sản phẩm..."
              className="w-full border border-slate-200 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500/30 focus:border-blue-400" />
            <div className="max-h-72 overflow-y-auto space-y-0.5">
              {filteredProds.map((p) => {
                const selected = selectedProducts.includes(p.id);
                return (
                  <button key={p.id} onClick={() => toggleProduct(p.id)}
                    className={`w-full flex items-center gap-3 px-3 py-2 rounded-lg text-left transition-colors ${selected ? "bg-blue-50 border border-blue-100" : "hover:bg-slate-50"}`}>
                    <div className={`w-4 h-4 rounded border flex items-center justify-center shrink-0 transition-colors ${selected ? "bg-blue-600 border-blue-600" : "border-slate-300"}`}>
                      {selected && <svg className="w-2.5 h-2.5 text-white" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={3}><path strokeLinecap="round" strokeLinejoin="round" d="M5 13l4 4L19 7"/></svg>}
                    </div>
                    <div className="flex-1">
                      <p className="text-xs font-medium text-slate-700">{p.name}</p>
                      <p className="text-[10px] text-slate-400 font-mono">{p.sku} · Tồn: {p.stock} {p.unit}</p>
                    </div>
                    {p.stock <= p.minStock && <span className="text-[10px] text-amber-600 bg-amber-50 px-1.5 py-0.5 rounded-full shrink-0">Thấp</span>}
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        <div className="flex gap-3 justify-end">
          <button onClick={() => setView("list")} className="px-6 py-2.5 border border-slate-200 rounded-xl text-sm text-slate-600 hover:bg-slate-50 transition-colors">Hủy</button>
          <button onClick={() => void createSession()} disabled={saving || !newTitle || selectedProducts.length === 0}
            className="px-6 py-2.5 bg-blue-600 hover:bg-blue-700 disabled:bg-slate-200 disabled:text-slate-400 text-white rounded-xl text-sm font-semibold transition-colors">
            Tạo phiên kiểm kho
          </button>
        </div>
      </div>
    );
  }

  if (view === "detail" && activeSession) {
    const checked = activeSession.items.filter((i) => i.actualQty !== null);
    const withDiff = checked.filter((i) => i.actualQty !== i.systemQty);
    const surplus = withDiff.filter((i) => (i.actualQty ?? 0) > i.systemQty);
    const shortage = withDiff.filter((i) => (i.actualQty ?? 0) < i.systemQty);
    const allCounted = activeSession.items.every((item) => item.actualQty !== null);
    const canEdit = activeSession.status !== "completed" && (isManager || activeSession.status !== "pending_approval");
    const statusMeta = STATUS_META[activeSession.status];

    return (
      <div className="p-6 space-y-5 max-w-[1160px]">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <button onClick={() => { setView("list"); setActiveSession(null); }} className="text-slate-400 hover:text-slate-600 transition-colors">
              <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}><path strokeLinecap="round" strokeLinejoin="round" d="M15 19l-7-7 7-7"/></svg>
            </button>
            <div>
              <div className="flex items-center gap-2">
                <h1 className="text-xl font-bold text-slate-800">{activeSession.title}</h1>
                <span className={`text-xs font-semibold px-2.5 py-0.5 rounded-full ${statusMeta.bg} ${statusMeta.color}`}>{statusMeta.label}</span>
              </div>
              <p className="text-slate-400 text-sm">{activeSession.id} · {formatDate(activeSession.date)} · Tạo bởi {activeSession.createdBy}</p>
            </div>
          </div>

          {activeSession.status !== "completed" && (
            <div className="flex flex-wrap gap-2">
              {canEdit && (
                <button onClick={() => void saveOrSubmit("save")} disabled={saving}
                  className="rounded-lg border border-slate-200 bg-white px-4 py-2 text-sm font-medium text-slate-600 hover:bg-slate-50 disabled:opacity-50">
                  Lưu nháp
                </button>
              )}
              {!isManager && activeSession.status !== "pending_approval" && (
                <button onClick={() => void saveOrSubmit("submit")} disabled={saving || !allCounted}
                  className="bg-violet-600 hover:bg-violet-700 disabled:bg-slate-200 disabled:text-slate-400 text-white px-5 py-2 rounded-lg text-sm font-semibold transition-colors">
                  Gửi yêu cầu duyệt
                </button>
              )}
              {isManager && activeSession.status === "pending_approval" && (
                <button onClick={() => setRejecting(true)} disabled={saving}
                  className="rounded-lg border border-red-200 bg-red-50 px-4 py-2 text-sm font-semibold text-red-600 hover:bg-red-100">
                  Trả phiếu đếm lại
                </button>
              )}
              {isManager && (
                <button onClick={() => setConfirming(true)} disabled={saving || !allCounted}
                  className="bg-emerald-600 hover:bg-emerald-700 disabled:bg-slate-200 disabled:text-slate-400 text-white px-5 py-2 rounded-lg text-sm font-semibold transition-colors">
                  Chốt kiểm kê & Cân bằng kho
                </button>
              )}
            </div>
          )}
        </div>

        {activeSession.reviewNote && (
          <div className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800">
            <span className="font-semibold">Phản hồi từ quản lý:</span> {activeSession.reviewNote}
          </div>
        )}
        {activeSession.confirmedBy && (
          <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800">
            Đã chốt kiểm kê bởi <span className="font-semibold">{activeSession.confirmedBy}</span> lúc {activeSession.confirmedAt}.
          </div>
        )}

        <div className="grid grid-cols-4 gap-3">
          <div className="bg-white rounded-xl p-4 border border-slate-100 shadow-sm">
            <p className="text-xs text-slate-500 mb-1">Tiến độ</p>
            <p className="text-xl font-bold text-blue-600 font-mono">{checked.length}/{activeSession.items.length}</p>
            <div className="mt-2 h-1.5 bg-slate-100 rounded-full overflow-hidden">
              <div className="h-full bg-blue-500 rounded-full transition-all" style={{ width: `${(checked.length / activeSession.items.length) * 100}%` }} />
            </div>
          </div>
          <div className="bg-white rounded-xl p-4 border border-emerald-100 shadow-sm">
            <p className="text-xs text-slate-500 mb-1">Khớp hệ thống</p>
            <p className="text-xl font-bold text-emerald-600 font-mono">{checked.length - withDiff.length}</p>
          </div>
          <div className="bg-white rounded-xl p-4 border border-red-100 shadow-sm">
            <p className="text-xs text-slate-500 mb-1">Thiếu hàng</p>
            <p className="text-xl font-bold text-red-500 font-mono">{shortage.length}</p>
          </div>
          <div className="bg-white rounded-xl p-4 border border-amber-100 shadow-sm">
            <p className="text-xs text-slate-500 mb-1">Thừa hàng</p>
            <p className="text-xl font-bold text-amber-500 font-mono">{surplus.length}</p>
          </div>
        </div>

        <div className="bg-white rounded-xl border border-slate-100 shadow-sm overflow-hidden">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-slate-100 bg-slate-50/60">
                {["Sản phẩm", "SKU", "Danh mục", "Tồn hệ thống", "Thực tế (nhập)", "Chênh lệch", "Ghi chú", "Kết quả"].map((h) => (
                  <th key={h} className="text-left px-4 py-3 text-slate-500 font-medium text-xs uppercase tracking-wide">{h}</th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-50">
              {activeSession.items.map((item) => {
                const p = products.find((x) => x.id === item.productId);
                if (!p) return null;
                const diff = item.actualQty !== null ? item.actualQty - item.systemQty : null;
                const rowBg = diff === null ? "" : diff === 0 ? "bg-emerald-50/30" : diff > 0 ? "bg-amber-50/30" : "bg-red-50/30";
                return (
                  <tr key={item.productId} className={`transition-colors ${rowBg}`}>
                    <td className="px-4 py-3 font-medium text-slate-700">{p.name}</td>
                    <td className="px-4 py-3 font-mono text-xs text-slate-500">{p.sku}</td>
                    <td className="px-4 py-3"><span className="bg-violet-50 text-violet-600 text-xs px-2 py-0.5 rounded-full">{p.category}</span></td>
                    <td className="px-4 py-3 text-right font-mono font-bold text-slate-700">{item.systemQty} <span className="text-xs text-slate-400 font-normal">{p.unit}</span></td>
                    <td className="px-4 py-3 text-right">
                      <input type="number" min="0" placeholder="Nhập..." value={item.actualQty ?? ""}
                        onChange={(e) => setActual(item.productId, e.target.value)}
                        disabled={!canEdit}
                        className="w-24 border border-slate-200 rounded-lg px-2 py-1.5 text-sm font-mono text-right focus:outline-none focus:ring-2 focus:ring-blue-500/30 focus:border-blue-400 disabled:bg-slate-50" />
                    </td>
                    <td className="px-4 py-3 text-right font-mono font-bold text-sm">
                      {diff === null ? <span className="text-slate-300">—</span>
                        : diff === 0 ? <span className="text-emerald-500">±0</span>
                        : diff > 0 ? <span className="text-amber-500">+{diff}</span>
                        : <span className="text-red-500">{diff}</span>}
                    </td>
                    <td className="px-4 py-3">
                      <input
                        value={item.note ?? ""}
                        onChange={(e) => setItemNote(item.productId, e.target.value)}
                        disabled={!canEdit}
                        placeholder="Ghi chú..."
                        className="w-36 border border-slate-200 rounded-lg px-2 py-1.5 text-xs focus:outline-none focus:ring-2 focus:ring-blue-500/30 focus:border-blue-400 disabled:bg-slate-50"
                      />
                    </td>
                    <td className="px-4 py-3 text-xs">
                      {diff === null ? <span className="text-slate-300">Chưa kiểm</span>
                        : diff === 0 ? <span className="text-emerald-600 font-semibold">✓ Khớp</span>
                        : diff > 0 ? <span className="text-amber-600 font-semibold">Thừa hàng</span>
                        : <span className="text-red-600 font-semibold">Thiếu hàng</span>}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        {confirming && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/45 p-4" onMouseDown={() => setConfirming(false)}>
            <div className="w-[440px] max-w-full rounded-2xl bg-white p-6 shadow-2xl" onMouseDown={(event) => event.stopPropagation()}>
              <h2 className="text-lg font-bold text-slate-800">Chốt kiểm kê & cân bằng kho?</h2>
              <p className="mt-2 text-sm leading-6 text-slate-500">Tồn kho của {activeSession.items.length} sản phẩm sẽ được cập nhật theo số lượng thực tế. Thao tác này chỉ thực hiện sau khi bạn xác nhận.</p>
              <div className="mt-4 grid grid-cols-3 gap-2">
                <div className="rounded-lg bg-emerald-50 p-2 text-center"><p className="font-mono font-bold text-emerald-600">{checked.length - withDiff.length}</p><p className="text-[10px] text-slate-500">Khớp</p></div>
                <div className="rounded-lg bg-red-50 p-2 text-center"><p className="font-mono font-bold text-red-500">{shortage.length}</p><p className="text-[10px] text-slate-500">Thiếu</p></div>
                <div className="rounded-lg bg-amber-50 p-2 text-center"><p className="font-mono font-bold text-amber-500">{surplus.length}</p><p className="text-[10px] text-slate-500">Thừa</p></div>
              </div>
              <div className="mt-6 flex justify-end gap-3">
                <button onClick={() => setConfirming(false)} disabled={saving} className="rounded-lg border border-slate-200 px-4 py-2 text-sm text-slate-600 hover:bg-slate-50">Quay lại kiểm tra</button>
                <button onClick={() => void reviewSession("approve")} disabled={saving} className="rounded-lg bg-emerald-600 px-4 py-2 text-sm font-semibold text-white hover:bg-emerald-700 disabled:bg-slate-300">
                  {saving ? "Đang cập nhật..." : "Xác nhận cập nhật kho"}
                </button>
              </div>
            </div>
          </div>
        )}

        {rejecting && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/45 p-4" onMouseDown={() => setRejecting(false)}>
            <div className="w-[440px] max-w-full rounded-2xl bg-white p-6 shadow-2xl" onMouseDown={(event) => event.stopPropagation()}>
              <h2 className="text-lg font-bold text-slate-800">Trả phiếu kiểm kê về đếm lại</h2>
              <p className="mt-2 text-sm text-slate-500">Phiếu sẽ chuyển về trạng thái Đang kiểm kho để nhân viên kiểm đếm và chỉnh sửa lại, tồn kho chưa thay đổi.</p>
              <textarea
                value={rejectNote}
                onChange={(e) => setRejectNote(e.target.value)}
                rows={3}
                placeholder="Nhập lý do yêu cầu kiểm đếm lại (tùy chọn)..."
                className="mt-4 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm outline-none focus:border-blue-400"
              />
              <div className="mt-5 flex justify-end gap-3">
                <button onClick={() => setRejecting(false)} disabled={saving} className="rounded-lg border border-slate-200 px-4 py-2 text-sm text-slate-600 hover:bg-slate-50">Hủy</button>
                <button onClick={() => void reviewSession("reject")} disabled={saving} className="rounded-lg bg-red-500 px-4 py-2 text-sm font-semibold text-white hover:bg-red-600 disabled:bg-slate-300">
                  {saving ? "Đang xử lý..." : "Xác nhận trả phiếu"}
                </button>
              </div>
            </div>
          </div>
        )}

        {message && (
          <div className={`fixed right-6 top-20 z-[60] rounded-xl border bg-white px-4 py-3 text-sm font-medium shadow-xl ${message.isError ? "border-red-200 text-red-600" : "border-emerald-200 text-slate-700"}`}>
            {message.text}
          </div>
        )}
      </div>
    );
  }

  return (
    <div className="p-6 space-y-5 max-w-[1160px]">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-xl font-bold text-slate-800">Kiểm kho</h1>
          <p className="text-slate-400 text-sm mt-0.5">{sessions.length} phiên kiểm kho</p>
        </div>
        {isManager && (
          <button onClick={() => setView("create")} className="bg-blue-600 hover:bg-blue-700 text-white text-sm font-medium px-4 py-2 rounded-lg transition-colors flex items-center gap-2">
            <span>+</span> Tạo phiên kiểm kho
          </button>
        )}
      </div>

      <div className="bg-white rounded-xl border border-slate-100 shadow-sm p-4 flex gap-3 flex-wrap">
        <div className="relative flex-1 min-w-[200px]">
          <svg className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}><circle cx="11" cy="11" r="8"/><path d="M21 21l-4.35-4.35"/></svg>
          <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Tìm phiên kiểm kho..."
            className="w-full pl-9 pr-3 py-2 border border-slate-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-blue-500/30 focus:border-blue-400" />
        </div>
        <div className="flex gap-2 flex-wrap">
          {(["all", "pending", "in_progress", "pending_approval", "completed"] as const).map((s) => (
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
              {["Mã phiên", "Tiêu đề", "Ngày tạo", "Ngày kiểm", "Người tạo", "Số sp", "Trạng thái", "Hành động"].map((h) => (
                <th key={h} className="text-left px-4 py-3 text-slate-500 font-medium text-xs uppercase tracking-wide">{h}</th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-50">
            {filteredSessions.map((s) => {
              const meta = STATUS_META[s.status] ?? STATUS_META.in_progress;
              const checked = s.items.filter((i) => i.actualQty !== null).length;
              return (
                <tr key={s.id} className="hover:bg-slate-50/50 transition-colors">
                  <td className="px-4 py-3 font-mono text-xs font-bold text-blue-600">{s.id}</td>
                  <td className="px-4 py-3 font-medium text-slate-700">{s.title}</td>
                  <td className="px-4 py-3 text-slate-500 text-sm">{formatDate(s.date)}</td>
                  <td className="px-4 py-3 text-slate-500 text-sm">{formatDate(s.scheduledDate)}</td>
                  <td className="px-4 py-3 text-slate-600">{s.createdBy}</td>
                  <td className="px-4 py-3 text-center">
                    <span className="font-mono text-xs text-slate-600">{checked}/{s.items.length}</span>
                  </td>
                  <td className="px-4 py-3">
                    <span className={`text-xs font-semibold px-2.5 py-1 rounded-full ${meta.bg} ${meta.color}`}>{meta.label}</span>
                  </td>
                  <td className="px-4 py-3">
                    <button onClick={() => openSession(s)}
                      className={`text-xs font-medium px-3 py-1 rounded-lg transition-colors ${s.status === "completed" ? "text-slate-600 hover:bg-slate-100" : "text-blue-600 hover:bg-blue-50"}`}>
                      {s.status === "completed" ? "Xem kết quả" : isManager && s.status === "pending_approval" ? "Duyệt phiếu" : "Thực hiện kiểm"}
                    </button>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
        {filteredSessions.length === 0 && <div className="text-center py-10 text-slate-400 text-sm">Không có phiên kiểm kho nào</div>}
      </div>

      {message && (
        <div className={`fixed right-6 top-20 z-[60] rounded-xl border bg-white px-4 py-3 text-sm font-medium shadow-xl ${message.isError ? "border-red-200 text-red-600" : "border-emerald-200 text-slate-700"}`}>
          {message.text}
        </div>
      )}
    </div>
  );
}
