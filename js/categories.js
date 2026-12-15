/**
 * CategoriesModule - MySQL-backed Category CRUD, Book Counts & Browser
 */
const CategoriesModule = (function () {
  let cachedCategories = [];

  async function render() {
    const grid = document.getElementById("categoriesGrid");
    grid.innerHTML = `<div class="col-12 surface-card"><div class="text-center py-5 text-muted-custom"><div class="spinner-border spinner-border-sm text-primary me-2"></div>Loading categories...</div></div>`;

    try {
      const res = await LibraryApi.getCategories();
      const categories = res.items || [];
      cachedCategories = categories;

      if (categories.length === 0) {
        grid.innerHTML = `
          <div class="col-12">
            <div class="surface-card empty-state">
              <div class="empty-state-icon"><i class="bi bi-tags"></i></div>
              <div class="fw-600">No Categories Created</div>
              <div class="text-sm">Add categories to organize your book catalog.</div>
            </div>
          </div>`;
        return;
      }

      grid.innerHTML = categories
        .map(
          (c) => `
          <div class="col-md-6 col-xl-4">
            <div class="category-card d-flex flex-column">
              <div class="d-flex align-items-start justify-content-between gap-2 mb-2">
                <div class="d-flex align-items-center gap-2">
                  <span class="rounded-circle d-inline-block" style="width:12px;height:12px;background:${App.escapeHtml(c.color || "#2563eb")};"></span>
                  <h3 class="fs-6 fw-700 mb-0">${App.escapeHtml(c.name)}</h3>
                </div>
                <span class="status-badge status-info">${c.bookCount} title(s)</span>
              </div>
              <p class="text-sm text-muted-custom flex-grow-1 mb-3">
                ${App.escapeHtml(c.description || "No description provided.")}
              </p>
              <div class="d-flex align-items-center justify-content-between pt-2 border-top text-xs text-muted-custom">
                <span>${c.availableCopies} of ${c.totalCopies} copies available</span>
                <div class="btn-group btn-group-sm">
                  <button class="btn btn-outline-secondary" data-cat-view="${c.id}" title="View Books">
                    <i class="bi bi-journal-text"></i> Books
                  </button>
                  <button class="btn btn-outline-secondary" data-cat-edit="${c.id}" title="Edit Category">
                    <i class="bi bi-pencil"></i>
                  </button>
                  <button class="btn btn-outline-danger" data-cat-delete="${c.id}" title="Delete Category">
                    <i class="bi bi-trash"></i>
                  </button>
                </div>
              </div>
            </div>
          </div>`
        )
        .join("");

      grid.querySelectorAll("[data-cat-view]").forEach((btn) => {
        btn.addEventListener("click", () => viewCategoryBooks(btn.dataset.catView));
      });
      grid.querySelectorAll("[data-cat-edit]").forEach((btn) => {
        btn.addEventListener("click", () => openCategoryModal(btn.dataset.catEdit));
      });
      grid.querySelectorAll("[data-cat-delete]").forEach((btn) => {
        btn.addEventListener("click", () => confirmDeleteCategory(btn.dataset.catDelete));
      });
    } catch (err) {
      App.showToast(err.message, "danger");
    }
  }

  async function viewCategoryBooks(catId) {
    const body = document.getElementById("categoryBooksBody");
    document.getElementById("categoryBooksTitle").textContent = "Loading...";
    App.showLoading(body, "Loading books...");
    bootstrap.Modal.getOrCreateInstance(document.getElementById("categoryBooksModal")).show();

    try {
      const res = await LibraryApi.getCategoryBooks(catId);
      const catBooks = res.books || [];
      document.getElementById("categoryBooksTitle").textContent = `${res.category.name} (${catBooks.length})`;

      if (catBooks.length === 0) {
        body.innerHTML = `
          <div class="empty-state py-4">
            <div class="empty-state-icon"><i class="bi bi-book"></i></div>
            <div class="fw-600">No Books Assigned</div>
            <div class="text-sm">Books added to this category will appear here.</div>
          </div>`;
      } else {
        body.innerHTML = `
          <div class="table-responsive">
            <table class="table table-custom">
              <thead>
                <tr>
                  <th>Title</th>
                  <th>Author</th>
                  <th>ISBN</th>
                  <th>Copies</th>
                </tr>
              </thead>
              <tbody>
                ${catBooks
                  .map(
                    (b) => `
                    <tr>
                      <td class="fw-600">${App.escapeHtml(b.title)}</td>
                      <td>${App.escapeHtml(b.author)}</td>
                      <td>${App.escapeHtml(b.isbn)}</td>
                      <td>
                        <span class="status-badge ${b.availableCopies > 0 ? "status-success" : "status-danger"}">
                          ${b.availableCopies} / ${b.totalCopies}
                        </span>
                      </td>
                    </tr>`
                  )
                  .join("")}
              </tbody>
            </table>
          </div>`;
      }
    } catch (err) {
      body.innerHTML = `<div class="alert alert-danger">${App.escapeHtml(err.message)}</div>`;
    }
  }

  function openCategoryModal(catId = null) {
    const form = document.getElementById("categoryForm");
    form.reset();
    form.classList.remove("was-validated");

    if (catId) {
      const cat = cachedCategories.find((c) => c.id === catId);
      if (!cat) return;
      document.getElementById("categoryModalTitle").textContent = "Edit Category";
      document.getElementById("categoryFormId").value = cat.id;
      document.getElementById("categoryNameInput").value = cat.name;
      document.getElementById("categoryColorInput").value = cat.color || "#2563eb";
      document.getElementById("categoryDescInput").value = cat.description || "";
    } else {
      document.getElementById("categoryModalTitle").textContent = "Add Category";
      document.getElementById("categoryFormId").value = "";
      document.getElementById("categoryColorInput").value = "#2563eb";
    }

    bootstrap.Modal.getOrCreateInstance(document.getElementById("categoryModal")).show();
  }

  function confirmDeleteCategory(catId) {
    const cat = cachedCategories.find((c) => c.id === catId);
    if (!cat) return;
    App.confirm({
      title: "Delete Category",
      message: `Delete category '${cat.name}'? Categories with assigned books cannot be deleted.`,
      confirmText: "Delete",
      variant: "danger",
      onConfirm: async () => {
        try {
          await LibraryApi.deleteCategory(catId);
          App.showToast(`Category '${cat.name}' deleted.`, "success");
          await App.refreshAll();
        } catch (err) {
          App.showToast(err.message, "danger");
        }
      }
    });
  }

  function init() {
    document.getElementById("openAddCategoryBtn").addEventListener("click", () => openCategoryModal());

    document.getElementById("categoryForm").addEventListener("submit", async (e) => {
      e.preventDefault();
      const form = e.target;
      if (!form.checkValidity()) {
        form.classList.add("was-validated");
        return;
      }

      const id = document.getElementById("categoryFormId").value;
      const payload = {
        name: document.getElementById("categoryNameInput").value,
        color: document.getElementById("categoryColorInput").value,
        description: document.getElementById("categoryDescInput").value
      };

      try {
        if (id) {
          await LibraryApi.updateCategory(id, payload);
          App.showToast("Category updated.", "success");
        } else {
          await LibraryApi.createCategory(payload);
          App.showToast("Category created.", "success");
        }
        bootstrap.Modal.getInstance(document.getElementById("categoryModal")).hide();
        await App.refreshAll();
      } catch (err) {
        App.showToast(err.message, "danger");
      }
    });
  }

  document.addEventListener("DOMContentLoaded", init);
  App.registerPage("categories", render);

  return { render };
})();
