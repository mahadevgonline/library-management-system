/**
 * SettingsModule - MySQL-backed Library Configuration, Profile & Preferences
 */
const SettingsModule = (function () {
  async function render() {
    try {
      const res = await LibraryApi.getSettings();
      const s = res.settings;
      App.applyThemeAndBrand(s);

      document.getElementById("setLibraryName").value = s.libraryName || "";
      document.getElementById("setInstitutionName").value = s.institutionName || "";
      document.getElementById("setAdminName").value = s.adminName || "";
      document.getElementById("setAdminEmail").value = s.adminEmail || "";
      document.getElementById("setAdminRole").value = s.adminRole || "";
      document.getElementById("setMaxBorrow").value = s.maxBorrowLimit ?? 4;
      document.getElementById("setBorrowDays").value = s.defaultBorrowDays ?? 14;
      document.getElementById("setFinePerDay").value = s.finePerDay ?? 10;
      document.getElementById("setLowStock").value = s.lowStockThreshold ?? 2;
      document.getElementById("setThemeSelect").value = s.theme || "light";
      document.getElementById("setNotifyOverdue").checked = Boolean(s.notifyOverdue);
      document.getElementById("setNotifyLowStock").checked = Boolean(s.notifyLowStock);
    } catch (err) {
      App.showToast(err.message, "danger");
    }
  }

  function init() {
    document.getElementById("settingsForm").addEventListener("submit", async (e) => {
      e.preventDefault();
      const form = e.target;
      if (!form.checkValidity()) {
        form.classList.add("was-validated");
        return;
      }

      const payload = {
        libraryName: document.getElementById("setLibraryName").value.trim(),
        institutionName: document.getElementById("setInstitutionName").value.trim(),
        adminName: document.getElementById("setAdminName").value.trim(),
        adminEmail: document.getElementById("setAdminEmail").value.trim(),
        adminRole: document.getElementById("setAdminRole").value.trim(),
        maxBorrowLimit: Number(document.getElementById("setMaxBorrow").value),
        defaultBorrowDays: Number(document.getElementById("setBorrowDays").value),
        finePerDay: Number(document.getElementById("setFinePerDay").value),
        lowStockThreshold: Number(document.getElementById("setLowStock").value),
        theme: document.getElementById("setThemeSelect").value,
        notifyOverdue: document.getElementById("setNotifyOverdue").checked,
        notifyLowStock: document.getElementById("setNotifyLowStock").checked
      };

      try {
        const res = await LibraryApi.updateSettings(payload);
        App.applyThemeAndBrand(res.settings);
        App.showToast("Settings saved to database.", "success");
        await App.refreshAll();
      } catch (err) {
        App.showToast(err.message, "danger");
      }
    });

    document.getElementById("resetDemoDataBtn").addEventListener("click", async () => {
      await App.refreshAll();
      App.showToast("Synchronized with MySQL database.", "info");
    });
  }

  document.addEventListener("DOMContentLoaded", init);
  App.registerPage("settings", render);

  return { render };
})();
