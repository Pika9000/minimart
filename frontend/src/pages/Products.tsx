import { useEffect, useState } from "react";
import { apiRequest } from "../api/client";
import { AuthUser, CATEGORIES, Product, fmt, localIsoDate } from "../types";

interface ProductFormState {
  name: string;
  sku: string;
  barcode: string;
  unit: string;
  buyPrice: string;
  sellPrice: string;
  stock: string;
  minStock: string;
  expiry: string;
  category: string;
}

const emptyForm: ProductFormState = {
  name: "",
  sku: "",
  barcode: "",
  unit: "cái",
  buyPrice: "",
  sellPrice: "",
  stock: "0",
  minStock: "10",
  expiry: "",
  category: CATEGORIES[0],
};

export default function Products({ user }: { user: AuthUser }) {
  const isManager = user.role === "manager";
  const [search, setSearch] = useState("");
  const [catFilter, setCatFilter] = useState("Tất cả");
  const [showModal, setShowModal] = useState(false);
  const [editing, setEditing] = useState<Product | null>(null);
  const [form, setForm] = useState<ProductFormState>(emptyForm);
  const [formError, setFormError] = useState("");
  const [saving, setSaving] = useState(false);
  const [list, setList] = useState<Product[]>([]);
  const [stockFilter, setStockFilter] = useState<"all" | "low" | "out">("all");

  useEffect(() => {
    void apiRequest<Product[]>("/api/products").then(setList);
  }, []);

  const cats = ["Tất cả", ...CATEGORIES];
  const nearExpiryThreshold = localIsoDate(45);

  const filtered = list.filter((p) => {
    const q = search.toLowerCase();
    const matchSearch =
      p.name.toLowerCase().includes(q) ||
      p.sku.toLowerCase().includes(q) ||
      p.barcode.toLowerCase().includes(q);
    const matchCat = catFilter === "Tất cả" || p.category === catFilter;
    const matchStock =
      stockFilter === "all"
        ? true
        : stockFilter === "out"
        ? p.stock === 0
        : p.stock > 0 && p.stock <= p.minStock;
    return matchSearch && matchCat && matchStock;
  });

  const outOfStock = list.filter((p) => p.stock === 0).length;
  const lowStock = list.filter((p) => p.stock > 0 && p.stock <= p.minStock).length;

  const openAdd = () => {
    setEditing(null);
    setForm(emptyForm);
    setFormError("");
    setShowModal(true);
  };

  const openEdit = (p: Product) => {
    setEditing(p);
    setForm({
      name: p.name,
      sku: p.sku,
      barcode: p.barcode,
      unit: p.unit,
      buyPrice: String(p.buyPrice),
      sellPrice: String(p.sellPrice),
      stock: String(p.stock),
      minStock: String(p.minStock),
      expiry: p.expiry ?? "",
      category: p.category,
    });
    setFormError("");
    setShowModal(true);
  };

  const saveProduct = async () => {
    setFormError("");
    setSaving(true);
    const payload = {
      name: form.name.trim(),
      sku: form.sku.trim(),
      barcode: form.barcode.trim(),
      unit: form.unit.trim() || "cái",
      buyPrice: Number(form.buyPrice),
      sellPrice: Number(form.sellPrice),
      stock: Number(form.stock),
      minStock: Number(form.minStock),
      expiry: form.expiry || "",
      category: form.category,
    };
    try {
      if (editing) {
        const updated = await apiRequest<Product>(`/api/products/${editing.id}`, {
          method: "PUT",
          body: JSON.stringify(payload),
        });
        setList((prev) => prev.map((x) => (x.id === editing.id ? updated : x)));
      } else {
        const created = await apiRequest<Product>("/api/products", {
          method: "POST",
          body: JSON.stringify(payload),
        });
        setList((prev) => [...prev, created]);
      }
      setShowModal(false);
    } catch (err) {
      setFormError(err instanceof Error ? err.message : "Không thể lưu sản phẩm.");
    } finally {
      setSaving(false);
    }
  };

  const removeProduct = async (id: string) => {
    try {
      await apiRequest(`/api/products/${id}`, { method: "DELETE" });
      setList((prev) => prev.filter((x) => x.id !== id));
    } catch {
      // Ignore delete error if unauthorized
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
                const isExpiring = Boolean(p.expiry && p.expiry <= nearExpiryThreshold);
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
                    <td className="px-4 py-3 font-mono text-xs text-slate-500">{p.expiry || "—"}</td>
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
                          <button onClick={() => void removeProduct(p.id)} className="text-xs text-red-400 hover:bg-red-50 px-2 py-1 rounded-lg transition-colors font-medium">Xóa</button>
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
            {formError && <div className="bg-red-50 border border-red-200 text-red-600 text-xs rounded-xl px-3 py-2 mb-3">{formError}</div>}
            <div className="grid grid-cols-2 gap-3">
              {([
                ["Tên sản phẩm", "name", "text", 2],
                ["Mã SKU", "sku", "text", 1],
                ["Đơn vị", "unit", "text", 1],
                ["Giá nhập (₫)", "buyPrice", "number", 1],
                ["Giá bán (₫)", "sellPrice", "number", 1],
                ["Tồn kho", "stock", "number", 1],
                ["Tồn tối thiểu", "minStock", "number", 1],
                ["Barcode", "barcode", "text", 1],
                ["Hạn sử dụng", "expiry", "date", 1],
              ] as [string, keyof ProductFormState, string, number][]).map(([label, key, type, span]) => (
                <div key={key} className={span === 2 ? "col-span-2" : ""}>
                  <label className="text-xs font-medium text-slate-600 mb-1 block">{label}</label>
                  <input
                    type={type}
                    value={form[key]}
                    onChange={(e) => setForm((f) => ({ ...f, [key]: e.target.value }))}
                    className="w-full border border-slate-200 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500/30 focus:border-blue-400"
                  />
                </div>
              ))}
              <div className="col-span-2">
                <label className="text-xs font-medium text-slate-600 mb-1 block">Danh mục</label>
                <select
                  value={form.category}
                  onChange={(e) => setForm((f) => ({ ...f, category: e.target.value }))}
                  className="w-full border border-slate-200 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500/30 focus:border-blue-400"
                >
                  {CATEGORIES.map((c) => <option key={c}>{c}</option>)}
                </select>
              </div>
            </div>
            <div className="flex gap-3 mt-5">
              <button onClick={() => setShowModal(false)} className="flex-1 py-2.5 border border-slate-200 rounded-lg text-sm text-slate-600 hover:bg-slate-50 transition-colors">Hủy</button>
              <button onClick={() => void saveProduct()} disabled={saving} className="flex-1 py-2.5 bg-blue-600 hover:bg-blue-700 disabled:bg-blue-400 text-white rounded-lg text-sm font-semibold transition-colors">
                {saving ? "Đang lưu..." : editing ? "Lưu thay đổi" : "Lưu sản phẩm"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
