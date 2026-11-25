import { useState, useRef, useEffect } from "react";
import { AuthUser, useAuth } from "../auth/AuthContext";

interface ProfileMenuProps {
  user: AuthUser;
  onLowStock?: () => void;
}

export default function ProfileMenu({ user, onLowStock }: ProfileMenuProps) {
  const { logout, changePassword } = useAuth();
  const [open, setOpen] = useState(false);
  const [showPwModal, setShowPwModal] = useState(false);
  const [currentPw, setCurrentPw] = useState("");
  const [newPw, setNewPw] = useState("");
  const [confirmPw, setConfirmPw] = useState("");
  const [pwError, setPwError] = useState("");
  const [pwSuccess, setPwSuccess] = useState(false);
  const [savingPw, setSavingPw] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handler = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("mousedown", handler);
    return () => document.removeEventListener("mousedown", handler);
  }, []);

  const handleChangePw = async () => {
    setPwError("");
    if (!currentPw) { setPwError("Nhập mật khẩu hiện tại."); return; }
    if (newPw.length < 4) { setPwError("Mật khẩu mới phải ít nhất 4 ký tự."); return; }
    if (newPw !== confirmPw) { setPwError("Mật khẩu xác nhận không khớp."); return; }
    setSavingPw(true);
    const res = await changePassword(currentPw, newPw);
    setSavingPw(false);
    if (!res.ok) {
      setPwError(res.error || "Đổi mật khẩu thất bại.");
      return;
    }
    setPwSuccess(true);
    setTimeout(() => {
      setShowPwModal(false);
      setCurrentPw("");
      setNewPw("");
      setConfirmPw("");
      setPwSuccess(false);
    }, 1500);
  };

  const avatarBg = user.role === "manager" ? "bg-blue-600" : "bg-violet-600";

  return (
    <div ref={ref} className="relative">
      <button
        onClick={() => setOpen((v) => !v)}
        className="flex items-center gap-2.5 px-2.5 py-1.5 rounded-xl hover:bg-slate-100 transition-colors"
      >
        <div className={`w-8 h-8 rounded-full ${avatarBg} flex items-center justify-center text-white text-xs font-bold shrink-0`}>
          {user.avatar}
        </div>
        <div className="text-left hidden sm:block">
          <p className="text-sm font-semibold text-slate-700 leading-tight">{user.name}</p>
          <p className="text-xs text-slate-400">{user.role === "manager" ? "Quản lý" : "Nhân viên"}</p>
        </div>
        <svg className={`w-4 h-4 text-slate-400 transition-transform ${open ? "rotate-180" : ""}`} fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
          <path strokeLinecap="round" strokeLinejoin="round" d="M19 9l-7 7-7-7" />
        </svg>
      </button>

      {open && (
        <div className="absolute right-0 top-full mt-2 w-56 bg-white rounded-xl shadow-xl border border-slate-100 py-1.5 z-50">
          {/* User info */}
          <div className="px-4 py-3 border-b border-slate-100">
            <div className="flex items-center gap-3">
              <div className={`w-10 h-10 rounded-full ${avatarBg} flex items-center justify-center text-white text-sm font-bold shrink-0`}>
                {user.avatar}
              </div>
              <div>
                <p className="text-sm font-semibold text-slate-800">{user.name}</p>
                <p className="text-xs text-slate-400">{user.email}</p>
                <span className={`text-[10px] font-medium px-1.5 py-0.5 rounded-full ${user.role === "manager" ? "bg-blue-50 text-blue-600" : "bg-violet-50 text-violet-600"}`}>
                  {user.role === "manager" ? "Quản lý" : "Nhân viên"}
                </span>
              </div>
            </div>
          </div>

          {/* Menu items */}
          <div className="py-1">
            <button onClick={() => setOpen(false)}
              className="w-full flex items-center gap-3 px-4 py-2 text-sm text-slate-600 hover:bg-slate-50 transition-colors text-left">
              <span>👤</span>
              <span>Thông tin tài khoản</span>
            </button>
            <button onClick={() => { setOpen(false); onLowStock?.(); }}
              className="w-full flex items-center gap-3 px-4 py-2 text-sm text-slate-600 hover:bg-slate-50 transition-colors text-left">
              <span>🔔</span>
              <span>Thông báo tồn kho</span>
            </button>
            <button onClick={() => { setOpen(false); setPwError(""); setShowPwModal(true); }}
              className="w-full flex items-center gap-3 px-4 py-2 text-sm text-slate-600 hover:bg-slate-50 transition-colors text-left">
              <span>🔑</span><span>Đổi mật khẩu</span>
            </button>
          </div>

          <div className="border-t border-slate-100 py-1">
            <button onClick={() => { setOpen(false); void logout(); }}
              className="w-full flex items-center gap-3 px-4 py-2 text-sm text-red-500 hover:bg-red-50 transition-colors text-left">
              <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                <path strokeLinecap="round" strokeLinejoin="round" d="M17 16l4-4m0 0l-4-4m4 4H7m6 4v1a3 3 0 01-3 3H6a3 3 0 01-3-3V7a3 3 0 013-3h4a3 3 0 013 3v1" />
              </svg>
              <span className="font-medium">Đăng xuất</span>
            </button>
          </div>
        </div>
      )}

      {/* Change password modal */}
      {showPwModal && (
        <div className="fixed inset-0 bg-black/40 z-[100] flex items-center justify-center p-4" onClick={() => setShowPwModal(false)}>
          <div className="bg-white rounded-2xl shadow-2xl p-6 w-80" onClick={(e) => e.stopPropagation()}>
            <h2 className="text-base font-bold text-slate-800 mb-4">Đổi mật khẩu</h2>
            {pwSuccess ? (
              <div className="text-center py-4">
                <div className="text-4xl mb-2">✅</div>
                <p className="text-emerald-600 font-semibold text-sm">Đổi mật khẩu thành công!</p>
              </div>
            ) : (
              <>
                {pwError && <div className="bg-red-50 border border-red-200 text-red-600 text-xs rounded-xl px-3 py-2 mb-3">{pwError}</div>}
                <div className="space-y-3">
                  {[
                    ["Mật khẩu hiện tại", currentPw, setCurrentPw],
                    ["Mật khẩu mới", newPw, setNewPw],
                    ["Xác nhận mật khẩu", confirmPw, setConfirmPw],
                  ].map(([label, val, setter]) => (
                    <div key={label as string}>
                      <label className="text-xs font-medium text-slate-600 mb-1 block">{label as string}</label>
                      <input type="password" value={val as string} onChange={(e) => (setter as (v: string) => void)(e.target.value)}
                        className="w-full border border-slate-200 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500/30 focus:border-blue-400" />
                    </div>
                  ))}
                </div>
                <div className="flex gap-3 mt-5">
                  <button onClick={() => setShowPwModal(false)} className="flex-1 py-2.5 border border-slate-200 rounded-lg text-sm text-slate-600 hover:bg-slate-50 transition-colors">Hủy</button>
                  <button onClick={() => void handleChangePw()} disabled={savingPw} className="flex-1 py-2.5 bg-blue-600 hover:bg-blue-700 disabled:bg-blue-400 text-white rounded-lg text-sm font-semibold transition-colors">
                    {savingPw ? "Đang lưu..." : "Xác nhận"}
                  </button>
                </div>
              </>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
