/**
 * BooksModule - MySQL-backed Catalog Management (Table/Grid View, CRUD Modals, Search/Filter/Sort, Pagination)
 */
const BooksModule = (function () {
  let viewMode = "table";
  let currentPage = 1;
  const pageSize = 8;
  let cachedBooks = [];

  function getStockBadge(book) {
    const threshold = Number(App.getSettingsCache().lowStockThreshold ?? 2);
    if (book.availableCopies === 0) {
      return `<span class="status-badge status-danger">Out of Stock</span>`;
    }
    if (book.availableCopies <= threshold) {
      return `<span class="status-badge status-warning">Low Stock (${book.availableCopies}/${book.totalCopies})</span>`;
    }
    return `<span class="status-badge status-success">Available (${book.availableCopies}/${book.totalCopies})</span>`;
  }

  async function populateCategorySelects() {
    const res = await LibraryApi.getCategories();
    const categories = res.items || [];

    const filterEl = document.getElementById("bookCategoryFilter");
    const prevFilter = filterEl.value;
    filterEl.innerHTML =
      `<option value="">All Categories</option>` +
      categories.map((c) => `<option value="${c.id}">${App.escapeHtml(c.name)}</option>`).join("");
    filterEl.value = prevFilter;

    const modalSelect = document.getElementById("bookCategoryInput");
    modalSelect.innerHTML = categories
      .map((c) => `<option value="${c.id}">${App.escapeHtml(c.name)}</option>`)
      .join("");
  }

  async function render() {
    const tableContainer = document.getElementById("booksTableContainer");
    const gridContainer = document.getElementById("booksGridContainer");
    const pagBar = document.getElementById("booksPaginationBar");

    if (viewMode === "table") {
      tableContainer.classList.remove("d-none");
      gridContainer.classList.add("d-none");
      App.showLoading(tableContainer, "Loading books...");
    } else {
      tableContainer.classList.add("d-none");
      gridContainer.classList.remove("d-none");
      App.showLoading(gridContainer, "Loading books...");
    }

    try {
      await populateCategorySelects();
      const params = {
        search: document.getElementById("bookSearchInput").value.trim(),
        categoryId: document.getElementById("bookCategoryFilter").value,
        availability: document.getElementById("bookAvailabilityFilter").value,
        sort: document.getElementById("bookSortSelect").value,
        page: currentPage,
        limit: pageSize
      };

      const res = await LibraryApi.getBooks(params);
      const pageItems = res.items || [];
      cachedBooks = pageItems;
      const total = Number(res.total || 0);

      if (viewMode === "table") {
        if (pageItems.length === 0) {
          tableContainer.innerHTML = `
            <div class="empty-state">
              <div class="empty-state-icon"><i class="bi bi-journal-x"></i></div>
              <div class="fw-600">No Books Found</div>
              <div class="text-sm">Try adjusting your search or filter criteria, or add a new book.</div>
            </div>`;
        } else {
          tableContainer.innerHTML = `
            <table class="table table-custom align-middle">
              <thead>
                <tr>
                  <th>Book</th>
                  <th>ISBN / ID</th>
                  <th>Category</th>
                  <th>Publisher &amp; Year</th>
                  <th>Availability</th>
                  <th class="text-end">Actions</th>
                </tr>
              </thead>
              <tbody>
                ${pageItems
                  .map(
                    (b) => `
                    <tr>
                      <td>
                        <div class="d-flex align-items-center gap-3">
                          <img src="${App.escapeHtml(b.cover)}" alt="" class="book-cover-thumb" onerror="this.src='assets/images/cover-cs.svg'" />
                          <div>
                            <div class="fw-600">${App.escapeHtml(b.title)}</div>
                            <div class="text-xs text-muted-custom">${App.escapeHtml(b.author)} &bull; ${App.escapeHtml(b.language)}</div>
                          </div>
                        </div>
                      </td>
                      <td>
                        <div class="text-sm">${App.escapeHtml(b.isbn)}</div>
                        <div class="text-xs text-muted-custom">${App.escapeHtml(b.id)}</div>
                      </td>
                      <td><span class="status-badge status-neutral">${App.escapeHtml(b.categoryName || b.categoryId)}</span></td>
                      <td>
                        <div class="text-sm">${App.escapeHtml(b.publisher)}</div>
                        <div class="text-xs text-muted-custom">${b.year}</div>
                      </td>
                      <td>${getStockBadge(b)}</td>
                      <td class="text-end text-nowrap">
                        <button class="btn btn-sm btn-outline-secondary" data-book-view="${b.id}" title="View Details"><i class="bi bi-eye"></i></button>
                        <button class="btn btn-sm btn-outline-secondary" data-book-edit="${b.id}" title="Edit Book"><i class="bi bi-pencil"></i></button>
                        <button class="btn btn-sm btn-outline-danger" data-book-delete="${b.id}" title="Delete Book"><i class="bi bi-trash"></i></button>
                      </td>
                    </tr>`
                  )
                  .join("")}
              </tbody>
            </table>`;
        }
      } else {
        if (pageItems.length === 0) {
          gridContainer.innerHTML = `
            <div class="empty-state">
              <div class="empty-state-icon"><i class="bi bi-journal-x"></i></div>
              <div class="fw-600">No Books Found</div>
              <div class="text-sm">Try adjusting your search or filter criteria.</div>
            </div>`;
        } else {
          gridContainer.innerHTML = `
            <div class="row g-3">
              ${pageItems
                .map(
                  (b) => `
                  <div class="col-sm-6 col-lg-4 col-xl-3">
                    <div class="book-grid-card">
                      <div class="book-cover-wrap">
                        <img src="${App.escapeHtml(b.cover)}" alt="${App.escapeHtml(b.title)}" class="book-cover-img" onerror="this.src='assets/images/cover-cs.svg'" />
                      </div>
                      <div class="p-3 d-flex flex-column flex-grow-1">
                        <div class="text-xs text-primary fw-600 mb-1">${App.escapeHtml(b.categoryName || b.categoryId)}</div>
                        <h3 class="fs-6 fw-600 mb-1">${App.escapeHtml(b.title)}</h3>
                        <div class="text-xs text-muted-custom mb-2">${App.escapeHtml(b.author)} &bull; ${b.year}</div>
                        <div class="mt-auto pt-2 border-top d-flex align-items-center justify-content-between gap-2">
                          ${getStockBadge(b)}
                          <div class="btn-group btn-group-sm">
                            <button class="btn btn-outline-secondary" data-book-view="${b.id}" title="Details"><i class="bi bi-eye"></i></button>
                            <button class="btn btn-outline-secondary" data-book-edit="${b.id}" title="Edit"><i class="bi bi-pencil"></i></button>
                            <button class="btn btn-outline-danger" data-book-delete="${b.id}" title="Delete"><i class="bi bi-trash"></i></button>
                          </div>
                        </div>
                      </div>
                    </div>
                  </div>`
                )
                .join("")}
            </div>`;
        }
      }

      bindRowActions();
      App.renderPagination(pagBar, total, currentPage, pageSize, (pg) => {
        currentPage = pg;
        render();
      });
    } catch (err) {
      App.showToast(err.message, "danger");
    }
  }

  function bindRowActions() {
    document.querySelectorAll("[data-book-view]").forEach((btn) => {
      btn.addEventListener("click", () => showDetails(btn.dataset.bookView));
    });
    document.querySelectorAll("[data-book-edit]").forEach((btn) => {
      btn.addEventListener("click", () => openBookModal(btn.dataset.bookEdit));
    });
    document.querySelectorAll("[data-book-delete]").forEach((btn) => {
      btn.addEventListener("click", () => confirmDeleteBook(btn.dataset.bookDelete));
    });
  }

  async function showDetails(bookId) {
    const body = document.getElementById("bookDetailsBody");
    App.showLoading(body, "Loading book details...");
    bootstrap.Modal.getOrCreateInstance(document.getElementById("bookDetailsModal")).show();

    try {
      const res = await LibraryApi.getBookById(bookId);
      const book = res.book;
      const activeIssues = book.activeBorrowers || [];

      const borrowersHtml =
        activeIssues.length === 0
          ? `<div class="text-xs text-muted-custom">No copies are currently checked out.</div>`
          : activeIssues
              .map(
                (tx) => `
                <div class="d-flex justify-content-between align-items-center py-1 border-bottom text-xs">
                  <span><strong>${App.escapeHtml(tx.memberName)}</strong> (${tx.id})</span>
                  <span class="${tx.overdueDays > 0 ? "text-danger fw-600" : "text-muted-custom"}">Due ${App.formatDate(tx.dueDate)}</span>
                </div>`
              )
              .join("");

      body.innerHTML = `
        <div class="row g-4">
          <div class="col-md-4 text-center">
            <img src="${App.escapeHtml(book.cover)}" alt="" class="img-fluid rounded-3 shadow-sm" style="max-height:240px;" onerror="this.src='assets/images/cover-cs.svg'" />
            <div class="mt-3">${getStockBadge(book)}</div>
          </div>
          <div class="col-md-8">
            <div class="text-xs text-primary fw-600 mb-1">${App.escapeHtml(book.categoryName || book.categoryId)}</div>
            <h4 class="fw-700 mb-1">${App.escapeHtml(book.title)}</h4>
            <p class="text-sm text-muted-custom mb-3">by ${App.escapeHtml(book.author)}</p>
            <p class="text-sm mb-3">${App.escapeHtml(book.description || "No description provided.")}</p>

            <div class="row g-2 text-sm mb-3">
              <div class="col-6"><strong>Book ID:</strong> ${App.escapeHtml(book.id)}</div>
              <div class="col-6"><strong>ISBN:</strong> ${App.escapeHtml(book.isbn)}</div>
              <div class="col-6"><strong>Publisher:</strong> ${App.escapeHtml(book.publisher)}</div>
              <div class="col-6"><strong>Year:</strong> ${book.year}</div>
              <div class="col-6"><strong>Language:</strong> ${App.escapeHtml(book.language)}</div>
              <div class="col-6"><strong>Added:</strong> ${App.formatDate(book.createdAt)}</div>
            </div>

            <div class="p-3 rounded-3 border" style="background: var(--bg-subtle);">
              <div class="fw-600 text-xs text-uppercase mb-2">Active Borrowers (${activeIssues.length})</div>
              ${borrowersHtml}
            </div>
          </div>
        </div>`;
    } catch (err) {
      body.innerHTML = `<div class="alert alert-danger">${App.escapeHtml(err.message)}</div>`;
    }
  }

  async function openBookModal(bookId = null) {
    await populateCategorySelects();
    const form = document.getElementById("bookForm");
    form.reset();
    form.classList.remove("was-validated");

    const titleEl = document.getElementById("bookModalTitle");
    const idInput = document.getElementById("bookFormId");
    const coverPreset = document.getElementById("bookCoverPreset");
    const coverUrlInput = document.getElementById("bookCoverUrlInput");

    if (bookId) {
      let book = cachedBooks.find((b) => b.id === bookId);
      if (!book) {
        const res = await LibraryApi.getBookById(bookId);
        book = res.book;
      }
      titleEl.textContent = `Edit Book (${book.id})`;
      idInput.value = book.id;
      document.getElementById("bookTitleInput").value = book.title;
      document.getElementById("bookIsbnInput").value = book.isbn;
      document.getElementById("bookAuthorInput").value = book.author;
      document.getElementById("bookCategoryInput").value = book.categoryId;
      document.getElementById("bookPublisherInput").value = book.publisher;
      document.getElementById("bookYearInput").value = book.year;
      document.getElementById("bookLanguageInput").value = book.language;
      document.getElementById("bookCopiesInput").value = book.totalCopies;
      document.getElementById("bookDescInput").value = book.description || "";

      const presetMatch = Array.from(coverPreset.options).some((opt) => opt.value === book.cover);
      if (presetMatch) {
        coverPreset.value = book.cover;
        coverUrlInput.disabled = true;
        coverUrlInput.value = "";
      } else {
        coverPreset.value = "custom";
        coverUrlInput.disabled = false;
        coverUrlInput.value = book.cover;
      }
    } else {
      titleEl.textContent = "Add New Book";
      idInput.value = "";
      document.getElementById("bookYearInput").value = new Date().getFullYear();
      document.getElementById("bookLanguageInput").value = "English";
      document.getElementById("bookCopiesInput").value = 3;
      coverPreset.value = "assets/images/cover-cs.svg";
      coverUrlInput.disabled = true;
    }

    bootstrap.Modal.getOrCreateInstance(document.getElementById("bookModal")).show();
  }

  function confirmDeleteBook(bookId) {
    const book = cachedBooks.find((b) => b.id === bookId);
    const label = book ? `'${book.title}'` : bookId;
    App.confirm({
      title: "Delete Book",
      message: `Remove ${label} from the active catalog? Books with active issues cannot be deleted.`,
      confirmText: "Delete Book",
      variant: "danger",
      onConfirm: async () => {
        try {
          const res = await LibraryApi.deleteBook(bookId);
          App.showToast(res.message || `Book ${label} deleted.`, "success");
          await App.refreshAll();
        } catch (err) {
          App.showToast(err.message, "danger");
        }
      }
    });
  }

  function init() {
    document.getElementById("booksViewTableBtn").addEventListener("click", () => {
      viewMode = "table";
      document.getElementById("booksViewTableBtn").classList.add("active");
      document.getElementById("booksViewGridBtn").classList.remove("active");
      render();
    });

    document.getElementById("booksViewGridBtn").addEventListener("click", () => {
      viewMode = "grid";
      document.getElementById("booksViewGridBtn").classList.add("active");
      document.getElementById("booksViewTableBtn").classList.remove("active");
      render();
    });

    document.getElementById("openAddBookBtn").addEventListener("click", () => openBookModal());

    ["bookSearchInput", "bookCategoryFilter", "bookAvailabilityFilter", "bookSortSelect"].forEach((id) => {
      document.getElementById(id).addEventListener("input", () => {
        currentPage = 1;
        render();
      });
    });

    document.getElementById("bookCoverPreset").addEventListener("change", (e) => {
      const urlInput = document.getElementById("bookCoverUrlInput");
      if (e.target.value === "custom") {
        urlInput.disabled = false;
        urlInput.focus();
      } else {
        urlInput.disabled = true;
        urlInput.value = "";
      }
    });

    document.getElementById("bookForm").addEventListener("submit", async (e) => {
      e.preventDefault();
      const form = e.target;
      if (!form.checkValidity()) {
        form.classList.add("was-validated");
        return;
      }

      const id = document.getElementById("bookFormId").value;
      const preset = document.getElementById("bookCoverPreset").value;
      const customUrl = document.getElementById("bookCoverUrlInput").value.trim();
      const cover = preset === "custom" && customUrl ? customUrl : preset === "custom" ? "assets/images/cover-cs.svg" : preset;

      const payload = {
        title: document.getElementById("bookTitleInput").value,
        isbn: document.getElementById("bookIsbnInput").value,
        author: document.getElementById("bookAuthorInput").value,
        categoryId: document.getElementById("bookCategoryInput").value,
        publisher: document.getElementById("bookPublisherInput").value,
        year: Number(document.getElementById("bookYearInput").value),
        language: document.getElementById("bookLanguageInput").value,
        totalCopies: Number(document.getElementById("bookCopiesInput").value),
        description: document.getElementById("bookDescInput").value,
        cover
      };

      const saveBtn = document.getElementById("bookSaveBtn");
      saveBtn.disabled = true;
      try {
        if (id) {
          await LibraryApi.updateBook(id, payload);
          App.showToast("Book updated successfully.", "success");
        } else {
          await LibraryApi.createBook(payload);
          App.showToast("New book added to catalog.", "success");
        }
        bootstrap.Modal.getInstance(document.getElementById("bookModal")).hide();
        await App.refreshAll();
      } catch (err) {
        App.showToast(err.message, "danger");
      } finally {
        saveBtn.disabled = false;
      }
    });
  }

  document.addEventListener("DOMContentLoaded", init);
  App.registerPage("books", render);

  return { render, showDetails, openBookModal };
})();
