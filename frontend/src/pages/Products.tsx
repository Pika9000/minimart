import { useEffect, useState } from "react";
import { apiRequest } from "../api/client";
import { AuthUser, CATEGORIES, fmt, Product } from "../types";
import { addDays, formatDate, getTodayIso } from "../utils/format";

type ProductForm = Omit<Product, "id" | "barcode">;

const EMPTY_FORM: ProductForm = {
  name: "",
  sku: "",
  category: CATEGORIES[0],
  buyPrice: 0,
  sellPrice: 0,
  stock: 0,
  minStock: 0,
  unit: "",
  expiry: "",
};

export default function Products({ user }: { user: AuthUser }) {
  const [list, setList] = useState<Product[]>([]);
  const isManager = user.role === "manager";
  const [search, setSearch] = useState("");
  const [catFilter, setCatFilter] = useState("Tất cả");
  const [showModal, setShowModal] = useState(false);
  const [stockFilter, setStockFilter] = useState<"all" | "low" | "out">("all");
  const [editing, setEditing] = useState<Product | null>(null);
  const [form, setForm] = useState<ProductForm>(EMPTY_FORM);
  const [errors, setErrors] = useState<Partial<Record<keyof ProductForm, string>>>({});
  const [apiError, setApiError] = useState("");
  const [saving, setSaving] = useState(false);
  const [toast, setToast] = useState<{ text: string; isError?: boolean } | null>(null);

  const loadProducts = async () => {
    const items = await apiRequest<Product[]>("/api/products");
    setList(items);
  };

  useEffect(() => {
    void loadProducts();
  }, []);

  const cats = ["Tất cả", ...CATEGORIES];
  const todayIso = getTodayIso();
  const filtered = list.filter((p) => {
    const q = search.trim().toLowerCase();
    const matchSearch =
      !q ||
      p.name.toLowerCase().includes(q) ||
      p.sku.toLowerCase().includes(q) ||
      p.barcode.toLowerCase().includes(q);
    const matchCat = catFilter === "Tất cả" || p.category === catFilter;
    const matchStock = stockFilter === "all" ? true : stockFilter === "out" ? p.stock === 0 : p.stock > 0 && p.stock <= p.minStock;
    return matchSearch && matchCat && matchStock;
  });

  const outOfStock = list.filter((p) => p.stock === 0).length;
  const lowStock = list.filter((p) => p.stock > 0 && p.stock <= p.minStock).length;

  const notify = (text: string, isError = false) => {
    setToast({ text, isError });
    window.setTimeout(() => setToast(null), 3000);
  };

  const openAdd = () => {
    setEditing(null);
    setForm(EMPTY_FORM);
    setErrors({});
    setApiError("");
    setShowModal(true);
  };

  const openEdit = (product: Product) => {
    setEditing(product);
    setForm({
      name: product.name,
      sku: product.sku,
      category: product.category,
      buyPrice: product.buyPrice,
      sellPrice: product.sellPrice,
      stock: product.stock,
      minStock: product.minStock,
      unit: product.unit,
      expiry: product.expiry ?? "",
    });
    setErrors({});
    setApiError("");
    setShowModal(true);
  };

  const saveProduct = async () => {
    const nextErrors: Partial<Record<keyof ProductForm, string>> = {};
    if (!form.name.trim()) nextErrors.name = "Vui lòng nhập tên sản phẩm.";
    if (!form.sku.trim()) nextErrors.sku = "Vui lòng nhập mã SKU.";
    else if (list.some((product) => product.sku.toLowerCase() === form.sku.trim().toLowerCase() && product.id !== editing?.id)) {
      nextErrors.sku = "Mã SKU đã tồn tại.";
    }
    if (!form.unit.trim()) nextErrors.unit = "Vui lòng nhập đơn vị tính.";
    if (form.buyPrice < 0) nextErrors.buyPrice = "Giá nhập không được âm.";
    if (form.sellPrice <= 0) nextErrors.sellPrice = "Giá bán phải lớn hơn 0.";
    if (form.stock < 0 || !Number.isInteger(form.stock)) nextErrors.stock = "Tồn kho phải là số nguyên không âm.";
    if (form.minStock < 0 || !Number.isInteger(form.minStock)) nextErrors.minStock = "Tồn tối thiểu phải là số nguyên không âm.";
    setErrors(nextErrors);
    if (Object.keys(nextErrors).length > 0) return;

    setSaving(true);
    setApiError("");
    const payload = {
      ...form,
      name: form.name.trim(),
      sku: form.sku.trim().toUpperCase(),
      unit: form.unit.trim(),
      expiry: form.expiry || "",
    };
    try {
      if (editing) {
        await apiRequest<Product>(`/api/products/${editing.id}`, {
          method: "PUT",
          body: JSON.stringify(payload),
        });
        notify("Cập nhật sản phẩm thành công");
      } else {
        await apiRequest<Product>("/api/products", {
          method: "POST",
          body: JSON.stringify(payload),
        });
        notify("Thêm sản phẩm thành công");
      }
      await loadProducts();
      setShowModal(false);
    } catch (err) {
      setApiError(err instanceof Error ? err.message : "Không thể lưu sản phẩm.");
    } finally {
      setSaving(false);
    }
  };

  const deleteProduct = async (product: Product) => {
    try {
      await apiRequest(`/api/products/${product.id}`, { method: "DELETE" });
      await loadProducts();
      notify("Đã xóa sản phẩm");
    } catch (err) {
      notify(err instanceof Error ? err.message : "Không thể xóa sản phẩm.", true);
    }
  };

  return (
    <div className="p-6 space-y-5 max-w-[1400px]">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-xl font-bold text-slate-800">Quản lý sản phẩm</h1>
          <p className="text-slate-400 text-sm mt-0.5">{list.length} sản phẩm · {outOfStock} hết hàng · {lowStock} sắp hết</p>
        </div>
        {isManager && (
          <button onClick={openAdd} className="bg-blue-600 hover:bg-blue-700 text-white text-sm font-medium px-4 py-2 rounded-lg transition-colors flex items-center gap-2">
            <span>+</span> Thêm sản phẩm
          </button>
        )}
      </div>

      {/* Summary */}
      <div className="grid grid-cols-4 gap-4">
        {[
          { label: "Tổng sản phẩm", value: list.length, color: "text-slate-800" },
          { label: "Còn hàng", value: list.filter((p) => p.stock > p.minStock).length, color: "text-emerald-600" },
          { label: "Sắp hết", value: lowStock, color: "text-amber-500" },
          { label: "Hết hàng", value: outOfStock, color: "text-red-500" },
        ].map((s) => (
          <div key={s.label} className="bg-white rounded-xl p-4 border border-slate-100 shadow-sm">
            <p className="text-slate-500 text-xs mb-1">{s.label}</p>
            <p className={`text-2xl font-bold font-mono ${s.color}`}>{s.value}</p>
          </div>
        ))}
      </div>

      {/* Filters */}
      <div className="bg-white rounded-xl border border-slate-100 shadow-sm p-4 flex gap-3 flex-wrap">
        <div className="flex-1 min-w-[200px] relative">
          <svg className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}><circle cx="11" cy="11" r="8"/><path d="M21 21l-4.35-4.35"/></svg>
          <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Tìm theo tên, SKU hoặc barcode..."
            className="w-full pl-9 pr-3 py-2 border border-slate-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-blue-500/30 focus:border-blue-400" />
        </div>
        <div className="flex gap-1.5 flex-wrap">
          {cats.map((c) => (
            <button key={c} onClick={() => setCatFilter(c)}
              className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors ${catFilter === c ? "bg-blue-600 text-white" : "bg-slate-100 text-slate-600 hover:bg-slate-200"}`}>
              {c}
            </button>
          ))}
        </div>
        <div className="flex gap-1.5 border-l border-slate-200 pl-3">
          {([["all", "Tất cả"], ["low", "Sắp hết"], ["out", "Hết hàng"]] as const).map(([v, l]) => (
            <button key={v} onClick={() => setStockFilter(v)}
              className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors ${stockFilter === v ? "bg-slate-700 text-white" : "bg-slate-100 text-slate-600 hover:bg-slate-200"}`}>
              {l}
            </button>
          ))}
        </div>
      </div>

      {/* Table */}
      <div className="bg-white rounded-xl border border-slate-100 shadow-sm overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-slate-100 bg-slate-50/60">
                {["Sản phẩm", "SKU", "Danh mục", "Giá nhập", "Giá bán", "Tồn kho", "Tồn tối thiểu", "HSD", "Giá trị tồn", "Trạng thái", ...(isManager ? ["Hành động"] : [])].map((h) => (
                  <th key={h} className="text-left px-4 py-3 text-slate-500 font-medium text-xs uppercase tracking-wide whitespace-nowrap">{h}</th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-50">
              {filtered.map((p) => {
                const isOut = p.stock === 0;
                const isLow = !isOut && p.stock <= p.minStock;
                const isExpiring = p.expiry && p.expiry >= todayIso && p.expiry <= addDays(todayIso, 60);
                const margin = p.buyPrice > 0 ? Math.round(((p.sellPrice - p.buyPrice) / p.buyPrice) * 100) : 0;
                return (
                  <tr key={p.id} className={`hover:bg-slate-50/50 transition-colors ${isOut ? "opacity-60" : ""}`}>
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-3">
                        <div className={`w-8 h-8 rounded-lg flex items-center justify-center text-white text-xs font-bold ${isOut ? "bg-slate-300" : "bg-gradient-to-br from-blue-500 to-indigo-500"}`}>
                          {p.name.charAt(0)}
                        </div>
                        <span className="font-medium text-slate-800 whitespace-nowrap">{p.name}</span>
                      </div>
                    </td>
                    <td className="px-4 py-3 font-mono text-xs text-slate-500">{p.sku}</td>
                    <td className="px-4 py-3"><span className="bg-violet-50 text-violet-600 text-xs px-2 py-0.5 rounded-full font-medium">{p.category}</span></td>
                    <td className="px-4 py-3 text-right font-mono text-slate-600 text-xs">{fmt(p.buyPrice)}</td>
                    <td className="px-4 py-3 text-right">
                      <span className="font-mono text-slate-800 font-semibold text-xs">{fmt(p.sellPrice)}</span>
                      <span className="ml-1 text-emerald-500 text-[10px]">+{margin}%</span>
                    </td>
                    <td className="px-4 py-3 text-right">
                      <span className={`font-mono font-bold text-sm ${isOut ? "text-red-500" : isLow ? "text-amber-500" : "text-slate-700"}`}>{p.stock}</span>
                      <span className="text-slate-400 text-xs ml-1">{p.unit}</span>
                    </td>
                    <td className="px-4 py-3 text-right font-mono text-xs text-slate-400">{p.minStock} {p.unit}</td>
                    <td className="px-4 py-3 font-mono text-xs text-slate-500">{formatDate(p.expiry)}</td>
                    <td className="px-4 py-3 text-right font-mono text-xs font-semibold text-slate-700">{fmt(p.stock * p.buyPrice)}</td>
                    <td className="px-4 py-3">
                      {isOut ? <span className="bg-red-50 text-red-500 text-[10px] font-semibold px-2 py-0.5 rounded-full">Hết hàng</span>
                        : isLow ? <span className="bg-amber-50 text-amber-600 text-[10px] font-semibold px-2 py-0.5 rounded-full">Sắp hết</span>
                        : isExpiring ? <span className="bg-orange-50 text-orange-500 text-[10px] font-semibold px-2 py-0.5 rounded-full">Gần HSD</span>
                        : <span className="bg-green-50 text-green-600 text-[10px] font-semibold px-2 py-0.5 rounded-full">Bình thường</span>}
                    </td>
                    {isManager && (
                      <td className="px-4 py-3">
                        <div className="flex gap-1">
                          <button onClick={() => openEdit(p)} className="text-xs text-blue-600 hover:bg-blue-50 px-2 py-1 rounded-lg transition-colors font-medium">Sửa</button>
                          <button onClick={() => void deleteProduct(p)} className="text-xs text-red-400 hover:bg-red-50 px-2 py-1 rounded-lg transition-colors font-medium">Xóa</button>
                        </div>
                      </td>
                    )}
                  </tr>
                );
              })}
            </tbody>
          </table>
          {filtered.length === 0 && <div className="text-center py-12 text-slate-400 text-sm">Không tìm thấy sản phẩm nào</div>}
        </div>
        <div className="px-4 py-3 border-t border-slate-100 bg-slate-50/50 flex justify-between items-center">
          <p className="text-xs text-slate-400">Hiển thị {filtered.length} / {list.length} sản phẩm</p>
          <p className="text-xs text-slate-500 font-mono">Tổng giá trị tồn: <span className="font-bold text-blue-600">{fmt(filtered.reduce((a, p) => a + p.stock * p.buyPrice, 0))}</span></p>
        </div>
      </div>

      {/* Add/Edit modal */}
      {showModal && (
        <div className="fixed inset-0 bg-black/40 z-50 flex items-center justify-center p-4" onClick={() => setShowModal(false)}>
          <div className="bg-white rounded-2xl shadow-2xl p-6 w-[480px] max-w-full" onClick={(e) => e.stopPropagation()}>
            <h2 className="text-lg font-bold text-slate-800 mb-4">{editing ? "Chỉnh sửa sản phẩm" : "Thêm sản phẩm mới"}</h2>
            <div className="grid grid-cols-2 gap-3">
              {([
                ["Tên sản phẩm", "name", "text", 2], ["Mã SKU", "sku", "text", 1], ["Đơn vị tính", "unit", "text", 1],
                ["Giá nhập (₫)", "buyPrice", "number", 1], ["Giá bán (₫)", "sellPrice", "number", 1],
                ["Tồn kho ban đầu", "stock", "number", 1], ["Tồn tối thiểu", "minStock", "number", 1],
                ["Hạn sử dụng", "expiry", "date", 1],
              ] as [string, keyof ProductForm, string, number][]).map(([label, key, type, span]) => (
                <div key={key} className={span === 2 ? "col-span-2" : ""}>
                  <label className="text-xs font-medium text-slate-600 mb-1 block">{label}{key !== "expiry" && <span className="text-red-500"> *</span>}</label>
                  <input type={type} min={type === "number" ? 0 : undefined} value={form[key] ?? ""}
                    onChange={(event) => {
                      setApiError("");
                      setForm((current) => ({ ...current, [key]: type === "number" ? Number(event.target.value) : event.target.value }));
                    }}
                    className={`w-full border rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 ${errors[key] ? "border-red-300 focus:ring-red-500/20" : "border-slate-200 focus:ring-blue-500/30 focus:border-blue-400"}`} />
                  {errors[key] && <p className="text-xs text-red-500 mt-1">{errors[key]}</p>}
                </div>
              ))}
              <div className="col-span-2">
                <label className="text-xs font-medium text-slate-600 mb-1 block">Danh mục</label>
                <select value={form.category} onChange={(event) => setForm((current) => ({ ...current, category: event.target.value }))}
                  className="w-full border border-slate-200 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500/30 focus:border-blue-400">
                  {CATEGORIES.map((c) => <option key={c}>{c}</option>)}
                </select>
              </div>
              {apiError && <p className="col-span-2 rounded-lg bg-red-50 px-3 py-2 text-xs font-medium text-red-600">{apiError}</p>}
            </div>
            <div className="flex gap-3 mt-5">
              <button onClick={() => setShowModal(false)} disabled={saving} className="flex-1 py-2.5 border border-slate-200 rounded-lg text-sm text-slate-600 hover:bg-slate-50 transition-colors">Hủy</button>
              <button onClick={() => void saveProduct()} disabled={saving} className="flex-1 py-2.5 bg-blue-600 hover:bg-blue-700 disabled:bg-slate-300 text-white rounded-lg text-sm font-semibold transition-colors">
                {saving ? "Đang lưu..." : editing ? "Lưu thay đổi" : "Lưu sản phẩm"}
              </button>
            </div>
          </div>
        </div>
      )}
      {toast && (
        <div className={`fixed right-6 top-20 z-[60] rounded-xl border bg-white px-4 py-3 text-sm font-medium shadow-xl ${toast.isError ? "border-red-200 text-red-600" : "border-emerald-200 text-slate-700"}`}>
          {toast.text}
        </div>
      )}
    </div>
  );
}
