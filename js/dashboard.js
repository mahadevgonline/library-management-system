/**
 * DashboardModule - Dynamic MySQL KPIs, Chart.js Monthly Analytics, Alerts & Activity
 */
const DashboardModule = (function () {
  let issueChartInstance = null;
  let returnChartInstance = null;

  function renderKPIs(stats) {
    const cards = [
      {
        label: "Total Books",
        value: stats.totalBooks,
        sub: `${stats.totalTitles} unique titles`,
        icon: "bi-book-fill",
        bg: "var(--blue-50)",
        color: "var(--blue-600)",
        nav: "books"
      },
      {
        label: "Available Books",
        value: stats.availableBooks,
        sub: "Ready for circulation",
        icon: "bi-check-circle-fill",
        bg: "var(--success-bg)",
        color: "var(--success)",
        nav: "books"
      },
      {
        label: "Issued Books",
        value: stats.issuedBooks,
        sub: "Active loans",
        icon: "bi-journal-arrow-up",
        bg: "var(--info-bg)",
        color: "var(--info)",
        nav: "return"
      },
      {
        label: "Total Members",
        value: stats.totalMembers,
        sub: `${stats.activeMembers} active members`,
        icon: "bi-people-fill",
        bg: "#f5f3ff",
        color: "#6d28d9",
        nav: "members"
      },
      {
        label: "Overdue Books",
        value: stats.overdueBooks,
        sub: "Require follow-up",
        icon: "bi-exclamation-triangle-fill",
        bg: "var(--danger-bg)",
        color: "var(--danger)",
        nav: "return"
      },
      {
        label: "Fines Collected",
        value: App.formatCurrency(stats.collectedFines),
        sub: `${App.formatCurrency(stats.outstandingFines)} outstanding`,
        icon: "bi-cash-coin",
        bg: "var(--warning-bg)",
        color: "var(--warning)",
        nav: "fines"
      }
    ];

    const row = document.getElementById("dashboardKpiRow");
    row.innerHTML = cards
      .map(
        (c) => `
        <div class="col-6 col-md-4 col-xl-2">
          <div class="kpi-card" role="button" data-kpi-nav="${c.nav}">
            <div class="d-flex align-items-center justify-content-between">
              <div class="kpi-icon" style="background-color:${c.bg}; color:${c.color};">
                <i class="bi ${c.icon}"></i>
              </div>
              <i class="bi bi-arrow-up-right text-muted-custom text-xs"></i>
            </div>
            <div class="kpi-value">${c.value}</div>
            <div class="kpi-label">${c.label}</div>
            <div class="text-xs text-muted-custom mt-1">${c.sub}</div>
          </div>
        </div>`
      )
      .join("");

    row.querySelectorAll("[data-kpi-nav]").forEach((el) => {
      el.addEventListener("click", () => App.navigateTo(el.dataset.kpiNav));
    });
  }

  function renderCharts(monthlyIssues, monthlyReturns) {
    const isDark = document.documentElement.getAttribute("data-theme") === "dark";
    const gridColor = isDark ? "rgba(148, 163, 184, 0.14)" : "rgba(15, 37, 71, 0.08)";
    const textColor = isDark ? "#94a3b8" : "#64748b";

    const issueCtx = document.getElementById("monthlyIssueChart");
    if (issueChartInstance) issueChartInstance.destroy();
    if (typeof Chart !== "undefined" && issueCtx) {
      issueChartInstance = new Chart(issueCtx, {
        type: "bar",
        data: {
          labels: monthlyIssues.map((m) => m.label),
          datasets: [
            {
              label: "Books Issued",
              data: monthlyIssues.map((m) => m.count),
              backgroundColor: "#2563eb",
              borderRadius: 6,
              barThickness: 28
            }
          ]
        },
        options: {
          responsive: true,
          maintainAspectRatio: false,
          plugins: { legend: { display: false } },
          scales: {
            y: { beginAtZero: true, ticks: { stepSize: 1, color: textColor }, grid: { color: gridColor } },
            x: { ticks: { color: textColor }, grid: { display: false } }
          }
        }
      });
    }

    const returnCtx = document.getElementById("monthlyReturnChart");
    if (returnChartInstance) returnChartInstance.destroy();
    if (typeof Chart !== "undefined" && returnCtx) {
      returnChartInstance = new Chart(returnCtx, {
        type: "line",
        data: {
          labels: monthlyReturns.map((m) => m.label),
          datasets: [
            {
              label: "Books Returned",
              data: monthlyReturns.map((m) => m.count),
              borderColor: "#059669",
              backgroundColor: "rgba(5, 150, 105, 0.12)",
              fill: true,
              tension: 0.35,
              pointBackgroundColor: "#059669",
              pointRadius: 4
            }
          ]
        },
        options: {
          responsive: true,
          maintainAspectRatio: false,
          plugins: { legend: { display: false } },
          scales: {
            y: { beginAtZero: true, ticks: { stepSize: 1, color: textColor }, grid: { color: gridColor } },
            x: { ticks: { color: textColor }, grid: { display: false } }
          }
        }
      });
    }
  }

  function renderBottomWidgets(dash) {
    const overdueEl = document.getElementById("dashboardOverdueList");
    if (!dash.overdueAlerts || dash.overdueAlerts.length === 0) {
      overdueEl.innerHTML = `
        <div class="empty-state py-4">
          <div class="empty-state-icon"><i class="bi bi-check2-all"></i></div>
          <div class="fw-600 text-sm">No Overdue Books</div>
          <div class="text-xs">All active book loans are within their due dates.</div>
        </div>`;
    } else {
      overdueEl.innerHTML = dash.overdueAlerts
        .slice(0, 5)
        .map(
          (a) => `
          <div class="activity-item">
            <div class="activity-icon" style="background:var(--danger-bg); color:var(--danger);">
              <i class="bi bi-clock-history"></i>
            </div>
            <div class="flex-grow-1 min-w-0">
              <div class="fw-600 text-sm text-truncate">${App.escapeHtml(a.bookTitle)}</div>
              <div class="text-xs text-muted-custom">
                ${App.escapeHtml(a.memberName)} &bull; Due ${App.formatDate(a.dueDate)}
              </div>
            </div>
            <div class="text-end">
              <span class="status-badge status-danger">${a.overdueDays}d late</span>
              <div class="text-xs fw-600 text-danger mt-1">${App.formatCurrency(a.estimatedFine)}</div>
            </div>
          </div>`
        )
        .join("");
    }

    const recentBooksEl = document.getElementById("dashboardRecentBooks");
    recentBooksEl.innerHTML = (dash.recentBooks || [])
      .map(
        (b) => `
        <div class="activity-item">
          <img src="${App.escapeHtml(b.cover)}" alt="" class="book-cover-thumb" onerror="this.src='assets/images/cover-cs.svg'" />
          <div class="flex-grow-1 min-w-0">
            <div class="fw-600 text-sm text-truncate">${App.escapeHtml(b.title)}</div>
            <div class="text-xs text-muted-custom">${App.escapeHtml(b.author)} &bull; ${b.year}</div>
          </div>
          <span class="status-badge ${b.availableCopies > 0 ? "status-success" : "status-danger"}">
            ${b.availableCopies}/${b.totalCopies}
          </span>
        </div>`
      )
      .join("");

    const activityEl = document.getElementById("dashboardRecentActivity");
    const iconMap = {
      issue: { cls: "bi-journal-arrow-up", bg: "var(--blue-50)", fg: "var(--blue-600)" },
      return: { cls: "bi-journal-arrow-down", bg: "var(--success-bg)", fg: "var(--success)" },
      book: { cls: "bi-book", bg: "var(--info-bg)", fg: "var(--info)" },
      member: { cls: "bi-person-check", bg: "#f5f3ff", fg: "#6d28d9" },
      fine: { cls: "bi-cash-coin", bg: "var(--warning-bg)", fg: "var(--warning)" },
      category: { cls: "bi-tags", bg: "var(--blue-50)", fg: "var(--blue-600)" },
      settings: { cls: "bi-gear", bg: "var(--bg-subtle)", fg: "var(--text-secondary)" },
      auth: { cls: "bi-shield-check", bg: "var(--blue-50)", fg: "var(--blue-600)" }
    };

    activityEl.innerHTML = (dash.recentActivities || [])
      .slice(0, 5)
      .map((a) => {
        const meta = iconMap[a.type] || iconMap.book;
        return `
          <div class="activity-item">
            <div class="activity-icon" style="background:${meta.bg}; color:${meta.fg};">
              <i class="bi ${meta.cls}"></i>
            </div>
            <div class="flex-grow-1 min-w-0">
              <div class="d-flex justify-content-between gap-2">
                <span class="fw-600 text-sm">${App.escapeHtml(a.title)}</span>
                <span class="text-xs text-muted-custom">${App.timeAgo(a.timestamp)}</span>
              </div>
              <div class="text-xs text-muted-custom">${App.escapeHtml(a.detail)}</div>
            </div>
          </div>`;
      })
      .join("");
  }

  async function render() {
    try {
      const dash = await LibraryApi.getDashboard();
      App.updateBadgesAndNotificationsFromDashboard(dash);
      renderKPIs(dash.stats);
      renderCharts(dash.monthlyIssues, dash.monthlyReturns);
      renderBottomWidgets(dash);
    } catch (err) {
      App.showToast("Failed to load dashboard: " + err.message, "danger");
    }
  }

  App.registerPage("dashboard", render);

  return { render };
})();
