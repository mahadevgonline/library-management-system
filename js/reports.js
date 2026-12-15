/**
 * ReportsModule - MySQL-backed Reports, Filtering, Server CSV Export & Print
 */
const ReportsModule = (function () {
  let currentParams = {};

  async function populateCategoryFilter() {
    const select = document.getElementById("reportCategoryFilter");
    const prev = select.value;
    const res = await LibraryApi.getCategories();
    const cats = res.items || [];
    select.innerHTML =
      `<option value="">All Categories</option>` +
      cats.map((c) => `<option value="${c.id}">${App.escapeHtml(c.name)}</option>`).join("");
    select.value = prev;
  }

  async function render() {
    const container = document.getElementById("reportTableContainer");
    App.showLoading(container, "Generating report...");

    try {
      await populateCategoryFilter();
      currentParams = {
        type: document.getElementById("reportTypeSelect").value,
        categoryId: document.getElementById("reportCategoryFilter").value,
        from: document.getElementById("reportDateFrom").value,
        to: document.getElementById("reportDateTo").value
      };

      const dataset = await LibraryApi.getReport(currentParams);
      document.getElementById("reportHeading").textContent = dataset.title;
      document.getElementById("reportMetaInfo").textContent = `Generated on ${App.formatDate(LibraryApi.todayISO())}`;
      document.getElementById("reportRowCount").textContent = `${dataset.rows.length} record(s)`;

      if (dataset.rows.length === 0) {
        container.innerHTML = `
          <div class="empty-state">
            <div class="empty-state-icon"><i class="bi bi-file-earmark-x"></i></div>
            <div class="fw-600">No Matching Records</div>
            <div class="text-sm">Try clearing the date or category filters to view records.</div>
          </div>`;
        return;
      }

      container.innerHTML = `
        <table class="table table-custom align-middle">
          <thead>
            <tr>
              ${dataset.headers.map((h) => `<th>${App.escapeHtml(h)}</th>`).join("")}
            </tr>
          </thead>
          <tbody>
            ${dataset.rows
              .map(
                (row) => `
                <tr>
                  ${row.map((cell) => `<td>${App.escapeHtml(cell)}</td>`).join("")}
                </tr>`
              )
              .join("")}
          </tbody>
        </table>`;
    } catch (err) {
      App.showToast(err.message, "danger");
    }
  }

  function exportCSV() {
    const url = LibraryApi.getReportCsvUrl(currentParams);
    window.open(url, "_blank");
    App.showToast("Downloading CSV report...", "success");
  }

  function init() {
    ["reportTypeSelect", "reportCategoryFilter", "reportDateFrom", "reportDateTo"].forEach((id) => {
      document.getElementById(id).addEventListener("change", render);
    });

    document.getElementById("resetReportFiltersBtn").addEventListener("click", () => {
      document.getElementById("reportCategoryFilter").value = "";
      document.getElementById("reportDateFrom").value = "";
      document.getElementById("reportDateTo").value = "";
      render();
    });

    document.getElementById("exportCsvBtn").addEventListener("click", exportCSV);
    document.getElementById("printReportBtn").addEventListener("click", () => window.print());
  }

  document.addEventListener("DOMContentLoaded", init);
  App.registerPage("reports", render);

  return { render };
})();
