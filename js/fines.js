/**
 * FinesModule - MySQL-backed Overdue Fine Tracking, Payment Recording & History
 */
const FinesModule = (function () {
  let activeTab = "unpaid";
  let cachedFines = [];

  function renderSummaryCards(summary) {
    document.getElementById("fineRateDisplayBadge").textContent = `Rate: ${App.formatCurrency(summary.fineRate)} / day`;

    const cards = [
      {
        label: "Total Fines Collected",
        value: App.formatCurrency(summary.collectedFines),
        sub: "Settled & verified payments",
        color: "var(--success)",
        bg: "var(--success-bg)",
        icon: "bi-check-circle-fill"
      },
      {
        label: "Unpaid Fines (Returned)",
        value: App.formatCurrency(summary.unpaidFinalized),
        sub: "Pending collection from returned loans",
        color: "var(--warning)",
        bg: "var(--warning-bg)",
        icon: "bi-hourglass-split"
      },
      {
        label: "Accruing Overdue Fines",
        value: App.formatCurrency(summary.accruingAmount),
        sub: "Live charges on active overdue books",
        color: "var(--danger)",
        bg: "var(--danger-bg)",
        icon: "bi-exclamation-octagon-fill"
      }
    ];

    document.getElementById("finesSummaryRow").innerHTML = cards
      .map(
        (c) => `
        <div class="col-md-4">
          <div class="kpi-card">
            <div class="d-flex align-items-center justify-content-between">
              <span class="kpi-label">${c.label}</span>
              <div class="kpi-icon" style="background:${c.bg}; color:${c.color}; width:36px; height:36px; font-size:1rem;">
                <i class="bi ${c.icon}"></i>
              </div>
            </div>
            <div class="kpi-value">${c.value}</div>
            <div class="text-xs text-muted-custom mt-1">${c.sub}</div>
          </div>
        </div>`
      )
      .join("");
  }

  async function render() {
    const container = document.getElementById("finesTableContainer");
    App.showLoading(container, "Loading fine records...");

    try {
      const q = document.getElementById("fineSearchInput").value.trim();
      const res = await LibraryApi.getFines({ status: activeTab, search: q });
      renderSummaryCards(res.summary);

      const rows = res.items || [];
      cachedFines = rows;

      if (rows.length === 0) {
        container.innerHTML = `
          <div class="empty-state py-4">
            <div class="empty-state-icon"><i class="bi bi-cash-coin"></i></div>
            <div class="fw-600">No Fine Records Found</div>
            <div class="text-sm">There are no records matching this filter.</div>
          </div>`;
        return;
      }

      container.innerHTML = `
        <table class="table table-custom align-middle">
          <thead>
            <tr>
              <th>Fine / Ref ID</th>
              <th>Member</th>
              <th>Book</th>
              <th>Overdue Days</th>
              <th>Amount</th>
              <th>Status</th>
              <th>Payment Info</th>
              <th class="text-end">Action</th>
            </tr>
          </thead>
          <tbody>
            ${rows
              .map((r) => {
                let statusBadge = `<span class="status-badge status-success">Paid</span>`;
                if (r.status === "Unpaid") statusBadge = `<span class="status-badge status-warning">Unpaid</span>`;
                if (r.status === "Accruing") statusBadge = `<span class="status-badge status-danger">Accruing (Not Returned)</span>`;

                let actionHtml = `<span class="text-xs text-muted-custom">Settled</span>`;
                if (r.status === "Unpaid") {
                  actionHtml = `<button class="btn btn-sm btn-success" data-pay-fine="${r.id}"><i class="bi bi-check2"></i> Mark Paid</button>`;
                } else if (r.status === "Accruing") {
                  actionHtml = `<button class="btn btn-sm btn-outline-primary" data-return-from-fine="${r.transactionId}"><i class="bi bi-box-arrow-in-down"></i> Return &amp; Settle</button>`;
                }

                return `
                  <tr>
                    <td>
                      <div class="fw-600">${App.escapeHtml(r.id)}</div>
                      <div class="text-xs text-muted-custom">Tx: ${App.escapeHtml(r.transactionId)}</div>
                    </td>
                    <td>${App.escapeHtml(r.memberName)}</td>
                    <td>${App.escapeHtml(r.bookTitle)}</td>
                    <td>${r.overdueDays} day(s)</td>
                    <td class="fw-700">${App.formatCurrency(r.amount)}</td>
                    <td>${statusBadge}</td>
                    <td class="text-xs text-muted-custom">
                      ${
                        r.status === "Paid"
                          ? `${App.formatDate(r.paidAt)} via ${App.escapeHtml(r.paymentMethod || "Cash")}`
                          : r.status === "Accruing"
                          ? `Due ${App.formatDate(r.dueDate)}`
                          : `Recorded ${App.formatDate(r.createdAt)}`
                      }
                    </td>
                    <td class="text-end">${actionHtml}</td>
                  </tr>`;
              })
              .join("")}
          </tbody>
        </table>`;

      container.querySelectorAll("[data-pay-fine]").forEach((btn) => {
        btn.addEventListener("click", () => openPayModal(btn.dataset.payFine));
      });
      container.querySelectorAll("[data-return-from-fine]").forEach((btn) => {
        btn.addEventListener("click", () => TransactionsModule.openReturnModal(btn.dataset.returnFromFine));
      });
    } catch (err) {
      App.showToast(err.message, "danger");
    }
  }

  function openPayModal(fineId) {
    const fine = cachedFines.find((f) => f.id === fineId);
    if (!fine) return;

    document.getElementById("finePayBody").innerHTML = `
      <input type="hidden" id="finePayIdInput" value="${fine.id}" />
      <div class="p-3 rounded-3 border mb-3" style="background: var(--bg-subtle);">
        <div class="text-xs text-muted-custom mb-1">Fine Reference: ${fine.id} (${fine.transactionId})</div>
        <div class="fw-700">${App.escapeHtml(fine.memberName)}</div>
        <div class="text-sm text-muted-custom mb-2">${App.escapeHtml(fine.bookTitle)}</div>
        <div class="fs-5 fw-700 text-success">Amount Due: ${App.formatCurrency(fine.amount)}</div>
      </div>
      <div class="mb-0">
        <label class="form-label" for="finePayMethodSelect">Payment Method</label>
        <select class="form-select" id="finePayMethodSelect">
          <option value="Cash">Cash</option>
          <option value="UPI">UPI</option>
          <option value="Card">Debit / Credit Card</option>
        </select>
      </div>`;

    bootstrap.Modal.getOrCreateInstance(document.getElementById("finePayModal")).show();
  }

  function init() {
    document.querySelectorAll("[data-fine-tab]").forEach((tabBtn) => {
      tabBtn.addEventListener("click", () => {
        activeTab = tabBtn.dataset.fineTab;
        document.querySelectorAll("[data-fine-tab]").forEach((b) => b.classList.remove("active"));
        tabBtn.classList.add("active");
        render();
      });
    });

    document.getElementById("fineSearchInput").addEventListener("input", render);

    document.getElementById("finePayForm").addEventListener("submit", async (e) => {
      e.preventDefault();
      const fineId = document.getElementById("finePayIdInput").value;
      const paymentMethod = document.getElementById("finePayMethodSelect").value;
      try {
        await LibraryApi.payFine({ fineId, paymentMethod });
        bootstrap.Modal.getInstance(document.getElementById("finePayModal")).hide();
        App.showToast(`Fine ${fineId} marked as Paid.`, "success");
        await App.refreshAll();
      } catch (err) {
        App.showToast(err.message, "danger");
      }
    });
  }

  document.addEventListener("DOMContentLoaded", init);
  App.registerPage("fines", render);

  return { render };
})();
