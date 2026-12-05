const API_BASE =
  process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:4100/api";

export const CUSTOMER_TOKEN_KEY = "numora_customer_token";
export const CUSTOMER_REFRESH_KEY = "numora_customer_refresh";
export const ADMIN_TOKEN_KEY = "numora_admin_token";
export const ADMIN_REFRESH_KEY = "numora_admin_refresh";

export class ApiError extends Error {
  status: number;
  code?: string;
  constructor(status: number, message: string, code?: string) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

function getToken(key: string): string | null {
  if (typeof window === "undefined") return null;
  return window.localStorage.getItem(key);
}

export function setStored(key: string, value: string | null) {
  if (typeof window === "undefined") return;
  if (value) window.localStorage.setItem(key, value);
  else window.localStorage.removeItem(key);
}

async function request<T>(
  path: string,
  options: RequestInit & { tokenKey?: string } = {},
): Promise<T> {
  const { tokenKey, ...init } = options;
  const headers: Record<string, string> = {
    "Content-Type": "application/json",
    ...((init.headers as Record<string, string>) || {}),
  };
  const token = tokenKey ? getToken(tokenKey) : null;
  if (token) headers["Authorization"] = `Bearer ${token}`;
  const res = await fetch(`${API_BASE}${path}`, { ...init, headers });
  const text = await res.text();
  let data: any = null;
  try {
    data = text ? JSON.parse(text) : null;
  } catch {
    data = { message: text };
  }
  if (!res.ok) {
    throw new ApiError(res.status, data?.message || res.statusText, data?.code);
  }
  return data as T;
}

const customer = { tokenKey: CUSTOMER_TOKEN_KEY };
const admin = { tokenKey: ADMIN_TOKEN_KEY };

export const api = {
  // ---------------------------------------------------------- public
  site: () => request<any>("/public/site"),
  publicCountries: () => request<any[]>("/public/countries"),
  publicPricing: () => request<any>("/public/pricing"),

  // ---------------------------------------------------------- auth
  register: (body: { name: string; email: string; password: string }) =>
    request<any>("/auth/register", { method: "POST", body: JSON.stringify(body) }),
  login: (body: { email: string; password: string }) =>
    request<any>("/auth/login", { method: "POST", body: JSON.stringify(body) }),
  refresh: (refreshToken: string) =>
    request<any>("/auth/refresh", { method: "POST", body: JSON.stringify({ refreshToken }) }),
  logout: (refreshToken: string) =>
    request<any>("/auth/logout", { method: "POST", body: JSON.stringify({ refreshToken }) }),
  verifyEmail: (token: string) =>
    request<any>("/auth/verify-email", { method: "POST", body: JSON.stringify({ token }) }),
  forgotPassword: (email: string) =>
    request<any>("/auth/forgot-password", { method: "POST", body: JSON.stringify({ email }) }),
  resetPassword: (token: string, password: string) =>
    request<any>("/auth/reset-password", { method: "POST", body: JSON.stringify({ token, password }) }),
  me: () => request<any>("/auth/me", customer),
  updateProfile: (body: { name: string }) =>
    request<any>("/auth/profile", { method: "POST", body: JSON.stringify(body), ...customer }),
  changePassword: (body: { currentPassword: string; newPassword: string }) =>
    request<any>("/auth/change-password", { method: "POST", body: JSON.stringify(body), ...customer }),

  // ---------------------------------------------------------- numbers
  searchNumbers: (params: { countryCode: string; type?: string; pattern?: string; provider?: string }) => {
    const q = new URLSearchParams({ countryCode: params.countryCode });
    if (params.type) q.set("type", params.type);
    if (params.pattern) q.set("pattern", params.pattern);
    if (params.provider) q.set("provider", params.provider);
    return request<any>(`/numbers/search?${q.toString()}`, customer);
  },
  orderNumber: (body: any) =>
    request<any>("/numbers/orders", { method: "POST", body: JSON.stringify(body), ...customer }),
  myNumbers: () => request<any[]>("/numbers", customer),
  getNumber: (id: string) => request<any>(`/numbers/${id}`, customer),
  releaseNumber: (id: string) =>
    request<any>(`/numbers/${id}/release`, { method: "POST", ...customer }),
  myOrders: () => request<any[]>("/numbers/orders", customer),

  // ---------------------------------------------------------- messaging + voice
  messages: (numberId?: string) =>
    request<any[]>(`/messages${numberId ? `?numberId=${numberId}` : ""}`, customer),
  sendMessage: (body: { customerNumberId: string; to: string; body: string }) =>
    request<any>("/messages/send", { method: "POST", body: JSON.stringify(body), ...customer }),
  calls: (numberId?: string) =>
    request<any[]>(`/calls${numberId ? `?numberId=${numberId}` : ""}`, customer),

  // ---------------------------------------------------------- billing
  wallet: () => request<any>("/billing/wallet", customer),
  ledger: () => request<any[]>("/billing/ledger", customer),
  topup: (amountCents: number) =>
    request<any>("/billing/topup", { method: "POST", body: JSON.stringify({ amountCents }), ...customer }),
  invoices: () => request<any[]>("/billing/invoices", customer),
  payments: () => request<any[]>("/billing/payments", customer),
  subscriptions: () => request<any[]>("/billing/subscriptions", customer),
  usage: () => request<any>("/billing/usage", customer),

  // ---------------------------------------------------------- portal
  overview: () => request<any>("/portal/overview", customer),
  apiKeys: () => request<any[]>("/portal/api-keys", customer),
  createApiKey: (label?: string) =>
    request<any>("/portal/api-keys", { method: "POST", body: JSON.stringify({ label: label || "API key" }), ...customer }),
  revokeApiKey: (id: string) =>
    request<any>(`/portal/api-keys/${id}`, { method: "DELETE", ...customer }),
  webhookEndpoints: () => request<any[]>("/portal/webhook-endpoints", customer),
  createWebhookEndpoint: (body: { url: string; events: string[] }) =>
    request<any>("/portal/webhook-endpoints", { method: "POST", body: JSON.stringify(body), ...customer }),
  deleteWebhookEndpoint: (id: string) =>
    request<any>(`/portal/webhook-endpoints/${id}`, { method: "DELETE", ...customer }),
  tickets: () => request<any[]>("/portal/tickets", customer),
  createTicket: (body: { subject: string; body: string }) =>
    request<any>("/portal/tickets", { method: "POST", body: JSON.stringify(body), ...customer }),
  notifications: () => request<any[]>("/portal/notifications", customer),
  markNotificationRead: (id: string) =>
    request<any>(`/portal/notifications/${id}/read`, { method: "POST", ...customer }),
  sessions: () => request<any[]>("/portal/sessions", customer),
  revokeSession: (id: string) =>
    request<any>(`/portal/sessions/${id}`, { method: "DELETE", ...customer }),
  verification: () => request<any>("/portal/verification", customer),
  submitVerification: (body: { fullName: string; documentType: string; documentRef: string; country?: string }) =>
    request<any>("/portal/verification", { method: "POST", body: JSON.stringify(body), ...customer }),

  // ---------------------------------------------------------- admin
  adminState: () => request<any>("/admin/auth/state"),
  adminSetup: (body: { name: string; email: string; password: string }) =>
    request<any>("/admin/auth/setup", { method: "POST", body: JSON.stringify(body) }),
  adminStats: () => request<any>("/admin/stats", admin),
  adminUsers: () => request<any>("/admin/users", admin),
  adminUser: (id: string) => request<any>(`/admin/users/${id}`, admin),
  adminSetUserStatus: (id: string, status: string) =>
    request<any>(`/admin/users/${id}/status`, { method: "POST", body: JSON.stringify({ status }), ...admin }),
  adminSetUserRole: (id: string, role: string, enabled: boolean) =>
    request<any>(`/admin/users/${id}/role`, { method: "POST", body: JSON.stringify({ role, enabled }), ...admin }),
  adminAdjustWallet: (id: string, amountCents: number, reason: string) =>
    request<any>(`/admin/users/${id}/wallet/adjust`, { method: "POST", body: JSON.stringify({ amountCents, reason }), ...admin }),
  adminProviders: () => request<any[]>("/admin/providers", admin),
  adminActivateProvider: (provider: string) =>
    request<any>(`/admin/providers/${provider}/activate`, { method: "POST", ...admin }),
  adminInventory: () => request<any[]>("/admin/inventory", admin),
  adminCreateInventory: (body: any) =>
    request<any>("/admin/inventory", { method: "POST", body: JSON.stringify(body), ...admin }),
  adminUpdateInventory: (id: string, body: any) =>
    request<any>(`/admin/inventory/${id}`, { method: "PATCH", body: JSON.stringify(body), ...admin }),
  adminDeleteInventory: (id: string) =>
    request<any>(`/admin/inventory/${id}`, { method: "DELETE", ...admin }),
  adminPricing: async () => {
    const [countries, usageRates, plans] = await Promise.all([
      request<any[]>("/admin/pricing/countries", admin),
      request<any[]>("/admin/pricing/usage-rates", admin),
      request<any[]>("/admin/pricing/plans", admin),
    ]);
    return { countries, usageRates, plans };
  },
  adminUpdateCountry: (code: string, body: any) =>
    request<any>(`/admin/pricing/countries/${code}`, { method: "PUT", body: JSON.stringify(body), ...admin }),
  adminCreatePlan: (body: any) =>
    request<any>("/admin/pricing/plans", { method: "POST", body: JSON.stringify(body), ...admin }),
  adminUpdateUsageRate: (key: string, unitPriceCents: number | null) =>
    request<any>(`/admin/pricing/usage-rates/${key}`, { method: "PUT", body: JSON.stringify({ unitPriceCents }), ...admin }),
  adminOrders: () => request<any[]>("/admin/orders", admin),
  adminPayments: () => request<any[]>("/admin/payments", admin),
  adminInvoices: () => request<any[]>("/admin/invoices", admin),
  adminLedger: () => request<any[]>("/admin/ledger", admin),
  adminCreateRefund: (body: { userId: string; paymentId?: string; amountCents: number; reason: string }) =>
    request<any>("/admin/refunds", { method: "POST", body: JSON.stringify(body), ...admin }),
  adminTickets: () => request<any[]>("/admin/tickets", admin),
  adminReplyTicket: (id: string, body: string) =>
    request<any>(`/admin/tickets/${id}/reply`, { method: "POST", body: JSON.stringify({ body }), ...admin }),
  adminCloseTicket: (id: string) =>
    request<any>(`/admin/tickets/${id}/close`, { method: "POST", ...admin }),
  adminAudit: () => request<any[]>("/admin/audit-logs", admin),
  adminSettings: () => request<any>("/admin/settings", admin),
  adminUpdateSettings: (body: any) =>
    request<any>("/admin/settings", { method: "PUT", body: JSON.stringify(body), ...admin }),
};
