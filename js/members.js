/**
 * MembersModule - MySQL-backed Member CRUD, Status Toggle & Profile History
 */
const MembersModule = (function () {
  let currentPage = 1;
  const pageSize = 8;
  let cachedMembers = [];

  async function render() {
    const container = document.getElementById("membersTableContainer");
    App.showLoading(container, "Loading members...");

    try {
      const res = await LibraryApi.getMembers({
        search: document.getElementById("memberSearchInput").value.trim(),
        status: document.getElementById("memberStatusFilter").value,
        page: currentPage,
        limit: pageSize
      });

      const pageItems = res.items || [];
      cachedMembers = pageItems;
      const total = Number(res.total || 0);
      document.getElementById("memberCountSummary").textContent = `${total} member(s) found`;

      if (pageItems.length === 0) {
        container.innerHTML = `
          <div class="empty-state">
            <div class="empty-state-icon"><i class="bi bi-people"></i></div>
            <div class="fw-600">No Members Found</div>
            <div class="text-sm">Adjust your filters or register a new library member.</div>
          </div>`;
      } else {
        container.innerHTML = `
          <table class="table table-custom align-middle">
            <thead>
              <tr>
                <th>Member</th>
                <th>Contact</th>
                <th>Registered</th>
                <th>Active Loans</th>
                <th>Status</th>
                <th class="text-end">Actions</th>
              </tr>
            </thead>
            <tbody>
              ${pageItems
                .map(
                  (m) => `
                  <tr>
                    <td>
                      <div class="fw-600">${App.escapeHtml(m.fullName)}</div>
                      <div class="text-xs text-muted-custom">${App.escapeHtml(m.id)}</div>
                    </td>
                    <td>
                      <div class="text-sm">${App.escapeHtml(m.email)}</div>
                      <div class="text-xs text-muted-custom">${App.escapeHtml(m.phone)}</div>
                    </td>
                    <td>${App.formatDate(m.registrationDate)}</td>
                    <td>
                      <span class="fw-600">${m.activeLoansCount || 0}</span>
                      ${m.overdueLoansCount > 0 ? `<span class="status-badge status-danger ms-1">${m.overdueLoansCount} overdue</span>` : ""}
                    </td>
                    <td>
                      <span class="status-badge ${m.status === "Active" ? "status-success" : "status-neutral"}">
                        ${m.status}
                      </span>
                    </td>
                    <td class="text-end text-nowrap">
                      <button class="btn btn-sm btn-outline-secondary" data-member-view="${m.id}" title="View Profile & History">
                        <i class="bi bi-person-vcard"></i>
                      </button>
                      <button class="btn btn-sm btn-outline-secondary" data-member-edit="${m.id}" title="Edit Member">
                        <i class="bi bi-pencil"></i>
                      </button>
                      <button class="btn btn-sm btn-outline-secondary" data-member-toggle="${m.id}" data-current-status="${m.status}" title="${m.status === "Active" ? "Deactivate" : "Activate"}">
                        <i class="bi ${m.status === "Active" ? "bi-person-slash" : "bi-person-check"}"></i>
                      </button>
                      <button class="btn btn-sm btn-outline-danger" data-member-delete="${m.id}" title="Delete Member">
                        <i class="bi bi-trash"></i>
                      </button>
                    </td>
                  </tr>`
                )
                .join("")}
            </tbody>
          </table>`;
      }

      container.querySelectorAll("[data-member-view]").forEach((btn) => {
        btn.addEventListener("click", () => showProfile(btn.dataset.memberView));
      });
      container.querySelectorAll("[data-member-edit]").forEach((btn) => {
        btn.addEventListener("click", () => openMemberModal(btn.dataset.memberEdit));
      });
      container.querySelectorAll("[data-member-toggle]").forEach((btn) => {
        btn.addEventListener("click", async () => {
          const nextStatus = btn.dataset.currentStatus === "Active" ? "Inactive" : "Active";
          try {
            await LibraryApi.updateMember(btn.dataset.memberToggle, { status: nextStatus });
            App.showToast(`Member status updated to ${nextStatus}.`, "info");
            await App.refreshAll();
          } catch (err) {
            App.showToast(err.message, "danger");
          }
        });
      });
      container.querySelectorAll("[data-member-delete]").forEach((btn) => {
        btn.addEventListener("click", () => confirmDeleteMember(btn.dataset.memberDelete));
      });

      App.renderPagination(document.getElementById("membersPaginationBar"), total, currentPage, pageSize, (pg) => {
        currentPage = pg;
        render();
      });
    } catch (err) {
      App.showToast(err.message, "danger");
    }
  }

  async function showProfile(memberId) {
    const body = document.getElementById("memberProfileBody");
    App.showLoading(body, "Loading member profile...");
    bootstrap.Modal.getOrCreateInstance(document.getElementById("memberProfileModal")).show();

    try {
      const res = await LibraryApi.getMemberById(memberId);
      const member = res.member;
      const memberTxs = member.history || [];

      const historyRows =
        memberTxs.length === 0
          ? `<tr><td colspan="5" class="text-center text-muted-custom py-3">No borrowing history recorded yet.</td></tr>`
          : memberTxs
              .map((tx) => {
                const statusHtml =
                  tx.status === "Returned"
                    ? `<span class="status-badge status-success">Returned</span>`
                    : tx.overdueDays > 0
                    ? `<span class="status-badge status-danger">Overdue</span>`
                    : `<span class="status-badge status-info">Issued</span>`;
                return `
                  <tr>
                    <td><span class="fw-600">${App.escapeHtml(tx.id)}</span></td>
                    <td>${App.escapeHtml(tx.bookTitle)}</td>
                    <td>${App.formatDate(tx.issueDate)}</td>
                    <td>${App.formatDate(tx.dueDate)}</td>
                    <td>${statusHtml}</td>
                  </tr>`;
              })
              .join("");

      body.innerHTML = `
        <div class="d-flex flex-wrap justify-content-between align-items-start gap-3 pb-3 mb-3 border-bottom">
          <div>
            <h4 class="fw-700 mb-1">${App.escapeHtml(member.fullName)}</h4>
            <div class="text-sm text-muted-custom">
              ${App.escapeHtml(member.id)} &bull; ${App.escapeHtml(member.email)} &bull; ${App.escapeHtml(member.phone)}
            </div>
            <div class="text-xs text-muted-custom mt-1">
              <i class="bi bi-geo-alt me-1"></i>${App.escapeHtml(member.address)} &bull; Joined ${App.formatDate(member.registrationDate)}
            </div>
          </div>
          <span class="status-badge ${member.status === "Active" ? "status-success" : "status-neutral"}">${member.status}</span>
        </div>

        <div class="row g-2 mb-3">
          <div class="col-4">
            <div class="p-2 px-3 rounded-3 border" style="background: var(--bg-subtle);">
              <div class="text-xs text-muted-custom">Currently Issued</div>
              <div class="fw-700 fs-5">${member.activeLoansCount}</div>
            </div>
          </div>
          <div class="col-4">
            <div class="p-2 px-3 rounded-3 border" style="background: var(--bg-subtle);">
              <div class="text-xs text-muted-custom">Overdue Books</div>
              <div class="fw-700 fs-5 ${member.overdueLoansCount > 0 ? "text-danger" : ""}">${member.overdueLoansCount}</div>
            </div>
          </div>
          <div class="col-4">
            <div class="p-2 px-3 rounded-3 border" style="background: var(--bg-subtle);">
              <div class="text-xs text-muted-custom">Pending Fines</div>
              <div class="fw-700 fs-5 ${member.pendingFines > 0 ? "text-warning" : ""}">
                ${App.formatCurrency(member.pendingFines)}
              </div>
            </div>
          </div>
        </div>

        <h6 class="fw-600 mb-2">Borrowing History (${memberTxs.length})</h6>
        <div class="table-responsive border rounded-3">
          <table class="table table-custom mb-0">
            <thead>
              <tr>
                <th>Issue ID</th>
                <th>Book</th>
                <th>Issued</th>
                <th>Due</th>
                <th>Status</th>
              </tr>
            </thead>
            <tbody>${historyRows}</tbody>
          </table>
        </div>`;
    } catch (err) {
      body.innerHTML = `<div class="alert alert-danger">${App.escapeHtml(err.message)}</div>`;
    }
  }

  async function openMemberModal(memberId = null) {
    const form = document.getElementById("memberForm");
    form.reset();
    form.classList.remove("was-validated");

    if (memberId) {
      let m = cachedMembers.find((x) => x.id === memberId);
      if (!m) {
        const res = await LibraryApi.getMemberById(memberId);
        m = res.member;
      }
      document.getElementById("memberModalTitle").textContent = `Edit Member (${m.id})`;
      document.getElementById("memberFormId").value = m.id;
      document.getElementById("memberNameInput").value = m.fullName;
      document.getElementById("memberEmailInput").value = m.email;
      document.getElementById("memberPhoneInput").value = m.phone;
      document.getElementById("memberStatusInput").value = m.status;
      document.getElementById("memberAddressInput").value = m.address;
    } else {
      document.getElementById("memberModalTitle").textContent = "Register New Member";
      document.getElementById("memberFormId").value = "";
      document.getElementById("memberStatusInput").value = "Active";
    }

    bootstrap.Modal.getOrCreateInstance(document.getElementById("memberModal")).show();
  }

  function confirmDeleteMember(memberId) {
    const m = cachedMembers.find((x) => x.id === memberId);
    const label = m ? `'${m.fullName}' (${m.id})` : memberId;
    App.confirm({
      title: "Delete Member",
      message: `Remove ${label}? Members with active issued books cannot be deleted.`,
      confirmText: "Delete Member",
      variant: "danger",
      onConfirm: async () => {
        try {
          const res = await LibraryApi.deleteMember(memberId);
          App.showToast(res.message || `Member ${label} removed.`, "success");
          await App.refreshAll();
        } catch (err) {
          App.showToast(err.message, "danger");
        }
      }
    });
  }

  function init() {
    document.getElementById("openAddMemberBtn").addEventListener("click", () => openMemberModal());

    ["memberSearchInput", "memberStatusFilter"].forEach((id) => {
      document.getElementById(id).addEventListener("input", () => {
        currentPage = 1;
        render();
      });
    });

    document.getElementById("memberForm").addEventListener("submit", async (e) => {
      e.preventDefault();
      const form = e.target;
      if (!form.checkValidity()) {
        form.classList.add("was-validated");
        return;
      }

      const id = document.getElementById("memberFormId").value;
      const payload = {
        fullName: document.getElementById("memberNameInput").value,
        email: document.getElementById("memberEmailInput").value,
        phone: document.getElementById("memberPhoneInput").value,
        status: document.getElementById("memberStatusInput").value,
        address: document.getElementById("memberAddressInput").value
      };

      try {
        if (id) {
          await LibraryApi.updateMember(id, payload);
          App.showToast("Member profile updated.", "success");
        } else {
          await LibraryApi.createMember(payload);
          App.showToast("New member registered.", "success");
        }
        bootstrap.Modal.getInstance(document.getElementById("memberModal")).hide();
        await App.refreshAll();
      } catch (err) {
        App.showToast(err.message, "danger");
      }
    });
  }

  document.addEventListener("DOMContentLoaded", init);
  App.registerPage("members", render);

  return { render, showProfile };
})();
