import { useEffect, useState } from "react";
import { apiRequest } from "../api/client";
import { Employee } from "../types";
import { formatDate } from "../utils/format";

function RoleBadge({ role }: { role: "manager" | "staff" }) {
  return role === "manager"
    ? <span className="bg-blue-50 text-blue-600 text-xs px-2.5 py-0.5 rounded-full font-medium">Quản lý</span>
    : <span className="bg-slate-100 text-slate-600 text-xs px-2.5 py-0.5 rounded-full font-medium">Nhân viên</span>;
}

function StatusBadge({ status }: { status: "active" | "inactive" }) {
  return status === "active"
    ? <span className="flex items-center gap-1.5 text-xs font-medium text-emerald-600"><span className="w-1.5 h-1.5 rounded-full bg-emerald-500 inline-block"></span>Đang hoạt động</span>
    : <span className="flex items-center gap-1.5 text-xs font-medium text-slate-400"><span className="w-1.5 h-1.5 rounded-full bg-slate-300 inline-block"></span>Vô hiệu hóa</span>;
}

interface EmployeeFormState extends Omit<Employee, "id"> {
  password: string;
}

const blankEmployee: EmployeeFormState = {
  name: "", username: "", phone: "", role: "staff", status: "active", joinDate: "", email: "", password: "",
};

