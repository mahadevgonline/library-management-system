/**
 * TransactionsModule - MySQL-backed Issue Books & Return Books Workflows
 */
const TransactionsModule = (function () {
  let issueHistoryPage = 1;
  const issueHistoryPageSize = 7;
  let cachedMembers = [];
  let cachedBooks = [];
  let cachedActiveIssues = [];

  // ---------------- ISSUE BOOKS ----------------
  async function populateIssueSelects() {
    const [membersRes, booksRes] = await Promise.all([
      LibraryApi.getMembers(),
      LibraryApi.getBooks()
    ]);

    cachedMembers = membersRes.items || [];
    cachedBooks = booksRes.items || [];

    const settings = App.getSettingsCache();
    document.getElementById("issuePolicyBadge").textContent =
      `Max ${settings.maxBorrowLimit} books • ${settings.defaultBorrowDays} days loan`;

    const memberSelect = document.getElementById("issueMemberSelect");
    const prevMember = memberSelect.value;
    memberSelect.innerHTML =
      `<option value="">-- Choose a member --</option>` +
      cachedMembers
        .map((m) => {
          const activeCount = m.activeLoansCount || 0;
          const tag = m.status !== "Active" ? " [Inactive]" : ` (${activeCount}/${settings.maxBorrowLimit} loans)`;
          return `<option value="${m.id}">${App.escapeHtml(m.fullName)} (${m.id})${tag}</option>`;
        })
        .join("");
    if (prevMember) memberSelect.value = prevMember;

    populateBookDropdown();
    updateIssueMemberHint();
    updateIssueBookHint();
  }

  function populateBookDropdown() {
    const query = document.getElementById("issueBookSearch").value.trim().toLowerCase();
    const books = cachedBooks.filter(
      (b) =>
        !query ||
        b.title.toLowerCase().includes(query) ||
        b.author.toLowerCase().includes(query) ||
        b.isbn.toLowerCase().includes(query) ||
        b.id.toLowerCase().includes(query)
    );

    const bookSelect = document.getElementById("issueBookSelect");
    const prevBook = bookSelect.value;
    bookSelect.innerHTML =
      `<option value="">-- Select a book (${books.length} matching) --</option>` +
      books
        .map(
          (b) =>
            `<option value="${b.id}">${App.escapeHtml(b.title)} — ${App.escapeHtml(b.author)} [${b.availableCopies}/${b.totalCopies} avail.]</option>`
        )
        .join("");
    if (prevBook && books.some((b) => b.id === prevBook)) {
      bookSelect.value = prevBook;
    }
  }

  function updateIssueMemberHint() {
    const memberId = document.getElementById("issueMemberSelect").value;
    const hintEl = document.getElementById("issueMemberInfo");
    if (!memberId) {
      hintEl.innerHTML = "";
      return;
    }
    const member = cachedMembers.find((m) => m.id === memberId);
    const settings = App.getSettingsCache();
    const activeCount = member ? member.activeLoansCount || 0 : 0;
    if (!member) return;

    if (member.status !== "Active") {
      hintEl.innerHTML = `<span class="text-danger fw-600"><i class="bi bi-x-circle me-1"></i>Inactive member — borrowing disabled.</span>`;
    } else if (activeCount >= Number(settings.maxBorrowLimit)) {
      hintEl.innerHTML = `<span class="text-warning fw-600"><i class="bi bi-exclamation-triangle me-1"></i>Borrowing limit reached (${activeCount}/${settings.maxBorrowLimit}).</span>`;
    } else {
      hintEl.innerHTML = `<span class="text-success"><i class="bi bi-check-circle me-1"></i>Eligible • Active loans: ${activeCount}/${settings.maxBorrowLimit}</span>`;
    }
  }

  function updateIssueBookHint() {
    const bookId = document.getElementById("issueBookSelect").value;
    const hintEl = document.getElementById("issueBookInfo");
    if (!bookId) {
      hintEl.innerHTML = "";
      return;
    }
    const book = cachedBooks.find((b) => b.id === bookId);
    if (!book) return;
    if (book.availableCopies <= 0) {
      hintEl.innerHTML = `<span class="text-danger fw-600"><i class="bi bi-x-circle me-1"></i>Unavailable (0/${book.totalCopies} copies available).</span>`;
    } else {
      hintEl.innerHTML = `<span class="text-success"><i class="bi bi-book me-1"></i>${book.availableCopies} of ${book.totalCopies} copies available • ISBN ${App.escapeHtml(book.isbn)}</span>`;
    }
  }

  function syncDefaultDates() {
    const settings = App.getSettingsCache();
    const issueInput = document.getElementById("issueDateInput");
    const dueInput = document.getElementById("dueDateInput");
    if (!issueInput.value) {
      issueInput.value = LibraryApi.todayISO();
    }
    dueInput.value = LibraryApi.addDays(issueInput.value, settings.defaultBorrowDays || 14);
  }

  async function renderIssueHistory() {
    const container = document.getElementById("issueHistoryTableContainer");
    App.showLoading(container, "Loading issue history...");

    try {
      const q = document.getElementById("issueHistorySearch").value.trim();
      const res = await LibraryApi.getIssues({
        search: q,
        page: issueHistoryPage,
        limit: issueHistoryPageSize
      });

      const pageItems = res.items || [];
      const total = Number(res.total || 0);

      if (pageItems.length === 0) {
        container.innerHTML = `
          <div class="empty-state py-4">
            <div class="empty-state-icon"><i class="bi bi-journal-text"></i></div>
            <div class="fw-600">No Issue Transactions</div>
          </div>`;
      } else {
        container.innerHTML = `
          <table class="table table-custom align-middle">
            <thead>
              <tr>
                <th>Issue ID</th>
                <th>Book &amp; Member</th>
                <th>Issue / Due</th>
                <th>Status</th>
              </tr>
            </thead>
            <tbody>
              ${pageItems
                .map((t) => {
                  const badge =
                    t.status === "Returned"
                      ? `<span class="status-badge status-success">Returned</span>`
                      : t.isOverdue
                      ? `<span class="status-badge status-danger">Overdue</span>`
                      : `<span class="status-badge status-info">Issued</span>`;
                  return `
                    <tr>
                      <td class="fw-600 text-sm">${App.escapeHtml(t.id)}</td>
                      <td>
                        <div class="fw-600 text-sm">${App.escapeHtml(t.bookTitle)}</div>
                        <div class="text-xs text-muted-custom">${App.escapeHtml(t.memberName)}</div>
                      </td>
                      <td>
                        <div class="text-xs">Issued: ${App.formatDate(t.issueDate)}</div>
                        <div class="text-xs ${t.isOverdue ? "text-danger fw-600" : "text-muted-custom"}">Due: ${App.formatDate(t.dueDate)}</div>
                      </td>
                      <td>${badge}</td>
                    </tr>`;
                })
                .join("")}
            </tbody>
          </table>`;
      }

      App.renderPagination(
        document.getElementById("issueHistoryPagination"),
        total,
        issueHistoryPage,
        issueHistoryPageSize,
        (pg) => {
          issueHistoryPage = pg;
          renderIssueHistory();
        }
      );
    } catch (err) {
      App.showToast(err.message, "danger");
    }
  }

  async function renderIssuePage() {
    try {
      await populateIssueSelects();
      syncDefaultDates();
      await renderIssueHistory();
    } catch (err) {
      App.showToast(err.message, "danger");
    }
  }

  // ---------------- RETURN BOOKS ----------------
  async function renderReturnPage() {
    const activeContainer = document.getElementById("activeIssuedTableContainer");
    const completedContainer = document.getElementById("completedReturnsTableContainer");
    App.showLoading(activeContainer, "Loading active issued books...");

    try {
      const q = document.getElementById("returnSearchInput").value.trim();
      const filter = document.getElementById("returnFilterSelect").value;
      const rate = Number(App.getSettingsCache().finePerDay || 10);

      const overdueParam = filter === "overdue" ? "true" : filter === "ontime" ? "false" : "";
      const [issuesRes, returnsRes] = await Promise.all([
        LibraryApi.getIssues({ status: "Issued", search: q, overdue: overdueParam }),
        LibraryApi.getReturns()
      ]);

      const activeIssued = issuesRes.items || [];
      cachedActiveIssues = activeIssued;

      if (activeIssued.length === 0) {
        activeContainer.innerHTML = `
          <div class="empty-state py-4">
            <div class="empty-state-icon"><i class="bi bi-check2-circle"></i></div>
            <div class="fw-600">No Matching Active Issues</div>
            <div class="text-sm">All issued books matching your search have been returned.</div>
          </div>`;
      } else {
        activeContainer.innerHTML = `
          <table class="table table-custom align-middle">
            <thead>
              <tr>
                <th>Issue ID</th>
                <th>Member</th>
                <th>Book</th>
                <th>Issue Date</th>
                <th>Due Date</th>
                <th>Overdue / Fine</th>
                <th class="text-end">Action</th>
              </tr>
            </thead>
            <tbody>
              ${activeIssued
                .map((t) => {
                  const days = Number(t.overdueDays || 0);
                  const fine = days * rate;
                  return `
                    <tr>
                      <td class="fw-600">${App.escapeHtml(t.id)}</td>
                      <td>
                        <div class="fw-600">${App.escapeHtml(t.memberName)}</div>
                        <div class="text-xs text-muted-custom">${App.escapeHtml(t.memberId)}</div>
                      </td>
                      <td>
                        <div class="fw-600">${App.escapeHtml(t.bookTitle)}</div>
                        <div class="text-xs text-muted-custom">${App.escapeHtml(t.isbn)}</div>
                      </td>
                      <td>${App.formatDate(t.issueDate)}</td>
                      <td class="${days > 0 ? "text-danger fw-600" : ""}">${App.formatDate(t.dueDate)}</td>
                      <td>
                        ${
                          days > 0
                            ? `<span class="status-badge status-danger">${days}d overdue • ${App.formatCurrency(fine)}</span>`
                            : `<span class="status-badge status-success">On Time</span>`
                        }
                      </td>
                      <td class="text-end">
                        <button class="btn btn-sm btn-primary" data-return-tx="${t.id}">
                          <i class="bi bi-box-arrow-in-down"></i> Return
                        </button>
                      </td>
                    </tr>`;
                })
                .join("")}
            </tbody>
          </table>`;
      }

      activeContainer.querySelectorAll("[data-return-tx]").forEach((btn) => {
        btn.addEventListener("click", () => openReturnModal(btn.dataset.returnTx));
      });

      const returned = returnsRes.items || [];
      document.getElementById("completedReturnCount").textContent = `${returned.length} completed return(s)`;

      if (returned.length === 0) {
        completedContainer.innerHTML = `<div class="p-4 text-center text-sm text-muted-custom">No completed returns recorded yet.</div>`;
      } else {
        completedContainer.innerHTML = `
          <table class="table table-custom align-middle">
            <thead>
              <tr>
                <th>Issue ID</th>
                <th>Member</th>
                <th>Book</th>
                <th>Issued</th>
                <th>Due Date</th>
                <th>Returned On</th>
                <th>Fine</th>
              </tr>
            </thead>
            <tbody>
              ${returned
                .slice(0, 15)
                .map((r) => {
                  const fineBadge = r.fineId
                    ? `<span class="status-badge ${r.fineStatus === "Paid" ? "status-success" : "status-warning"}">${App.formatCurrency(r.fineAmount)} (${r.fineStatus})</span>`
                    : `<span class="text-xs text-muted-custom">None</span>`;
                  return `
                    <tr>
                      <td class="fw-600">${App.escapeHtml(r.issueId)}</td>
                      <td>${App.escapeHtml(r.memberName)}</td>
                      <td>${App.escapeHtml(r.bookTitle)}</td>
                      <td>${App.formatDate(r.issueDate)}</td>
                      <td>${App.formatDate(r.dueDate)}</td>
                      <td>${App.formatDate(r.returnDate)}</td>
                      <td>${fineBadge}</td>
                    </tr>`;
                })
                .join("")}
            </tbody>
          </table>`;
      }
    } catch (err) {
      App.showToast(err.message, "danger");
    }
  }

  async function openReturnModal(txId) {
    let tx = cachedActiveIssues.find((t) => t.id === txId);
    if (!tx) {
      try {
        const res = await LibraryApi.getIssueById(txId);
        tx = res.issue;
      } catch (err) {
        App.showToast(err.message, "danger");
        return;
      }
    }

    if (!tx || tx.status === "Returned") {
      App.showToast("Transaction is already returned or invalid.", "warning");
      return;
    }

    const rate = Number(App.getSettingsCache().finePerDay || 10);
    const today = LibraryApi.todayISO();
    const overdueDays = Math.max(0, LibraryApi.diffDays(today, tx.dueDate));
    const fineAmount = overdueDays * rate;

    document.getElementById("returnModalBody").innerHTML = `
      <input type="hidden" id="returnModalTxId" value="${tx.id}" />
      <div class="p-3 rounded-3 border mb-3" style="background: var(--bg-subtle);">
        <div class="fw-700">${App.escapeHtml(tx.bookTitle)}</div>
        <div class="text-sm text-muted-custom mb-2">Borrower: ${App.escapeHtml(tx.memberName)} (${tx.id})</div>
        <div class="row g-2 text-xs">
          <div class="col-6"><strong>Issue Date:</strong> ${App.formatDate(tx.issueDate)}</div>
          <div class="col-6"><strong>Due Date:</strong> ${App.formatDate(tx.dueDate)}</div>
        </div>
      </div>

      <div class="mb-3">
        <label class="form-label" for="returnDateInput">Return Date</label>
        <input type="date" class="form-control" id="returnDateInput" value="${today}" min="${tx.issueDate}" required />
      </div>

      <div id="returnFinePreview" class="p-3 rounded-3 border ${fineAmount > 0 ? "border-danger-subtle bg-danger-subtle" : ""}">
        ${
          fineAmount > 0
            ? `<div class="d-flex justify-content-between align-items-center mb-2">
                 <span class="fw-600 text-danger">Overdue: ${overdueDays} day(s) &times; ${App.formatCurrency(rate)}/day</span>
                 <span class="fw-700 fs-5 text-danger">${App.formatCurrency(fineAmount)}</span>
               </div>
               <div class="form-check">
                 <input class="form-check-input" type="checkbox" id="markFinePaidOnReturn" checked />
                 <label class="form-check-label text-sm" for="markFinePaidOnReturn">Mark fine as Paid immediately</label>
               </div>
               <div class="mt-2" id="returnPayMethodWrap">
                 <select class="form-select form-select-sm" id="returnPayMethod">
                   <option value="Cash">Cash</option>
                   <option value="UPI">UPI</option>
                   <option value="Card">Card</option>
                 </select>
               </div>`
            : `<div class="text-success fw-600 text-sm"><i class="bi bi-check-circle me-1"></i>Returned on time — No overdue fine applicable.</div>`
        }
      </div>`;

    const retDateInput = document.getElementById("returnDateInput");
    retDateInput.addEventListener("change", () => {
      const days = Math.max(0, LibraryApi.diffDays(retDateInput.value, tx.dueDate));
      const amt = days * rate;
      const preview = document.getElementById("returnFinePreview");
      if (amt > 0) {
        preview.className = "p-3 rounded-3 border border-danger-subtle bg-danger-subtle";
        preview.innerHTML = `
          <div class="d-flex justify-content-between align-items-center mb-2">
            <span class="fw-600 text-danger">Overdue: ${days} day(s) &times; ${App.formatCurrency(rate)}/day</span>
            <span class="fw-700 fs-5 text-danger">${App.formatCurrency(amt)}</span>
          </div>
          <div class="form-check">
            <input class="form-check-input" type="checkbox" id="markFinePaidOnReturn" checked />
            <label class="form-check-label text-sm" for="markFinePaidOnReturn">Mark fine as Paid immediately</label>
          </div>
          <div class="mt-2" id="returnPayMethodWrap">
            <select class="form-select form-select-sm" id="returnPayMethod">
              <option value="Cash">Cash</option>
              <option value="UPI">UPI</option>
              <option value="Card">Card</option>
            </select>
          </div>`;
      } else {
        preview.className = "p-3 rounded-3 border";
        preview.innerHTML = `<div class="text-success fw-600 text-sm"><i class="bi bi-check-circle me-1"></i>Returned on time — No overdue fine applicable.</div>`;
      }
    });

    bootstrap.Modal.getOrCreateInstance(document.getElementById("returnModal")).show();
  }

  function init() {
    document.getElementById("issueMemberSelect").addEventListener("change", updateIssueMemberHint);
    document.getElementById("issueBookSelect").addEventListener("change", updateIssueBookHint);
    document.getElementById("issueBookSearch").addEventListener("input", populateBookDropdown);

    document.getElementById("issueDateInput").addEventListener("change", (e) => {
      const settings = App.getSettingsCache();
      if (e.target.value) {
        document.getElementById("dueDateInput").value = LibraryApi.addDays(
          e.target.value,
          settings.defaultBorrowDays || 14
        );
      }
    });

    document.getElementById("issueBookForm").addEventListener("submit", async (e) => {
      e.preventDefault();
      const alertBox = document.getElementById("issueValidationAlert");
      alertBox.classList.add("d-none");

      const memberId = document.getElementById("issueMemberSelect").value;
      const bookId = document.getElementById("issueBookSelect").value;
      const issueDate = document.getElementById("issueDateInput").value;
      const dueDate = document.getElementById("dueDateInput").value;
      const remarks = document.getElementById("issueRemarksInput").value;

      if (!memberId || !bookId) {
        alertBox.textContent = "Please select both a registered member and a book.";
        alertBox.classList.remove("d-none");
        return;
      }

      try {
        const res = await LibraryApi.createIssue({ memberId, bookId, issueDate, dueDate, remarks });
        App.showToast(`Book issued successfully (${res.transaction.id}).`, "success");
        document.getElementById("issueRemarksInput").value = "";
        document.getElementById("issueBookSearch").value = "";
        document.getElementById("issueBookSelect").value = "";
        await App.refreshAll();
      } catch (err) {
        alertBox.textContent = err.message;
        alertBox.classList.remove("d-none");
        App.showToast(err.message, "danger");
      }
    });

    document.getElementById("issueHistorySearch").addEventListener("input", () => {
      issueHistoryPage = 1;
      renderIssueHistory();
    });

    ["returnSearchInput", "returnFilterSelect"].forEach((id) => {
      document.getElementById(id).addEventListener("input", renderReturnPage);
    });

    document.getElementById("returnConfirmForm").addEventListener("submit", async (e) => {
      e.preventDefault();
      const txId = document.getElementById("returnModalTxId").value;
      const returnDate = document.getElementById("returnDateInput").value;
      const paidCheckbox = document.getElementById("markFinePaidOnReturn");
      const payMethod = document.getElementById("returnPayMethod");

      try {
        await LibraryApi.processReturn({
          issueId: txId,
          returnDate,
          markFinePaid: paidCheckbox ? paidCheckbox.checked : false,
          paymentMethod: payMethod ? payMethod.value : "Cash"
        });
        bootstrap.Modal.getInstance(document.getElementById("returnModal")).hide();
        App.showToast(`Book returned (${txId}). Inventory updated.`, "success");
        await App.refreshAll();
      } catch (err) {
        App.showToast(err.message, "danger");
      }
    });
  }

  document.addEventListener("DOMContentLoaded", init);
  App.registerPage("issue", renderIssuePage);
  App.registerPage("return", renderReturnPage);

  return { renderIssuePage, renderReturnPage, openReturnModal };
})();
