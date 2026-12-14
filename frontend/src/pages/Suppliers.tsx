import { useEffect, useState } from "react";
import { apiRequest } from "../api/client";
import { Supplier } from "../types";

type SupplierForm = Omit<Supplier, "id">;
type FormErrors = Partial<Record<"name" | "phone" | "email" | "address", string>>;

const EMPTY_FORM: SupplierForm = {
  name: "",
  phone: "",
  email: "",
  address: "",
  note: "",
  status: "active",
};

function StatusBadge({ status }: { status: Supplier["status"] }) {
  return status === "active" ? (
    <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 px-2.5 py-1 text-xs font-semibold text-emerald-600">
      <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
      Đang hoạt động
    </span>
  ) : (
    <span className="inline-flex items-center gap-1.5 rounded-full bg-slate-100 px-2.5 py-1 text-xs font-semibold text-slate-500">
      <span className="h-1.5 w-1.5 rounded-full bg-slate-400" />
      Ngừng hợp tác
    </span>
  );
}

export default function Suppliers() {
  const [suppliers, setSuppliers] = useState<Supplier[]>([]);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<"all" | Supplier["status"]>("all");
  const [showModal, setShowModal] = useState(false);
  const [editing, setEditing] = useState<Supplier | null>(null);
  const [deleting, setDeleting] = useState<Supplier | null>(null);
  const [form, setForm] = useState<SupplierForm>(EMPTY_FORM);
  const [errors, setErrors] = useState<FormErrors>({});
  const [apiError, setApiError] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [toast, setToast] = useState<{ text: string; isError?: boolean } | null>(null);

  const loadSuppliers = async () => {
    const data = await apiRequest<Supplier[]>("/api/suppliers");
    setSuppliers(data);
  };

  useEffect(() => {
    void loadSuppliers();
  }, []);

  const activeCount = suppliers.filter((supplier) => supplier.status === "active").length;
  const nextId = `NCC${String(Math.max(0, ...suppliers.map((supplier) => Number(supplier.id.replace(/\D/g, "")) || 0)) + 1).padStart(3, "0")}`;
  const query = search.trim().toLowerCase();
  const filtered = suppliers.filter((supplier) => {
    const matchesSearch = !query || supplier.name.toLowerCase().includes(query) || supplier.phone.includes(query);
    const matchesStatus = statusFilter === "all" || supplier.status === statusFilter;
    return matchesSearch && matchesStatus;
  });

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

  const openEdit = (supplier: Supplier) => {
    setEditing(supplier);
    setForm({
      name: supplier.name,
      phone: supplier.phone,
      email: supplier.email,
      address: supplier.address,
      note: supplier.note ?? "",
      status: supplier.status,
    });
    setErrors({});
    setApiError("");
    setShowModal(true);
  };

  const closeModal = () => {
    setShowModal(false);
    setEditing(null);
    setErrors({});
    setApiError("");
  };

  const updateForm = <K extends keyof SupplierForm>(key: K, value: SupplierForm[K]) => {
    setForm((current) => ({ ...current, [key]: value }));
    if (key in errors) setErrors((current) => ({ ...current, [key]: undefined }));
    setApiError("");
  };

  const validate = () => {
    const nextErrors: FormErrors = {};
    if (!form.name.trim()) nextErrors.name = "Vui lòng nhập tên nhà cung cấp.";
    else if (suppliers.some((supplier) => supplier.name.toLowerCase() === form.name.trim().toLowerCase() && supplier.id !== editing?.id)) {
      nextErrors.name = "Tên nhà cung cấp đã tồn tại.";
    }
    const cleanPhone = form.phone.replace(/\s/g, "");
    if (!cleanPhone) {
      nextErrors.phone = "Vui lòng nhập số điện thoại.";
    } else if (!/^0\d{9,10}$/.test(cleanPhone)) {
      nextErrors.phone = "Số điện thoại phải bắt đầu bằng 0 và có 10–11 chữ số.";
    } else if (suppliers.some((supplier) => supplier.phone === cleanPhone && supplier.id !== editing?.id)) {
      nextErrors.phone = "Số điện thoại đã được sử dụng.";
    }
    if (form.email.trim() && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.email.trim())) {
      nextErrors.email = "Email không đúng định dạng.";
    }
    if (!form.address.trim()) nextErrors.address = "Vui lòng nhập địa chỉ.";
    setErrors(nextErrors);
    return Object.keys(nextErrors).length === 0;
  };

  const saveSupplier = async () => {
    if (!validate()) return;
    setSubmitting(true);
    setApiError("");
    const payload = {
      name: form.name.trim(),
      phone: form.phone.replace(/\s/g, ""),
      email: form.email.trim(),
      address: form.address.trim(),
      note: form.note?.trim() ?? "",
      status: form.status,
    };
    try {
      if (editing) {
        await apiRequest<Supplier>(`/api/suppliers/${editing.id}`, {
          method: "PUT",
          body: JSON.stringify(payload),
        });
        notify("Cập nhật nhà cung cấp thành công");
      } else {
        await apiRequest<Supplier>("/api/suppliers", {
          method: "POST",
          body: JSON.stringify(payload),
        });
        notify("Thêm nhà cung cấp thành công");
      }
      await loadSuppliers();
      closeModal();
    } catch (err) {
      setApiError(err instanceof Error ? err.message : "Không thể lưu thông tin nhà cung cấp.");
    } finally {
      setSubmitting(false);
    }
  };

  const deleteSupplier = async () => {
    if (!deleting) return;
    setSubmitting(true);
    try {
      await apiRequest(`/api/suppliers/${deleting.id}`, { method: "DELETE" });
      await loadSuppliers();
      setDeleting(null);
      notify("Đã xóa nhà cung cấp");
    } catch (err) {
      setDeleting(null);
      notify(err instanceof Error ? err.message : "Không thể xóa nhà cung cấp.", true);
    } finally {
      setSubmitting(false);
    }
  };

  const inputClass = (hasError: boolean) =>
    `w-full rounded-lg border px-3 py-2 text-sm text-slate-700 outline-none transition-colors focus:ring-2 ${
      hasError
        ? "border-red-300 focus:border-red-400 focus:ring-red-500/20"
        : "border-slate-200 focus:border-blue-400 focus:ring-blue-500/20"
    }`;

  return (
    <div className="max-w-[1400px] space-y-5 p-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-xl font-bold text-slate-800">Quản lý nhà cung cấp</h1>
          <p className="mt-0.5 text-sm text-slate-400">Quản lý đối tác cung ứng hàng hóa cho siêu thị</p>
        </div>
        <button onClick={openAdd} className="flex items-center gap-2 rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-blue-700">
          <span className="text-base leading-none">+</span>
          Thêm nhà cung cấp
        </button>
      </div>

      <div className="grid grid-cols-3 gap-4">
        {[
          { label: "Tổng nhà cung cấp", value: suppliers.length, color: "text-slate-800", border: "border-slate-100" },
          { label: "Đang hoạt động", value: activeCount, color: "text-emerald-600", border: "border-emerald-100" },
          { label: "Ngừng hợp tác", value: suppliers.length - activeCount, color: "text-red-500", border: "border-red-100" },
        ].map((item) => (
          <div key={item.label} className={`rounded-xl border bg-white p-4 shadow-sm ${item.border}`}>
            <p className="mb-1 text-xs text-slate-500">{item.label}</p>
            <p className={`font-mono text-2xl font-bold ${item.color}`}>{item.value}</p>
          </div>
        ))}
      </div>

      <div className="flex flex-wrap items-center gap-3 rounded-xl border border-slate-100 bg-white p-4 shadow-sm">
        <div className="relative min-w-[280px] flex-1">
          <svg className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
            <circle cx="11" cy="11" r="8" />
            <path d="m21 21-4.35-4.35" />
          </svg>
          <input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Tìm theo tên nhà cung cấp hoặc số điện thoại..."
            className="w-full rounded-lg border border-slate-200 py-2 pl-9 pr-3 text-sm outline-none focus:border-blue-400 focus:ring-2 focus:ring-blue-500/20" />
        </div>
        <select value={statusFilter} onChange={(event) => setStatusFilter(event.target.value as typeof statusFilter)}
          className="min-w-44 rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-600 outline-none focus:border-blue-400 focus:ring-2 focus:ring-blue-500/20">
          <option value="all">Tất cả trạng thái</option>
          <option value="active">Đang hoạt động</option>
          <option value="inactive">Ngừng hợp tác</option>
        </select>
      </div>

      <div className="overflow-hidden rounded-xl border border-slate-100 bg-white shadow-sm">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[1120px] text-sm">
            <thead>
              <tr className="border-b border-slate-100 bg-slate-50/60">
                {["STT", "Mã nhà cung cấp", "Tên nhà cung cấp", "Số điện thoại", "Email", "Địa chỉ", "Trạng thái", "Hành động"].map((heading) => (
                  <th key={heading} className="whitespace-nowrap px-4 py-3 text-left text-xs font-medium uppercase tracking-wide text-slate-500">{heading}</th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-50">
              {filtered.map((supplier, index) => (
                <tr key={supplier.id} className="transition-colors hover:bg-slate-50/60">
                  <td className="px-4 py-3 font-mono text-xs text-slate-400">{index + 1}</td>
                  <td className="px-4 py-3 font-mono text-xs font-bold text-blue-600">{supplier.id}</td>
                  <td className="px-4 py-3">
                    <p className="font-semibold text-slate-700">{supplier.name}</p>
                    {supplier.note && <p className="mt-0.5 max-w-[180px] truncate text-xs text-slate-400">{supplier.note}</p>}
                  </td>
                  <td className="whitespace-nowrap px-4 py-3 font-mono text-xs text-slate-600">{supplier.phone || "—"}</td>
                  <td className="px-4 py-3 text-slate-600">{supplier.email || "—"}</td>
                  <td className="max-w-[240px] px-4 py-3 text-slate-500"><p className="line-clamp-2">{supplier.address || "—"}</p></td>
                  <td className="whitespace-nowrap px-4 py-3"><StatusBadge status={supplier.status} /></td>
                  <td className="px-4 py-3">
                    <div className="flex items-center gap-1">
                      <button onClick={() => openEdit(supplier)} className="rounded-lg px-2.5 py-1 text-xs font-medium text-blue-600 transition-colors hover:bg-blue-50">Sửa</button>
                      <button onClick={() => setDeleting(supplier)} className="rounded-lg px-2.5 py-1 text-xs font-medium text-red-500 transition-colors hover:bg-red-50">Xóa</button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {filtered.length === 0 && (
          <div className="py-12 text-center">
            <p className="text-sm font-medium text-slate-500">Không tìm thấy nhà cung cấp</p>
            <p className="mt-1 text-xs text-slate-400">Thử thay đổi từ khóa hoặc bộ lọc trạng thái.</p>
          </div>
        )}
      </div>

      {showModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/45 p-4" onMouseDown={closeModal}>
          <div className="max-h-[92vh] w-[600px] max-w-full overflow-y-auto rounded-2xl bg-white shadow-2xl" onMouseDown={(event) => event.stopPropagation()}>
            <div className="flex items-start justify-between border-b border-slate-100 px-6 py-5">
              <div>
                <h2 className="text-lg font-bold text-slate-800">{editing ? "Chỉnh sửa nhà cung cấp" : "Thêm nhà cung cấp"}</h2>
                <p className="mt-0.5 text-xs text-slate-400">{editing ? "Cập nhật thông tin đối tác cung ứng" : "Nhập thông tin đối tác cung ứng mới"}</p>
              </div>
              <button onClick={closeModal} aria-label="Đóng" className="rounded-lg p-1.5 text-slate-400 transition-colors hover:bg-slate-100 hover:text-slate-600">
                <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}><path d="M6 18 18 6M6 6l12 12" /></svg>
              </button>
            </div>

            <div className="grid grid-cols-2 gap-4 px-6 py-5">
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-600">Mã nhà cung cấp</label>
                <input value={editing?.id ?? nextId} disabled className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 font-mono text-sm font-semibold text-slate-500" />
                <p className="mt-1 text-[11px] text-slate-400">Mã được hệ thống tự động tạo</p>
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-600">Trạng thái</label>
                <select value={form.status} onChange={(event) => updateForm("status", event.target.value as Supplier["status"])} className={inputClass(false)}>
                  <option value="active">Đang hoạt động</option>
                  <option value="inactive">Ngừng hợp tác</option>
                </select>
              </div>
              <div className="col-span-2">
                <label className="mb-1 block text-xs font-medium text-slate-600">Tên nhà cung cấp <span className="text-red-500">*</span></label>
                <input value={form.name} onChange={(event) => updateForm("name", event.target.value)} placeholder="VD: Công ty TNHH Thực phẩm An Phát" className={inputClass(Boolean(errors.name))} />
                {errors.name && <p className="mt-1 text-xs text-red-500">{errors.name}</p>}
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-600">Số điện thoại <span className="text-red-500">*</span></label>
                <input value={form.phone} onChange={(event) => updateForm("phone", event.target.value)} placeholder="0901234567" className={inputClass(Boolean(errors.phone))} />
                {errors.phone && <p className="mt-1 text-xs text-red-500">{errors.phone}</p>}
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-600">Email</label>
                <input type="email" value={form.email} onChange={(event) => updateForm("email", event.target.value)} placeholder="kinhdoanh@congty.vn" className={inputClass(Boolean(errors.email))} />
                {errors.email && <p className="mt-1 text-xs text-red-500">{errors.email}</p>}
              </div>
              <div className="col-span-2">
                <label className="mb-1 block text-xs font-medium text-slate-600">Địa chỉ <span className="text-red-500">*</span></label>
                <input value={form.address} onChange={(event) => updateForm("address", event.target.value)} placeholder="Số nhà, đường, phường/xã, tỉnh/thành phố" className={inputClass(Boolean(errors.address))} />
                {errors.address && <p className="mt-1 text-xs text-red-500">{errors.address}</p>}
              </div>
              <div className="col-span-2">
                <label className="mb-1 block text-xs font-medium text-slate-600">Ghi chú</label>
                <textarea value={form.note} onChange={(event) => updateForm("note", event.target.value)} rows={3} placeholder="Chính sách giao hàng, điều khoản thanh toán..."
                  className={`${inputClass(false)} resize-none`} />
              </div>
              {apiError && <p className="col-span-2 rounded-lg bg-red-50 px-3 py-2 text-xs font-medium text-red-600">{apiError}</p>}
            </div>

            <div className="flex justify-end gap-3 border-t border-slate-100 bg-slate-50/60 px-6 py-4">
              <button onClick={closeModal} disabled={submitting} className="rounded-lg border border-slate-200 bg-white px-5 py-2.5 text-sm font-medium text-slate-600 transition-colors hover:bg-slate-50">Hủy</button>
              <button onClick={saveSupplier} disabled={submitting} className="rounded-lg bg-blue-600 px-5 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-blue-700 disabled:bg-slate-300">
                {submitting ? "Đang lưu..." : editing ? "Lưu thay đổi" : "Lưu thông tin"}
              </button>
            </div>
          </div>
        </div>
      )}

      {deleting && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/45 p-4" onMouseDown={() => setDeleting(null)}>
          <div className="w-[420px] max-w-full rounded-2xl bg-white p-6 shadow-2xl" onMouseDown={(event) => event.stopPropagation()}>
            <div className="mb-4 flex h-11 w-11 items-center justify-center rounded-xl bg-red-50 text-red-500">
              <svg className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.8}><path strokeLinecap="round" strokeLinejoin="round" d="M12 9v3.5m0 3h.01M10.3 4.4 2.7 17.6A1.6 1.6 0 0 0 4.1 20h15.8a1.6 1.6 0 0 0 1.4-2.4L13.7 4.4a2 2 0 0 0-3.4 0Z" /></svg>
            </div>
            <h2 className="text-base font-bold text-slate-800">Xóa nhà cung cấp?</h2>
            <p className="mt-2 text-sm leading-6 text-slate-500">Bạn sắp xóa <span className="font-semibold text-slate-700">{deleting.name}</span>. Thao tác này không thể hoàn tác.</p>
            <div className="mt-6 flex justify-end gap-3">
              <button onClick={() => setDeleting(null)} disabled={submitting} className="rounded-lg border border-slate-200 px-4 py-2 text-sm font-medium text-slate-600 hover:bg-slate-50">Hủy</button>
              <button onClick={deleteSupplier} disabled={submitting} className="rounded-lg bg-red-500 px-4 py-2 text-sm font-semibold text-white hover:bg-red-600 disabled:bg-slate-300">
                {submitting ? "Đang xóa..." : "Xóa nhà cung cấp"}
              </button>
            </div>
          </div>
        </div>
      )}

      {toast && (
        <div className={`fixed right-6 top-20 z-[60] flex items-center gap-3 rounded-xl border bg-white px-4 py-3 shadow-xl ${toast.isError ? "border-red-200" : "border-emerald-200"}`}>
          <span className={`flex h-6 w-6 items-center justify-center rounded-full ${toast.isError ? "bg-red-100 text-red-600" : "bg-emerald-100 text-emerald-600"}`}>
            <svg className="h-3.5 w-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.5}><path strokeLinecap="round" strokeLinejoin="round" d="m5 12 4 4L19 6" /></svg>
          </span>
          <p className="text-sm font-medium text-slate-700">{toast.text}</p>
        </div>
      )}
    </div>
  );
}
