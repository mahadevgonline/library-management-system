/**
 * App - Core SPA Router, Backend Session Guard, Notifications, Search, Toasts & Shared Helpers
 */
const App = (function () {
  let currentPage = "dashboard";
  let cachedSettings = {
    libraryName: "Athenaeum LMS",
    institutionName: "Amal Jyothi College of Engineering",
    adminName: "Administrator",
    adminEmail: "",
    adminRole: "Administrator",
    maxBorrowLimit: 4,
    defaultBorrowDays: 14,
    finePerDay: 10,
    lowStockThreshold: 2,
    notifyOverdue: true,
    notifyLowStock: true,
    theme: "light"
  };
  let currentUser = null;
  const pageRenderers = {};

  function escapeHtml(str) {
    if (str === null || str === undefined) return "";
    return String(str)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  function formatDate(isoStr) {
    if (!isoStr) return "—";
    const d = new Date(isoStr.length === 10 ? isoStr + "T00:00:00" : isoStr);
    if (isNaN(d.getTime())) return isoStr;
    return d.toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" });
  }

  function formatCurrency(amount) {
    return "₹" + Number(amount || 0).toLocaleString("en-IN");
  }

  function timeAgo(isoStr) {
    const diffSec = Math.floor((Date.now() - new Date(isoStr).getTime()) / 1000);
    if (diffSec < 60) return "Just now";
    if (diffSec < 3600) return `${Math.floor(diffSec / 60)}m ago`;
    if (diffSec < 86400) return `${Math.floor(diffSec / 3600)}h ago`;
    return `${Math.floor(diffSec / 86400)}d ago`;
  }

  function showLoading(containerEl, message = "Loading data...") {
    if (!containerEl) return;
    containerEl.innerHTML = `
      <div class="text-center py-5 text-muted-custom">
        <div class="spinner-border spinner-border-sm text-primary me-2" role="status"></div>
        <span class="text-sm">${escapeHtml(message)}</span>
      </div>`;
  }

  function showToast(message, type = "success") {
    const container = document.getElementById("toastContainer");
    const icons = {
      success: "bi-check-circle-fill text-success",
      danger: "bi-exclamation-octagon-fill text-danger",
      warning: "bi-exclamation-triangle-fill text-warning",
      info: "bi-info-circle-fill text-primary"
    };
    const toast = document.createElement("div");
    toast.className = `toast-item toast-${type}`;
    toast.innerHTML = `
      <i class="bi ${icons[type] || icons.info} fs-5 mt-1"></i>
      <div class="flex-grow-1">
        <div class="fw-600 text-sm">${escapeHtml(message)}</div>
      </div>
      <button type="button" class="btn-close btn-sm" aria-label="Close"></button>
    `;
    toast.querySelector(".btn-close").addEventListener("click", () => toast.remove());
    container.appendChild(toast);
    setTimeout(() => {
      if (toast.parentNode) toast.remove();
    }, 3600);
  }

  function confirm({ title = "Confirm Action", message = "Are you sure?", confirmText = "Confirm", variant = "danger", onConfirm }) {
    const modalEl = document.getElementById("confirmModal");
    document.getElementById("confirmModalTitle").textContent = title;
    document.getElementById("confirmModalMessage").textContent = message;
    const btn = document.getElementById("confirmModalBtn");
    btn.textContent = confirmText;
    btn.className = `btn btn-sm btn-${variant}`;

    const modal = bootstrap.Modal.getOrCreateInstance(modalEl);
    const newBtn = btn.cloneNode(true);
    btn.parentNode.replaceChild(newBtn, btn);
    newBtn.addEventListener("click", () => {
      modal.hide();
      if (typeof onConfirm === "function") onConfirm();
    });
    modal.show();
  }

  function renderPagination(containerEl, totalItems, currentPageNum, pageSize, onPageChange) {
    const totalPages = Math.max(1, Math.ceil(totalItems / pageSize));
    const safePage = Math.min(Math.max(1, currentPageNum), totalPages);
    const startIdx = totalItems === 0 ? 0 : (safePage - 1) * pageSize + 1;
    const endIdx = Math.min(totalItems, safePage * pageSize);

    if (totalItems === 0) {
      containerEl.innerHTML = `<span class="text-xs text-muted-custom">Showing 0 results</span>`;
      return;
    }

    let pagesHtml = "";
    for (let p = 1; p <= totalPages; p++) {
      pagesHtml += `
        <li class="page-item ${p === safePage ? "active" : ""}">
          <button class="page-link" data-pg="${p}">${p}</button>
        </li>
      `;
    }

    containerEl.innerHTML = `
      <span class="text-xs text-muted-custom">Showing ${startIdx}–${endIdx} of ${totalItems}</span>
      <nav aria-label="Pagination">
        <ul class="pagination pagination-sm mb-0">
          <li class="page-item ${safePage === 1 ? "disabled" : ""}">
            <button class="page-link" data-pg="${safePage - 1}">Prev</button>
          </li>
          ${pagesHtml}
          <li class="page-item ${safePage === totalPages ? "disabled" : ""}">
            <button class="page-link" data-pg="${safePage + 1}">Next</button>
          </li>
        </ul>
      </nav>
    `;

    containerEl.querySelectorAll("button[data-pg]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const target = Number(btn.dataset.pg);
        if (target >= 1 && target <= totalPages && target !== safePage) {
          onPageChange(target);
        }
      });
    });
  }

  function registerPage(name, renderFn) {
    pageRenderers[name] = renderFn;
  }

  function navigateTo(pageName) {
    const targetSection = document.getElementById(`page-${pageName}`);
    if (!targetSection) return;

    currentPage = pageName;
    document.querySelectorAll(".page-section").forEach((sec) => sec.classList.remove("active"));
    targetSection.classList.add("active");

    document.querySelectorAll(".sidebar-link[data-page]").forEach((link) => {
      link.classList.toggle("active", link.dataset.page === pageName);
    });

    closeMobileSidebar();

    if (typeof pageRenderers[pageName] === "function") {
      pageRenderers[pageName]();
    }
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  function getSettingsCache() {
    return cachedSettings;
  }

  function applyThemeAndBrand(settingsObj) {
    if (settingsObj) cachedSettings = settingsObj;
    const s = cachedSettings;
    const theme = s.theme || "light";
    document.documentElement.setAttribute("data-theme", theme);

    const themeIcon = document.getElementById("themeToggleIcon");
    if (themeIcon) {
      themeIcon.className = theme === "dark" ? "bi bi-sun" : "bi bi-moon-stars";
    }

    document.getElementById("sidebarLibraryName").textContent = s.libraryName || "Athenaeum LMS";
    document.getElementById("sidebarInstitutionName").textContent = s.institutionName || "AJCE Central Library";

    const adminName = s.adminName || (currentUser && currentUser.name) || "Administrator";
    const adminRole = s.adminRole || (currentUser && currentUser.role) || "Administrator";
    const adminEmail = s.adminEmail || (currentUser && currentUser.email) || "";

    const initials = adminName
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((part) => part[0].toUpperCase())
      .join("");

    document.getElementById("topbarAdminAvatar").textContent = initials || "AD";
    document.getElementById("topbarAdminName").textContent = adminName;
    document.getElementById("topbarAdminRole").textContent = adminRole;
    document.getElementById("dropdownAdminName").textContent = adminName;
    document.getElementById("dropdownAdminEmail").textContent = adminEmail;
  }

  function updateBadgesAndNotificationsFromDashboard(dash) {
    const stats = dash.stats;
    const settings = cachedSettings;

    document.getElementById("navBooksBadge").textContent = stats.totalTitles;
    document.getElementById("navMembersBadge").textContent = stats.totalMembers;
    document.getElementById("navIssuedBadge").textContent = stats.issuedBooks;

    const overdueBadge = document.getElementById("navOverdueBadge");
    if (stats.overdueBooks > 0) {
      overdueBadge.textContent = stats.overdueBooks;
      overdueBadge.classList.remove("d-none");
    } else {
      overdueBadge.classList.add("d-none");
    }

    const alerts = [];
    if (settings.notifyOverdue && Array.isArray(dash.overdueAlerts)) {
      dash.overdueAlerts.forEach((a) => {
        alerts.push({
          icon: "bi-exclamation-circle-fill text-danger",
          title: `${a.bookTitle} (${a.overdueDays}d overdue)`,
          sub: `Member: ${a.memberName} • Due ${formatDate(a.dueDate)}`,
          target: "return"
        });
      });
    }

    if (settings.notifyLowStock && Array.isArray(dash.lowStockBooks)) {
      dash.lowStockBooks.forEach((b) => {
        alerts.push({
          icon: b.availableCopies === 0 ? "bi-x-circle-fill text-danger" : "bi-exclamation-triangle-fill text-warning",
          title: b.availableCopies === 0 ? `Out of Stock: ${b.title}` : `Low Stock (${b.availableCopies} left): ${b.title}`,
          sub: `Total copies: ${b.totalCopies} • ISBN ${b.isbn}`,
          target: "books"
        });
      });
    }

    const notifBadge = document.getElementById("notifCountBadge");
    const notifSummary = document.getElementById("notifSummaryLabel");
    const notifList = document.getElementById("notifDropdownList");

    if (alerts.length > 0) {
      notifBadge.textContent = alerts.length;
      notifBadge.classList.remove("d-none");
      notifSummary.textContent = `${alerts.length} active alert(s)`;
      notifList.innerHTML = alerts
        .map(
          (a) => `
          <button type="button" class="dropdown-item rounded-2 py-2 px-2 text-wrap border-bottom" data-alert-nav="${a.target}">
            <div class="d-flex align-items-start gap-2">
              <i class="bi ${a.icon} mt-1"></i>
              <div>
                <div class="fw-600 text-xs">${escapeHtml(a.title)}</div>
                <div class="text-xs text-muted-custom">${escapeHtml(a.sub)}</div>
              </div>
            </div>
          </button>`
        )
        .join("");
      notifList.querySelectorAll("[data-alert-nav]").forEach((el) => {
        el.addEventListener("click", () => navigateTo(el.dataset.alertNav));
      });
    } else {
      notifBadge.classList.add("d-none");
      notifSummary.textContent = "All clear";
      notifList.innerHTML = `<div class="text-center py-4 text-xs text-muted-custom">No overdue or low-stock alerts.</div>`;
    }
  }

  async function refreshShellMetadata() {
    try {
      const [settingsRes, dashRes] = await Promise.all([
        LibraryApi.getSettings(),
        LibraryApi.getDashboard()
      ]);
      applyThemeAndBrand(settingsRes.settings);
      updateBadgesAndNotificationsFromDashboard(dashRes);
      return dashRes;
    } catch (err) {
      showToast(err.message, "danger");
      return null;
    }
  }

  async function refreshAll() {
    await refreshShellMetadata();
    if (typeof pageRenderers[currentPage] === "function") {
      await pageRenderers[currentPage]();
    }
  }

  function openMobileSidebar() {
    document.getElementById("appSidebar").classList.add("open");
    document.getElementById("sidebarBackdrop").classList.add("show");
  }

  function closeMobileSidebar() {
    document.getElementById("appSidebar").classList.remove("open");
    document.getElementById("sidebarBackdrop").classList.remove("show");
  }

  function setupGlobalSearch() {
    const input = document.getElementById("globalSearchInput");
    const resultsBox = document.getElementById("globalSearchResults");
    let debounceTimer = null;

    input.addEventListener("input", () => {
      clearTimeout(debounceTimer);
      const q = input.value.trim();
      if (!q) {
        resultsBox.classList.remove("show");
        return;
      }

      debounceTimer = setTimeout(async () => {
        try {
          const [booksRes, membersRes, issuesRes] = await Promise.all([
            LibraryApi.getBooks({ search: q, page: 1, limit: 4 }),
            LibraryApi.getMembers({ search: q, page: 1, limit: 4 }),
            LibraryApi.getIssues({ search: q, page: 1, limit: 3 })
          ]);

          const items = [
            ...booksRes.items.map((b) => ({
              label: b.title,
              meta: `Book • ${b.author} (${b.availableCopies}/${b.totalCopies} avail.)`,
              badge: "Book",
              action: () => {
                navigateTo("books");
                if (window.BooksModule) BooksModule.showDetails(b.id);
              }
            })),
            ...membersRes.items.map((m) => ({
              label: m.fullName,
              meta: `Member • ${m.id} • ${m.email}`,
              badge: m.status,
              action: () => {
                navigateTo("members");
                if (window.MembersModule) MembersModule.showProfile(m.id);
              }
            })),
            ...issuesRes.items.map((t) => ({
              label: t.id,
              meta: `Transaction • ${t.status} • Due ${formatDate(t.dueDate)}`,
              badge: t.status,
              action: () => navigateTo(t.status === "Issued" ? "return" : "issue")
            }))
          ];

          if (items.length === 0) {
            resultsBox.innerHTML = `<div class="p-3 text-center text-xs text-muted-custom">No matching books, members, or transactions found.</div>`;
          } else {
            resultsBox.innerHTML = items
              .map(
                (item, idx) => `
                <div class="search-result-item" data-search-idx="${idx}">
                  <div>
                    <div class="fw-600 text-sm">${escapeHtml(item.label)}</div>
                    <div class="text-xs text-muted-custom">${escapeHtml(item.meta)}</div>
                  </div>
                  <span class="status-badge status-neutral">${escapeHtml(item.badge)}</span>
                </div>`
              )
              .join("");
            resultsBox.querySelectorAll("[data-search-idx]").forEach((el) => {
              el.addEventListener("click", () => {
                items[Number(el.dataset.searchIdx)].action();
                resultsBox.classList.remove("show");
                input.value = "";
              });
            });
          }
          resultsBox.classList.add("show");
        } catch {
          resultsBox.classList.remove("show");
        }
      }, 220);
    });

    document.addEventListener("click", (e) => {
      if (!e.target.closest(".topbar-search")) {
        resultsBox.classList.remove("show");
      }
    });
  }

  function handleLogout() {
    confirm({
      title: "Sign Out",
      message: "Are you sure you want to log out of the administrator session?",
      confirmText: "Sign Out",
      variant: "primary",
      onConfirm: async () => {
        try {
          await LibraryApi.logout();
        } finally {
          window.location.replace("login.html");
        }
      }
    });
  }

  async function init() {
    try {
      const meRes = await LibraryApi.me();
      currentUser = meRes.user;
      document.body.classList.remove("auth-checking");
    } catch {
      window.location.replace("login.html");
      return;
    }

    setupGlobalSearch();

    document.querySelectorAll(".sidebar-link[data-page]").forEach((btn) => {
      btn.addEventListener("click", () => navigateTo(btn.dataset.page));
    });

    document.querySelectorAll("[data-nav]").forEach((btn) => {
      btn.addEventListener("click", () => navigateTo(btn.dataset.nav));
    });

    document.getElementById("openSidebarBtn").addEventListener("click", openMobileSidebar);
    document.getElementById("closeSidebarBtn").addEventListener("click", closeMobileSidebar);
    document.getElementById("sidebarBackdrop").addEventListener("click", closeMobileSidebar);

    document.getElementById("sidebarLogoutBtn").addEventListener("click", handleLogout);
    document.getElementById("topbarLogoutBtn").addEventListener("click", handleLogout);

    document.getElementById("themeToggleBtn").addEventListener("click", async () => {
      const nextTheme = cachedSettings.theme === "dark" ? "light" : "dark";
      try {
        const res = await LibraryApi.updateSettings({ ...cachedSettings, theme: nextTheme });
        applyThemeAndBrand(res.settings);
        if (currentPage === "dashboard" && window.DashboardModule) {
          DashboardModule.render();
        }
      } catch (err) {
        showToast(err.message, "danger");
      }
    });

    await refreshShellMetadata();
    navigateTo("dashboard");
  }

  document.addEventListener("DOMContentLoaded", init);

  return {
    escapeHtml,
    formatDate,
    formatCurrency,
    timeAgo,
    showLoading,
    showToast,
    confirm,
    renderPagination,
    registerPage,
    navigateTo,
    refreshAll,
    getSettingsCache,
    applyThemeAndBrand,
    updateBadgesAndNotificationsFromDashboard
  };
})();
