import { useEffect, useMemo, useState } from "react";
import { Area, AreaChart, Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { apiRequest } from "../api/client";
import { AuthUser, fmt, fmtShort, Product, ReportsData } from "../types";
import { addDays, formatDate, getTodayIso, toDateValue } from "../utils/format";

type ReportType = "overview" | "revenue" | "sales" | "imports" | "inventory" | "top" | "low";
type QuickRange =
  | "today" | "yesterday" | "last7" | "last30"
  | "thisWeek" | "lastWeek" | "thisMonth" | "lastMonth"
  | "thisQuarter" | "lastQuarter" | "thisYear" | "lastYear" | "custom";

const REPORT_LABELS: Record<ReportType, string> = {
  overview: "Tổng quan",
  revenue: "Doanh thu",
  sales: "Bán hàng",
  imports: "Nhập hàng",
  inventory: "Tồn kho",
  top: "Sản phẩm bán chạy",
  low: "Hàng hóa sắp hết",
};

const QUICK_RANGE_LABELS: Record<QuickRange, string> = {
  today: "Hôm nay",
  yesterday: "Hôm qua",
  last7: "7 ngày qua",
  last30: "30 ngày qua",
  thisWeek: "Tuần này",
  lastWeek: "Tuần trước",
  thisMonth: "Tháng này",
  lastMonth: "Tháng trước",
  thisQuarter: "Quý này",
  lastQuarter: "Quý trước",
  thisYear: "Năm nay",
  lastYear: "Năm trước",
  custom: "Tùy chỉnh",
};

function getRange(type: Exclude<QuickRange, "custom">, reference: Date) {
  const today = new Date(reference.getFullYear(), reference.getMonth(), reference.getDate());
  const todayValue = toDateValue(today);
  let from = todayValue;
  let to = todayValue;
  if (type === "yesterday") {
    from = addDays(todayValue, -1);
    to = from;
  } else if (type === "last7") {
    from = addDays(todayValue, -6);
  } else if (type === "last30") {
    from = addDays(todayValue, -29);
  } else if (type === "thisWeek") {
    const mondayOffset = (today.getDay() + 6) % 7;
    from = addDays(todayValue, -mondayOffset);
  } else if (type === "lastWeek") {
    const mondayOffset = (today.getDay() + 6) % 7;
    to = addDays(todayValue, -mondayOffset - 1);
    from = addDays(to, -6);
  } else if (type === "thisMonth") {
    from = toDateValue(new Date(today.getFullYear(), today.getMonth(), 1));
  } else if (type === "lastMonth") {
    from = toDateValue(new Date(today.getFullYear(), today.getMonth() - 1, 1));
    to = toDateValue(new Date(today.getFullYear(), today.getMonth(), 0));
  } else if (type === "thisQuarter") {
    from = toDateValue(new Date(today.getFullYear(), Math.floor(today.getMonth() / 3) * 3, 1));
  } else if (type === "lastQuarter") {
    const currentQuarterStart = Math.floor(today.getMonth() / 3) * 3;
    from = toDateValue(new Date(today.getFullYear(), currentQuarterStart - 3, 1));
    to = toDateValue(new Date(today.getFullYear(), currentQuarterStart, 0));
  } else if (type === "thisYear") {
    from = toDateValue(new Date(today.getFullYear(), 0, 1));
  } else if (type === "lastYear") {
    from = toDateValue(new Date(today.getFullYear() - 1, 0, 1));
    to = toDateValue(new Date(today.getFullYear() - 1, 11, 31));
  }
  return { from, to };
}

export default function Reports({ user }: { user: AuthUser }) {
  const [data, setData] = useState<ReportsData | null>(null);
  const todayIso = getTodayIso();
  const referenceDate = new Date(`${todayIso}T00:00:00`);
  const initialRange = getRange("thisMonth", referenceDate);
  const [reportType, setReportType] = useState<ReportType>("overview");
  const [quickRange, setQuickRange] = useState<QuickRange>("thisMonth");
  const [fromDate, setFromDate] = useState(initialRange.from);
  const [toDate, setToDate] = useState(initialRange.to);

  useEffect(() => {
    if (user.role !== "manager") return;
    void apiRequest<ReportsData>("/api/reports").then(setData);
  }, [user.role]);

  const products = data?.products ?? [];
  const saleOrders = data?.saleOrders ?? [];
  const stockInReceipts = data?.stockInReceipts ?? [];

  const hasFutureDate = Boolean((fromDate && fromDate > todayIso) || (toDate && toDate > todayIso));
  const invalidRange = Boolean(fromDate && toDate && fromDate > toDate) || hasFutureDate;
  const dateError = hasFutureDate ? "Không thể chọn ngày trong tương lai." : "Ngày bắt đầu phải trước hoặc bằng ngày kết thúc.";
  const inRange = (d: string) => !invalidRange && (!fromDate || d >= fromDate) && (!toDate || d <= toDate);

  const filteredSales = saleOrders.filter((order) => inRange(order.date));
  const filteredImports = stockInReceipts.filter((receipt) => receipt.status === "completed" && inRange(receipt.date));

  const dailyData = useMemo(() => {
    const byDate = new Map<string, { date: string; revenue: number; cost: number; orders: number; imports: number }>();
    filteredSales.forEach((order) => {
      const current = byDate.get(order.date) ?? { date: order.date, revenue: 0, cost: 0, orders: 0, imports: 0 };
      current.revenue += order.total;
      current.orders += 1;
      current.cost += order.items.reduce(
        (sum, item) => sum + item.qty * (products.find((product) => product.id === item.productId)?.buyPrice ?? 0),
        0,
      );
      byDate.set(order.date, current);
    });
    filteredImports.forEach((receipt) => {
      const current = byDate.get(receipt.date) ?? { date: receipt.date, revenue: 0, cost: 0, orders: 0, imports: 0 };
      current.imports += receipt.total;
      byDate.set(receipt.date, current);
    });
    return [...byDate.values()]
      .sort((a, b) => a.date.localeCompare(b.date))
      .map((item) => ({ ...item, profit: item.revenue - item.cost }));
  }, [filteredSales, filteredImports, products]);

  const productSales = useMemo(
    () =>
      products
        .map((product) => {
          const sold = filteredSales.reduce(
            (sum, order) => sum + order.items.filter((item) => item.productId === product.id).reduce((itemSum, item) => itemSum + item.qty, 0),
            0,
          );
          const revenue = filteredSales.reduce(
            (sum, order) =>
              sum + order.items.filter((item) => item.productId === product.id).reduce((itemSum, item) => itemSum + item.qty * item.price, 0),
            0,
          );
          return { ...product, sold, revenue, profit: revenue - sold * product.buyPrice };
        })
        .sort((a, b) => b.sold - a.sold),
    [products, filteredSales],
  );

  if (user.role !== "manager") {
    return <div className="flex h-full items-center justify-center text-sm text-slate-500">Bạn không có quyền xem báo cáo.</div>;
  }

  if (!data) {
    return <div className="p-6 text-sm text-slate-400">Đang tải dữ liệu báo cáo...</div>;
  }

  const totalRevenue = filteredSales.reduce((sum, order) => sum + order.total, 0);
  const totalCost = filteredSales.reduce(
    (sum, order) => sum + order.items.reduce((itemSum, item) => itemSum + item.qty * (products.find((product) => product.id === item.productId)?.buyPrice ?? 0), 0),
    0,
  );
  const totalImports = filteredImports.reduce((sum, receipt) => sum + receipt.total, 0);
  const inventoryValue = products.reduce((sum, product) => sum + product.stock * product.buyPrice, 0);
  const lowStock = products.filter((product) => product.stock <= product.minStock);

  const exportCsv = () => {
    let rows: (string | number)[][] = [];
    if (reportType === "imports") {
      rows = [["Mã phiếu", "Đơn đặt hàng", "Ngày", "Nhà cung cấp", "Giá trị"], ...filteredImports.map((receipt) => [receipt.id, receipt.purchaseOrderId ?? "", receipt.date, receipt.supplier, receipt.total])];
    } else if (reportType === "inventory" || reportType === "low") {
      const source = reportType === "low" ? lowStock : products;
      rows = [["SKU", "Sản phẩm", "Danh mục", "Tồn kho", "Tồn tối thiểu", "Giá trị tồn"], ...source.map((product) => [product.sku, product.name, product.category, product.stock, product.minStock, product.stock * product.buyPrice])];
    } else if (reportType === "top") {
      rows = [["SKU", "Sản phẩm", "Đã bán", "Doanh thu", "Lợi nhuận"], ...productSales.map((product) => [product.sku, product.name, product.sold, product.revenue, product.profit])];
    } else if (reportType === "sales") {
      rows = [["Mã hóa đơn", "Ngày", "Thu ngân", "Khách hàng", "Số mặt hàng", "Tổng tiền"], ...filteredSales.map((order) => [order.id, order.date, order.cashier, order.customerName ?? "", order.items.length, order.total])];
    } else {
      rows = [["Ngày", "Số đơn", "Doanh thu", "Chi phí", "Lợi nhuận"], ...dailyData.map((item) => [item.date, item.orders, item.revenue, item.cost, item.profit])];
    }
    const content = "\uFEFF" + rows.map((row) => row.map((cell) => `"${String(cell).replace(/"/g, '""')}"`).join(",")).join("\n");
    const url = URL.createObjectURL(new Blob([content], { type: "text/csv;charset=utf-8" }));
    const link = document.createElement("a");
    link.href = url;
    link.download = `bao-cao-${reportType}.csv`;
    link.click();
    URL.revokeObjectURL(url);
  };

  const showSalesChart = ["overview", "revenue", "sales"].includes(reportType);
  const showImportChart = reportType === "imports";
  const tableProducts: Array<Product & { sold?: number; revenue?: number }> =
    reportType === "low" ? lowStock : reportType === "top" ? productSales : products;

  const isEmptyForSelectedPeriod =
    (reportType === "imports" && filteredImports.length === 0) ||
    (reportType === "sales" && filteredSales.length === 0) ||
    ((reportType === "overview" || reportType === "revenue") && dailyData.length === 0) ||
    (reportType === "top" && filteredSales.length === 0) ||
    (reportType === "inventory" && products.length === 0) ||
    (reportType === "low" && lowStock.length === 0);

  const changeQuickRange = (value: QuickRange) => {
    setQuickRange(value);
    if (value === "custom") return;
    const range = getRange(value, referenceDate);
    setFromDate(range.from);
    setToDate(range.to);
  };

  return (
    <div className="max-w-[1400px] space-y-5 p-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-xl font-bold text-slate-800">Báo cáo & Thống kê</h1>
          <p className="mt-0.5 text-sm text-slate-400">Số liệu tổng hợp trực tiếp từ bán hàng, nhập hàng và tồn kho</p>
        </div>
        <button onClick={exportCsv} className="flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-4 py-2 text-sm font-medium text-slate-600 hover:bg-slate-50">
          <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}><path strokeLinecap="round" strokeLinejoin="round" d="M12 3v12m0 0 4-4m-4 4-4-4M5 21h14" /></svg>
          Xuất báo cáo
        </button>
      </div>

      <div className="rounded-xl border border-slate-100 bg-white p-4 shadow-sm">
        <div className="flex flex-wrap items-end gap-3">
          <div className="min-w-52 flex-1">
            <label className="mb-1 block text-xs font-medium text-slate-500">Loại báo cáo</label>
            <select value={reportType} onChange={(event) => setReportType(event.target.value as ReportType)}
              className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-700 outline-none focus:border-blue-400 focus:ring-2 focus:ring-blue-500/20">
              {(Object.keys(REPORT_LABELS) as ReportType[]).map((type) => <option key={type} value={type}>{REPORT_LABELS[type]}</option>)}
            </select>
          </div>
          <div className="min-w-44">
            <label className="mb-1 block text-xs font-medium text-slate-500">Thời gian</label>
            <select value={quickRange} onChange={(event) => changeQuickRange(event.target.value as QuickRange)}
              className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm font-medium text-slate-700 outline-none focus:border-blue-400 focus:ring-2 focus:ring-blue-500/20">
              {(Object.keys(QUICK_RANGE_LABELS) as QuickRange[]).map((range) => <option key={range} value={range}>{QUICK_RANGE_LABELS[range]}</option>)}
            </select>
          </div>
          <div className="min-w-40">
            <label className="mb-1 block text-xs font-medium text-slate-500">Từ ngày</label>
            <input type="date" value={fromDate} max={toDate && toDate < todayIso ? toDate : todayIso} disabled={quickRange !== "custom"} onChange={(event) => setFromDate(event.target.value)}
              className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm outline-none focus:border-blue-400 disabled:cursor-not-allowed disabled:bg-slate-50 disabled:text-slate-500" />
          </div>
          <div className="min-w-40">
            <label className="mb-1 block text-xs font-medium text-slate-500">Đến ngày</label>
            <input type="date" value={toDate} min={fromDate || undefined} max={todayIso} disabled={quickRange !== "custom"} onChange={(event) => setToDate(event.target.value)}
              className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm outline-none focus:border-blue-400 disabled:cursor-not-allowed disabled:bg-slate-50 disabled:text-slate-500" />
          </div>
        </div>
        <div className={`mt-3 flex items-center justify-between rounded-lg px-3 py-2 text-xs ${invalidRange ? "bg-red-50 text-red-600" : "bg-blue-50/70 text-blue-700"}`}>
          <span className="flex items-center gap-2">
            <svg className="h-3.5 w-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}><rect x="3" y="5" width="18" height="16" rx="2" /><path d="M16 3v4M8 3v4M3 11h18" /></svg>
            {invalidRange ? dateError : `Đang xem: ${formatDate(fromDate)} – ${formatDate(toDate)}`}
          </span>
          <span className="text-slate-400">Cập nhật đến {formatDate(todayIso)}</span>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-4 lg:grid-cols-5">
        {[
          ["Doanh thu", fmtShort(totalRevenue), "text-blue-600"],
          ["Chi phí hàng bán", fmtShort(totalCost), "text-slate-700"],
          ["Lợi nhuận", fmtShort(totalRevenue - totalCost), "text-emerald-600"],
          ["Giá trị nhập", fmtShort(totalImports), "text-indigo-600"],
          ["Giá trị tồn kho", fmtShort(inventoryValue), "text-amber-600"],
        ].map(([label, value, color]) => (
          <div key={label} className="rounded-xl border border-slate-100 bg-white p-4 shadow-sm">
            <p className="mb-1 text-xs text-slate-500">{label}</p>
            <p className={`font-mono text-xl font-bold ${color}`}>{value}</p>
            {label === "Doanh thu" && <p className="mt-1 text-[11px] text-slate-400">{filteredSales.length} hóa đơn</p>}
          </div>
        ))}
      </div>

      {isEmptyForSelectedPeriod && (
        <div className="rounded-xl border border-amber-200 bg-amber-50 px-5 py-4 text-center">
          <p className="text-sm font-semibold text-amber-800">Không có dữ liệu trong khoảng thời gian đã chọn.</p>
          <p className="mt-1 text-xs text-amber-600">Hãy thử chọn khoảng thời gian khác hoặc chuyển sang loại báo cáo khác.</p>
        </div>
      )}

      {(showSalesChart || showImportChart) && dailyData.length > 0 && (
        <div className="rounded-xl border border-slate-100 bg-white p-5 shadow-sm">
          <h2 className="mb-4 text-sm font-semibold text-slate-800">{showImportChart ? "Giá trị nhập hàng theo ngày" : "Doanh thu và lợi nhuận theo ngày"}</h2>
          <ResponsiveContainer width="100%" height={260}>
            {showImportChart ? (
              <BarChart data={dailyData}>
                <CartesianGrid strokeDasharray="3 3" stroke="#F1F5F9" />
                <XAxis dataKey="date" tickFormatter={(value) => formatDate(value).slice(0, 5)} tick={{ fontSize: 10, fill: "#94A3B8" }} />
                <YAxis tickFormatter={fmtShort} tick={{ fontSize: 10, fill: "#94A3B8" }} width={52} />
                <Tooltip formatter={(value) => fmt(Number(value))} />
                <Bar dataKey="imports" name="Nhập hàng" fill="#6366F1" radius={[5, 5, 0, 0]} />
              </BarChart>
            ) : (
              <AreaChart data={dailyData}>
                <CartesianGrid strokeDasharray="3 3" stroke="#F1F5F9" />
                <XAxis dataKey="date" tickFormatter={(value) => formatDate(value).slice(0, 5)} tick={{ fontSize: 10, fill: "#94A3B8" }} />
                <YAxis tickFormatter={fmtShort} tick={{ fontSize: 10, fill: "#94A3B8" }} width={52} />
                <Tooltip formatter={(value) => fmt(Number(value))} />
                <Area type="monotone" dataKey="revenue" name="Doanh thu" stroke="#2563EB" fill="#DBEAFE" strokeWidth={2} />
                <Area type="monotone" dataKey="profit" name="Lợi nhuận" stroke="#10B981" fill="#D1FAE5" strokeWidth={2} />
              </AreaChart>
            )}
          </ResponsiveContainer>
        </div>
      )}

      <div className="overflow-hidden rounded-xl border border-slate-100 bg-white shadow-sm">
        <div className="border-b border-slate-100 px-5 py-4">
          <h2 className="text-sm font-semibold text-slate-800">Chi tiết · {REPORT_LABELS[reportType]}</h2>
        </div>
        {reportType === "imports" ? (
          <table className="w-full text-sm">
            <thead><tr className="bg-slate-50/60">{["Mã phiếu", "Đơn đặt hàng", "Ngày", "Nhà cung cấp", "Số mặt hàng", "Giá trị"].map((heading) => <th key={heading} className="px-4 py-3 text-left text-xs font-medium uppercase text-slate-500">{heading}</th>)}</tr></thead>
            <tbody className="divide-y divide-slate-50">
              {filteredImports.map((receipt) => (
                <tr key={receipt.id}>
                  <td className="px-4 py-3 font-mono text-xs font-bold text-blue-600">{receipt.id}</td>
                  <td className="px-4 py-3 font-mono text-xs text-indigo-600">{receipt.purchaseOrderId ?? "—"}</td>
                  <td className="px-4 py-3 text-slate-500">{formatDate(receipt.date)}</td>
                  <td className="px-4 py-3 text-slate-700">{receipt.supplier}</td>
                  <td className="px-4 py-3 font-mono">{receipt.items.length}</td>
                  <td className="px-4 py-3 font-mono font-bold">{fmt(receipt.total)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        ) : reportType === "sales" ? (
          <table className="w-full text-sm">
            <thead><tr className="bg-slate-50/60">{["Mã hóa đơn", "Ngày / giờ", "Thu ngân", "Khách hàng", "Số mặt hàng", "Tổng tiền"].map((heading) => <th key={heading} className="px-4 py-3 text-left text-xs font-medium uppercase text-slate-500">{heading}</th>)}</tr></thead>
            <tbody className="divide-y divide-slate-50">
              {filteredSales.map((order) => (
                <tr key={order.id}>
                  <td className="px-4 py-3 font-mono text-xs font-bold text-blue-600">{order.id}</td>
                  <td className="px-4 py-3 text-slate-500">{formatDate(order.date)} · {order.time}</td>
                  <td className="px-4 py-3 text-slate-700">{order.cashier}</td>
                  <td className="px-4 py-3 text-slate-500">{order.customerName ?? "Khách lẻ"}</td>
                  <td className="px-4 py-3 font-mono">{order.items.length}</td>
                  <td className="px-4 py-3 font-mono font-bold">{fmt(order.total)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        ) : ["inventory", "top", "low"].includes(reportType) ? (
          <table className="w-full text-sm">
            <thead><tr className="bg-slate-50/60">{["SKU", "Sản phẩm", "Danh mục", "Tồn kho", reportType === "top" ? "Đã bán" : "Tồn tối thiểu", reportType === "top" ? "Doanh thu" : "Giá trị tồn"].map((heading) => <th key={heading} className="px-4 py-3 text-left text-xs font-medium uppercase text-slate-500">{heading}</th>)}</tr></thead>
            <tbody className="divide-y divide-slate-50">
              {tableProducts.map((product) => (
                <tr key={product.id}>
                  <td className="px-4 py-3 font-mono text-xs text-slate-500">{product.sku}</td>
                  <td className="px-4 py-3 font-medium text-slate-700">{product.name}</td>
                  <td className="px-4 py-3 text-slate-500">{product.category}</td>
                  <td className={`px-4 py-3 font-mono font-bold ${product.stock <= product.minStock ? "text-red-500" : "text-slate-700"}`}>{product.stock} {product.unit}</td>
                  <td className="px-4 py-3 font-mono">{reportType === "top" ? (product.sold ?? 0) : product.minStock}</td>
                  <td className="px-4 py-3 font-mono font-bold">{reportType === "top" ? fmt(product.revenue ?? 0) : fmt(product.stock * product.buyPrice)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        ) : (
          <table className="w-full text-sm">
            <thead><tr className="bg-slate-50/60">{["Ngày", "Số hóa đơn", "Doanh thu", "Chi phí", "Lợi nhuận"].map((heading) => <th key={heading} className="px-4 py-3 text-left text-xs font-medium uppercase text-slate-500">{heading}</th>)}</tr></thead>
            <tbody className="divide-y divide-slate-50">
              {dailyData.map((item) => (
                <tr key={item.date}>
                  <td className="px-4 py-3 font-mono text-xs text-slate-500">{formatDate(item.date)}</td>
                  <td className="px-4 py-3 font-mono">{item.orders}</td>
                  <td className="px-4 py-3 font-mono font-bold text-blue-600">{fmt(item.revenue)}</td>
                  <td className="px-4 py-3 font-mono text-slate-600">{fmt(item.cost)}</td>
                  <td className="px-4 py-3 font-mono font-bold text-emerald-600">{fmt(item.profit)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
        {isEmptyForSelectedPeriod && (
          <div className="py-10 text-center text-sm text-slate-400">Không có dữ liệu trong khoảng thời gian đã chọn</div>
        )}
      </div>
    </div>
  );
}
