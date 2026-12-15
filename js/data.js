/**
 * LibraryApi - REST API Client (Fetch API + Cookie Sessions)
 * Replaces localStorage persistence with real Node.js + Express + MySQL endpoints.
 * Set window.LMS_API_BASE before this script when hosting frontend separately (e.g. Firebase Hosting).
 */
const LibraryApi = (function () {
  const API_BASE = (window.LMS_API_BASE || "").replace(/\/$/, "");

  async function request(path, options = {}) {
    const config = {
      method: options.method || "GET",
      credentials: "include",
      headers: {
        ...(options.body ? { "Content-Type": "application/json" } : {}),
        ...(options.headers || {})
      },
      ...(options.body ? { body: JSON.stringify(options.body) } : {})
    };

    const res = await fetch(API_BASE + path, config);
    let data = null;
    const contentType = res.headers.get("content-type") || "";
    if (contentType.includes("application/json")) {
      data = await res.json();
    } else {
      const text = await res.text();
      data = { success: res.ok, message: text || res.statusText };
    }

    if (res.status === 401 && !options.skipAuthRedirect) {
      window.location.replace("login.html");
      throw new Error("Session expired. Please sign in again.");
    }

    if (!res.ok || (data && data.success === false)) {
      throw new Error((data && data.message) || `Request failed (${res.status})`);
    }

    return data;
  }

  function buildQuery(params = {}) {
    const qs = new URLSearchParams();
    Object.entries(params).forEach(([k, v]) => {
      if (v !== undefined && v !== null && v !== "") {
        qs.set(k, String(v));
      }
    });
    const str = qs.toString();
    return str ? `?${str}` : "";
  }

  // Date helpers (pure utilities)
  function todayISO() {
    const d = new Date();
    const yyyy = d.getFullYear();
    const mm = String(d.getMonth() + 1).padStart(2, "0");
    const dd = String(d.getDate()).padStart(2, "0");
    return `${yyyy}-${mm}-${dd}`;
  }

  function addDays(dateStr, days) {
    const d = new Date(dateStr + "T00:00:00");
    d.setDate(d.getDate() + Number(days));
    const yyyy = d.getFullYear();
    const mm = String(d.getMonth() + 1).padStart(2, "0");
    const dd = String(d.getDate()).padStart(2, "0");
    return `${yyyy}-${mm}-${dd}`;
  }

  function diffDays(laterStr, earlierStr) {
    const d1 = new Date(laterStr + "T00:00:00");
    const d2 = new Date(earlierStr + "T00:00:00");
    return Math.floor((d1 - d2) / (1000 * 60 * 60 * 24));
  }

  return {
    API_BASE,
    todayISO,
    addDays,
    diffDays,

    // Auth
    getSetupStatus: () => request("/api/auth/setup-status", { skipAuthRedirect: true }),
    setupAdmin: (payload) => request("/api/auth/setup", { method: "POST", body: payload, skipAuthRedirect: true }),
    login: (payload) => request("/api/auth/login", { method: "POST", body: payload, skipAuthRedirect: true }),
    me: () => request("/api/auth/me", { skipAuthRedirect: true }),
    logout: () => request("/api/auth/logout", { method: "POST", skipAuthRedirect: true }),

    // Dashboard
    getDashboard: () => request("/api/dashboard"),

    // Books
    getBooks: (params) => request(`/api/books${buildQuery(params)}`),
    getBookById: (id) => request(`/api/books/${encodeURIComponent(id)}`),
    createBook: (payload) => request("/api/books", { method: "POST", body: payload }),
    updateBook: (id, payload) => request(`/api/books/${encodeURIComponent(id)}`, { method: "PUT", body: payload }),
    deleteBook: (id) => request(`/api/books/${encodeURIComponent(id)}`, { method: "DELETE" }),

    // Categories
    getCategories: () => request("/api/categories"),
    getCategoryBooks: (id) => request(`/api/categories/${encodeURIComponent(id)}/books`),
    createCategory: (payload) => request("/api/categories", { method: "POST", body: payload }),
    updateCategory: (id, payload) => request(`/api/categories/${encodeURIComponent(id)}`, { method: "PUT", body: payload }),
    deleteCategory: (id) => request(`/api/categories/${encodeURIComponent(id)}`, { method: "DELETE" }),

    // Members
    getMembers: (params) => request(`/api/members${buildQuery(params)}`),
    getMemberById: (id) => request(`/api/members/${encodeURIComponent(id)}`),
    createMember: (payload) => request("/api/members", { method: "POST", body: payload }),
    updateMember: (id, payload) => request(`/api/members/${encodeURIComponent(id)}`, { method: "PUT", body: payload }),
    deleteMember: (id) => request(`/api/members/${encodeURIComponent(id)}`, { method: "DELETE" }),

    // Issues & Returns
    getIssues: (params) => request(`/api/issues${buildQuery(params)}`),
    getIssueById: (id) => request(`/api/issues/${encodeURIComponent(id)}`),
    createIssue: (payload) => request("/api/issues", { method: "POST", body: payload }),
    getReturns: () => request("/api/returns"),
    processReturn: (payload) => request("/api/returns", { method: "POST", body: payload }),

    // Fines
    getFines: (params) => request(`/api/fines${buildQuery(params)}`),
    getFineById: (id) => request(`/api/fines/${encodeURIComponent(id)}`),
    payFine: (payload) => request("/api/fines/payments", { method: "POST", body: payload }),

    // Reports
    getReport: (params) => request(`/api/reports${buildQuery(params)}`),
    getReportCsvUrl: (params) => `${API_BASE}/api/reports${buildQuery({ ...params, format: "csv" })}`,

    // Settings
    getSettings: () => request("/api/settings"),
    updateSettings: (payload) => request("/api/settings", { method: "PUT", body: payload })
  };
})();