export default function Employees() {
  const [list, setList] = useState<Employee[]>([]);
  const [search, setSearch] = useState("");
  const [roleFilter, setRoleFilter] = useState<"all" | "manager" | "staff">("all");
  const [statusFilter, setStatusFilter] = useState<"all" | "active" | "inactive">("all");
  const [showModal, setShowModal] = useState(false);
  const [editing, setEditing] = useState<Employee | null>(null);
  const [form, setForm] = useState<EmployeeFormState>(blankEmployee);
  const [formError, setFormError] = useState("");
  const [pwModal, setPwModal] = useState<Employee | null>(null);
  const [newPw, setNewPw] = useState("");
  const [pwError, setPwError] = useState("");

  useEffect(() => {
    void apiRequest<Employee[]>("/api/employees").then(setList);
  }, []);

  const filtered = list.filter((e) => {
    const matchSearch =
      e.name.toLowerCase().includes(search.toLowerCase()) ||
      e.username.toLowerCase().includes(search.toLowerCase()) ||
      e.phone.includes(search);
    const matchRole = roleFilter === "all" || e.role === roleFilter;
    const matchStatus = statusFilter === "all" || e.status === statusFilter;
    return matchSearch && matchRole && matchStatus;
  });

  const openAdd = () => {
    setEditing(null);
    setForm(blankEmployee);
    setFormError("");
    setShowModal(true);
  };

  const openEdit = (e: Employee) => {
    setEditing(e);
    setForm({
      name: e.name,
      username: e.username,
      phone: e.phone,
      role: e.role,
      status: e.status,
      joinDate: e.joinDate,
      email: e.email,
      password: "",
    });
    setFormError("");
    setShowModal(true);
  };

  const saveEmployee = async () => {
    if (!form.name || !form.username) return;
    setFormError("");
    try {
      if (editing) {
        const updated = await apiRequest<Employee>(`/api/employees/${editing.id}`, {
          method: "PUT",
          body: JSON.stringify({
            name: form.name,
            username: form.username,
            phone: form.phone,
            email: form.email,
            role: form.role,
            status: form.status,
          }),
        });
        setList((prev) => prev.map((e) => (e.id === editing.id ? updated : e)));
      } else {
        const created = await apiRequest<Employee>("/api/employees", {
          method: "POST",
          body: JSON.stringify({
            name: form.name,
            username: form.username,
            phone: form.phone,
            email: form.email,
            role: form.role,
            status: form.status,
            password: form.password,
          }),
        });
        setList((prev) => [...prev, created]);
      }
      setShowModal(false);
    } catch (err) {
      setFormError(err instanceof Error ? err.message : "Không thể lưu nhân viên.");
    }
  };

  const toggleStatus = async (id: string) => {
    const updated = await apiRequest<Employee>(`/api/employees/${id}/status`, { method: "PATCH" });
    setList((prev) => prev.map((e) => (e.id === id ? updated : e)));
  };

  const submitPasswordReset = async () => {
    if (!pwModal || newPw.length < 4) return;
    setPwError("");
    try {
      await apiRequest(`/api/employees/${pwModal.id}/password`, {
        method: "POST",
        body: JSON.stringify({ password: newPw }),
      });
      setPwModal(null);
      setNewPw("");
    } catch (err) {
      setPwError(err instanceof Error ? err.message : "Đổi mật khẩu thất bại.");
    }
  };

  return (
    <div className="p-6 space-y-5 max-w-[1200px]">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-xl font-bold text-slate-800">Quản lý nhân viên</h1>
          <p className="text-slate-400 text-sm mt-0.5">{list.filter((e) => e.status === "active").length} nhân viên đang hoạt động</p>
        </div>
        <button onClick={openAdd} className="bg-blue-600 hover:bg-blue-700 text-white text-sm font-medium px-4 py-2 rounded-lg transition-colors flex items-center gap-2">
          <span>+</span> Thêm nhân viên
        </button>
      </div>

      {/* Summary cards */}
      <div className="grid grid-cols-4 gap-4">
        {[
          { label: "Tổng nhân viên", value: list.length, color: "text-slate-800" },
          { label: "Quản lý", value: list.filter((e) => e.role === "manager").length, color: "text-blue-600" },
          { label: "Nhân viên", value: list.filter((e) => e.role === "staff").length, color: "text-violet-600" },
          { label: "Vô hiệu hóa", value: list.filter((e) => e.status === "inactive").length, color: "text-red-500" },
        ].map((s) => (
          <div key={s.label} className="bg-white rounded-xl p-4 border border-slate-100 shadow-sm">
            <p className="text-slate-500 text-xs mb-1">{s.label}</p>
            <p className={`text-2xl font-bold font-mono ${s.color}`}>{s.value}</p>
          </div>
        ))}
      </div>

      {/* Filters */}
      <div className="bg-white rounded-xl border border-slate-100 shadow-sm p-4 flex gap-3 flex-wrap items-center">
        <div className="flex-1 min-w-[200px] relative">
          <span className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 text-sm">⌕</span>
          <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Tìm theo tên, username, SĐT..."
            className="w-full pl-8 pr-3 py-2 border border-slate-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-blue-500/30 focus:border-blue-400" />
        </div>
        <div className="flex gap-2">
          {(["all", "manager", "staff"] as const).map((r) => (
            <button key={r} onClick={() => setRoleFilter(r)}
              className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors ${roleFilter === r ? "bg-blue-600 text-white" : "bg-slate-100 text-slate-600 hover:bg-slate-200"}`}>
              {r === "all" ? "Tất cả" : r === "manager" ? "Quản lý" : "Nhân viên"}
            </button>
          ))}
        </div>
        <div className="flex gap-2">
          {(["all", "active", "inactive"] as const).map((s) => (
            <button key={s} onClick={() => setStatusFilter(s)}
              className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors ${statusFilter === s ? "bg-emerald-600 text-white" : "bg-slate-100 text-slate-600 hover:bg-slate-200"}`}>
              {s === "all" ? "Mọi trạng thái" : s === "active" ? "Hoạt động" : "Vô hiệu"}
            </button>
          ))}
        </div>
      </div>

      {/* Table */}
      <div className="bg-white rounded-xl border border-slate-100 shadow-sm overflow-hidden">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-slate-100 bg-slate-50/60">
              {["Nhân viên", "Username", "Số điện thoại", "Vai trò", "Ngày vào làm", "Trạng thái", "Hành động"].map((h) => (
                <th key={h} className="text-left px-4 py-3 text-slate-500 font-medium text-xs uppercase tracking-wide">{h}</th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-50">
            {filtered.map((e) => (
              <tr key={e.id} className={`hover:bg-slate-50/50 transition-colors ${e.status === "inactive" ? "opacity-60" : ""}`}>
                <td className="px-4 py-3">
                  <div className="flex items-center gap-3">
                    <div className={`w-9 h-9 rounded-full flex items-center justify-center text-xs font-bold text-white ${e.role === "manager" ? "bg-blue-500" : "bg-violet-500"}`}>
                      {e.name.split(" ").map((n) => n[0]).slice(-2).join("")}
                    </div>
                    <div>
                      <p className="font-medium text-slate-800">{e.name}</p>
                      <p className="text-xs text-slate-400">{e.email}</p>
                    </div>
                  </div>
                </td>
                <td className="px-4 py-3 font-mono text-xs text-slate-600">{e.username}</td>
                <td className="px-4 py-3 text-slate-600">{e.phone}</td>
                <td className="px-4 py-3"><RoleBadge role={e.role} /></td>
                <td className="px-4 py-3 text-slate-500 text-xs">{formatDate(e.joinDate)}</td>
                <td className="px-4 py-3"><StatusBadge status={e.status} /></td>
                <td className="px-4 py-3">
                  <div className="flex items-center gap-1">
                    <button onClick={() => openEdit(e)} className="px-2.5 py-1 text-xs text-blue-600 hover:bg-blue-50 rounded-lg transition-colors font-medium">Sửa</button>
                    <button onClick={() => { setPwModal(e); setNewPw(""); setPwError(""); }} className="px-2.5 py-1 text-xs text-slate-600 hover:bg-slate-100 rounded-lg transition-colors font-medium">Đổi MK</button>
                    <button onClick={() => void toggleStatus(e.id)} className={`px-2.5 py-1 text-xs rounded-lg transition-colors font-medium ${e.status === "active" ? "text-red-500 hover:bg-red-50" : "text-emerald-600 hover:bg-emerald-50"}`}>
                      {e.status === "active" ? "Vô hiệu" : "Kích hoạt"}
                    </button>
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        {filtered.length === 0 && <div className="text-center py-10 text-slate-400 text-sm">Không tìm thấy nhân viên nào</div>}
      </div>

      {/* Add/Edit modal */}
      {showModal && (
        <div className="fixed inset-0 bg-black/40 z-50 flex items-center justify-center p-4" onClick={() => setShowModal(false)}>
          <div className="bg-white rounded-2xl shadow-2xl p-6 w-[520px] max-w-full" onClick={(e) => e.stopPropagation()}>
            <h2 className="text-lg font-bold text-slate-800 mb-5">{editing ? "Chỉnh sửa nhân viên" : "Thêm nhân viên mới"}</h2>
            {formError && <div className="bg-red-50 border border-red-200 text-red-600 text-xs rounded-xl px-3 py-2 mb-4">{formError}</div>}
            <div className="grid grid-cols-2 gap-4">
              {([
                ["Họ và tên", "name", "text", 2],
                ["Email", "email", "email", 2],
                ["Username", "username", "text", 1],
                ["Số điện thoại", "phone", "text", 1],
              ] as [string, keyof EmployeeFormState, string, number][]).map(([label, key, type, span]) => (
                <div key={key} className={span === 2 ? "col-span-2" : ""}>
                  <label className="text-xs font-medium text-slate-600 mb-1 block">{label}</label>
                  <input type={type} value={form[key] as string} onChange={(e) => setForm((f) => ({ ...f, [key]: e.target.value }))}
                    className="w-full border border-slate-200 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500/30 focus:border-blue-400" />
                </div>
              ))}
              <div>
                <label className="text-xs font-medium text-slate-600 mb-1 block">Vai trò</label>
                <select value={form.role} onChange={(e) => setForm((f) => ({ ...f, role: e.target.value as "manager" | "staff" }))}
                  className="w-full border border-slate-200 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500/30 focus:border-blue-400">
                  <option value="staff">Nhân viên</option>
                  <option value="manager">Quản lý</option>
                </select>
              </div>
              <div>
                <label className="text-xs font-medium text-slate-600 mb-1 block">Trạng thái</label>
                <select value={form.status} onChange={(e) => setForm((f) => ({ ...f, status: e.target.value as "active" | "inactive" }))}
                  className="w-full border border-slate-200 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500/30 focus:border-blue-400">
                  <option value="active">Đang hoạt động</option>
                  <option value="inactive">Vô hiệu hóa</option>
                </select>
              </div>
              {!editing && (
                <div className="col-span-2">
                  <label className="text-xs font-medium text-slate-600 mb-1 block">Mật khẩu ban đầu (mặc định 123456 nếu bỏ trống)</label>
                  <input type="password" value={form.password} onChange={(e) => setForm((f) => ({ ...f, password: e.target.value }))} placeholder="Nhập mật khẩu..."
                    className="w-full border border-slate-200 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500/30 focus:border-blue-400" />
                </div>
              )}
            </div>
            <div className="flex gap-3 mt-6">
              <button onClick={() => setShowModal(false)} className="flex-1 py-2.5 border border-slate-200 rounded-lg text-sm text-slate-600 hover:bg-slate-50 transition-colors">Hủy</button>
              <button onClick={() => void saveEmployee()} disabled={!form.name || !form.username} className="flex-1 py-2.5 bg-blue-600 hover:bg-blue-700 disabled:bg-slate-200 disabled:text-slate-400 text-white rounded-lg text-sm font-semibold transition-colors">
                {editing ? "Lưu thay đổi" : "Thêm nhân viên"}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Change password modal */}
      {pwModal && (
        <div className="fixed inset-0 bg-black/40 z-50 flex items-center justify-center p-4" onClick={() => setPwModal(null)}>
          <div className="bg-white rounded-2xl shadow-2xl p-6 w-80" onClick={(e) => e.stopPropagation()}>
            <h2 className="text-base font-bold text-slate-800 mb-1">Đổi mật khẩu</h2>
            <p className="text-slate-400 text-sm mb-4">{pwModal.name}</p>
            {pwError && <div className="bg-red-50 border border-red-200 text-red-600 text-xs rounded-xl px-3 py-2 mb-3">{pwError}</div>}
            <div className="space-y-3">
              <div>
                <label className="text-xs font-medium text-slate-600 mb-1 block">Mật khẩu mới</label>
                <input type="password" value={newPw} onChange={(e) => setNewPw(e.target.value)} placeholder="Nhập mật khẩu mới..."
                  className="w-full border border-slate-200 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500/30 focus:border-blue-400" />
              </div>
            </div>
            <div className="flex gap-3 mt-5">
              <button onClick={() => setPwModal(null)} className="flex-1 py-2.5 border border-slate-200 rounded-lg text-sm text-slate-600 hover:bg-slate-50 transition-colors">Hủy</button>
              <button onClick={() => void submitPasswordReset()} disabled={newPw.length < 4} className="flex-1 py-2.5 bg-blue-600 hover:bg-blue-700 disabled:bg-slate-200 disabled:text-slate-400 text-white rounded-lg text-sm font-semibold transition-colors">Xác nhận</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
