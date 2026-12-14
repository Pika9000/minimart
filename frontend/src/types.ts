export type Role = "manager" | "staff";

export interface AuthUser {
  id: string;
  username: string;
  name: string;
  role: Role;
  phone: string;
  email: string;
  avatar: string;
}

export interface Product {
  id: string;
  name: string;
  sku: string;
  barcode: string;
  category: string;
  buyPrice: number;
  sellPrice: number;
  stock: number;
  minStock: number;
  unit: string;
  expiry?: string;
}

export interface Employee {
  id: string;
  name: string;
  username: string;
  phone: string;
  role: Role;
  status: "active" | "inactive";
  joinDate: string;
  email: string;
}

export interface Supplier {
  id: string;
  name: string;
  phone: string;
  email: string;
  address: string;
  note?: string;
  status: "active" | "inactive";
}

export interface StockReceipt {
  id: string;
  date: string;
  supplier: string;
  items: { productId: string; qty: number; price: number; orderedQty?: number }[];
  total: number;
  status: "completed" | "pending";
  createdBy: string;
  note?: string;
  purchaseOrderId?: string;
}

export interface StockOutReceipt {
  id: string;
  date: string;
  reason: string;
  items: { productId: string; qty: number }[];
  total: number;
  status: "completed";
  createdBy: string;
}

export interface SaleOrder {
  id: string;
  date: string;
  time: string;
  items: { productId: string; name: string; qty: number; price: number }[];
  subtotal: number;
  discount: number;
  total: number;
  cashier: string;
  paymentMethod: "cash" | "transfer";
  customerName?: string;
  customerPhone?: string;
}

export interface PurchaseOrder {
  id: string;
  date: string;
  supplier: string;
  items: { productId: string; qty: number; unitPrice: number }[];
  total: number;
  status: "draft" | "sent" | "received" | "cancelled";
  createdBy: string;
  note?: string;
  expectedDate?: string;
}

export interface StocktakingSession {
  id: string;
  date: string;
  title: string;
  createdBy: string;
  status: "pending" | "in_progress" | "pending_approval" | "completed";
  items: { productId: string; systemQty: number; actualQty: number | null; note?: string }[];
  scheduledDate?: string;
  submittedBy?: string;
  submittedAt?: string;
  confirmedBy?: string;
  confirmedAt?: string;
  reviewNote?: string;
}

export interface DiscrepancyReport {
  id: string;
  date: string;
  reportedBy: string;
  productId: string;
  location: string;
  systemQty: number;
  actualQty: number;
  diff: number;
  reason: string;
  status: "pending" | "reviewed" | "resolved" | "rejected";
  note?: string;
  reviewedBy?: string;
}

export interface TopProduct {
  id: string;
  name: string;
  sold: number;
  revenue: number;
  cost: number;
  avgSold: number;
}

export interface DashboardData {
  kpis: {
    todayRevenue: number;
    monthRevenue: number;
    todayOrders: number;
    todayCost: number;
    todayProfit: number;
    inventoryValue: number;
  };
  staffMetrics?: {
    myTodayOrders: number;
    myTotalOrders: number;
    lowStockCount: number;
    openStocktakingCount: number;
  };
  products: Product[];
  recentSales: SaleOrder[];
  recentReceipts: StockReceipt[];
  revenueByDay: { date: string; isoDate?: string; revenue: number; orders: number; cost: number }[];
  revenueByMonth: { month: string; revenue: number; cost: number }[];
  topProducts: TopProduct[];
}

export interface ReportsData {
  revenueByDay: { date: string; revenue: number; orders: number; cost: number }[];
  revenueByWeek: { label: string; revenue: number; cost: number; orders: number }[];
  revenueByMonth: { month: string; revenue: number; cost: number }[];
  categoryBreakdown: { name: string; value: number }[];
  topProducts: TopProduct[];
  products: Product[];
  saleOrders: SaleOrder[];
  stockInReceipts: StockReceipt[];
  stockOutReceipts: StockOutReceipt[];
}

export const CATEGORIES = [
  "Thực phẩm",
  "Đồ uống",
  "Bánh kẹo",
  "Gia dụng",
  "Vệ sinh",
  "Đông lạnh",
  "Rau củ quả",
];

export const SUPPLIERS = [
  "Công ty CP Kinh Đô",
  "Metro Wholesale",
  "Vinamilk Distribution",
  "Tân Hiệp Phát",
  "Unilever VN",
  "Vissan",
  "Masan Consumer",
];

export function fmt(n: number) {
  return n.toLocaleString("vi-VN") + "₫";
}

export function fmtShort(n: number) {
  if (n >= 1_000_000) return (n / 1_000_000).toFixed(1) + "M₫";
  if (n >= 1_000) return (n / 1_000).toFixed(0) + "K₫";
  return n + "₫";
}

export function localIsoDate(offsetDays = 0) {
  const d = new Date();
  d.setDate(d.getDate() + offsetDays);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}
