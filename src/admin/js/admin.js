// LoopCampus Digital Studio — admin frontend (owner-only control center)
// Handles auth, all CRUD operations, image uploads, email settings,
// unsaved-change warnings, and confirmation dialogs. CSRF-protected.

(function () {
  const API = "/api";
  const ADMIN_API = "/admin/api";

  // ── CSRF token (set after login / auth check) ───────────
  let csrfToken = null;

  // ── DOM elements ────────────────────────────────────────
  const appShell = document.getElementById("admin-app");
  const authOverlay = document.getElementById("auth-required");
  const navItems = document.querySelectorAll(".nav-item[data-section]");
  const contentArea = document.getElementById("admin-content");
  const pageTitle = document.getElementById("admin-page-title");
  const logoutBtn = document.getElementById("admin-logout");
  const statusBadge = document.getElementById("admin-status-badge");
  const toastEl = document.getElementById("toast");
  const confirmDialog = document.getElementById("confirm-dialog");
  const confirmTitle = document.getElementById("confirm-title");
  const confirmMessage = document.getElementById("confirm-message");
  const confirmOk = document.getElementById("confirm-ok");
  const confirmCancel = document.getElementById("confirm-cancel");

  // ── State ───────────────────────────────────────────────
  let currentSection = "overview";
  let dirty = false; // unsaved changes flag
  let confirmResolve = null;

  // ── Init ────────────────────────────────────────────────
  function init() {
    checkAuth();
    logoutBtn.addEventListener("click", handleLogout);

    navItems.forEach((item) => {
      item.addEventListener("click", () => {
        const section = item.dataset.section;
        if (dirty && !confirmUnsaved()) return;
        switchSection(section);
      });
    });

    confirmCancel.addEventListener("click", () => resolveConfirm(false));
    confirmOk.addEventListener("click", () => resolveConfirm(true));
    confirmDialog.addEventListener("click", (e) => {
      if (e.target === confirmDialog) resolveConfirm(false);
    });

    window.addEventListener("beforeunload", (e) => {
      if (dirty) {
        e.preventDefault();
        e.returnValue = "You have unsaved changes. Are you sure you want to leave?";
      }
    });
  }

  // ── Authentication ──────────────────────────────────────
  async function checkAuth() {
    try {
      const res = await fetch("/auth/me");
      const data = await res.json();
      csrfToken = data.csrfToken || null;
      if (data.authenticated) {
        showApp();
        loadSection(currentSection);
      } else {
        showLogin();
      }
    } catch (err) {
      showLogin();
    }
  }

  function showApp() {
    authOverlay.classList.add("hidden");
    appShell.classList.remove("hidden");
  }

  function showLogin() {
    appShell.classList.add("hidden");
    authOverlay.classList.remove("hidden");
  }

  async function handleLogout() {
    try {
      await fetch("/auth/logout", { method: "POST" });
    } catch (err) {
      console.error("Logout error:", err);
    }
    csrfToken = null;
    showLogin();
    dirty = false;
    toast("Signed out.", "info");
  }

  // ── Navigation ──────────────────────────────────────────
  async function switchSection(section) {
    if (section === currentSection && !dirty) return;
    currentSection = section;

    navItems.forEach((item) => {
      const active = item.dataset.section === section;
      item.classList.toggle("active", active);
      item.setAttribute("aria-current", active ? "true" : "false");
    });

    pageTitle.textContent = sectionLabel(section);
    contentArea.innerHTML = '<div class="loading">Loading...</div>';

    try {
      await loadSection(section);
    } catch (err) {
      contentArea.innerHTML = `<div class="empty-state"><h3>Error</h3><p>${escapeHtml(err.message)}</p></div>`;
    }
  }

  function sectionLabel(section) {
    const labels = {
      overview: "Overview",
      content: "Website content",
      services: "Services",
      portfolio: "Portfolio",
      people: "People",
      images: "Images",
      email: "Email",
      settings: "Settings",
    };
    return labels[section] || section;
  }

  async function loadSection(section) {
    dirty = false;
    switch (section) {
      case "overview": renderOverview(); break;
      case "content": renderContent(); break;
      case "services": renderServices(); break;
      case "portfolio": renderPortfolio(); break;
      case "people": renderPeople(); break;
      case "images": renderImages(); break;
      case "email": renderEmail(); break;
      case "settings": renderSettings(); break;
    }
  }

  // ── Toast ───────────────────────────────────────────────
  function toast(message, type = "success") {
    toastEl.textContent = message;
    toastEl.className = "toast show";
    setTimeout(() => toastEl.classList.remove("show"), 3000);
  }

  function setDirty(isDirty) {
    dirty = isDirty;
  }

  function confirmUnsaved() {
    return new Promise((resolve) => {
      confirmResolve = resolve;
      confirmTitle.textContent = "Unsaved changes";
      confirmMessage.textContent = "You have unsaved changes. Leave this page anyway?";
      confirmOk.textContent = "Leave";
      confirmCancel.textContent = "Stay";
      confirmDialog.classList.remove("hidden");
    });
  }

  function resolveConfirm(value) {
    confirmDialog.classList.add("hidden");
    if (confirmResolve) {
      confirmResolve(value);
      confirmResolve = null;
    }
  }

  function confirmAction(title, message, okLabel = "Delete") {
    return new Promise((resolve) => {
      confirmResolve = resolve;
      confirmTitle.textContent = title;
      confirmMessage.textContent = message;
      confirmOk.textContent = okLabel;
      confirmCancel.textContent = "Cancel";
      confirmDialog.classList.remove("hidden");
    });
  }

  // ── Helpers ─────────────────────────────────────────────
  function escapeHtml(text) {
    if (!text) return "";
    const div = document.createElement("div");
    div.textContent = text;
    return div.innerHTML;
  }

  // ── API helpers (CSRF-protected) ────────────────────────
  async function apiFetch(path, options = {}) {
    const headers = {
      "Content-Type": "application/json",
      ...options.headers,
    };
    // Attach CSRF token on state-changing requests
    if (csrfToken && (options.method === "POST" || options.method === "PUT" || options.method === "DELETE")) {
      headers["X-CSRF-Token"] = csrfToken;
    }

    const res = await fetch(path, {
      headers,
      ...options,
    });

    // If CSRF token was rejected, refresh it and retry once
    if (res.status === 403 && csrfToken) {
      try {
        const me = await fetch("/auth/me");
        const meData = await me.json();
        if (meData.authenticated) {
          csrfToken = meData.csrfToken || null;
          headers["X-CSRF-Token"] = csrfToken;
          const retry = await fetch(path, {
            headers,
            ...options,
          });
          return retry.json().catch(() => ({}));
        }
      } catch (e) {
        // fall through to error handling
      }
    }

    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      const err = new Error(data.error || "Request failed");
      err.status = res.status;
      err.data = data;
      throw err;
    }
    return data;
  }

  async function apiUploadForm(path, formData) {
    const headers = {};
    if (csrfToken) headers["X-CSRF-Token"] = csrfToken;
    const res = await fetch(path, { method: "POST", headers, body: formData });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      const err = new Error(data.error || "Upload failed");
      err.status = res.status;
      err.data = data;
      throw err;
    }
    return data;
  }

  // ═════════════════════════════════════════════════════════
  // OVERVIEW
  // ═════════════════════════════════════════════════════════

  async function renderOverview() {
    try {
      const status = await apiFetch(`${ADMIN_API}/status`);
      contentArea.innerHTML = `
        <div class="stat-grid">
          <div class="stat-card">
            <div class="stat-label">Site configured</div>
            <div class="stat-value">${status.siteConfigured ? "Yes" : "No"}</div>
            <div class="stat-note">Site title and basic settings present.</div>
          </div>
          <div class="stat-card">
            <div class="stat-label">Services</div>
            <div class="stat-value">${status.counts.services}</div>
            <div class="stat-note">Manage under Services.</div>
          </div>
          <div class="stat-card">
            <div class="stat-label">Portfolio items</div>
            <div class="stat-value">${status.counts.portfolio}</div>
            <div class="stat-note">Manage under Portfolio.</div>
          </div>
          <div class="stat-card">
            <div class="stat-label">People profiles</div>
            <div class="stat-value">${status.counts.people}</div>
            <div class="stat-note">Public-facing profiles only.</div>
          </div>
        </div>

        <div class="tip-box">
          <strong>How to use:</strong> Select a section from the left navigation to add, edit, or
          remove content. Changes are saved to the database and appear on the public site after
          you reload it. Preview your public site anytime using the "View public site" link above.
        </div>

        <div class="admin-card">
          <h3>Email status</h3>
          <div class="status-row">
            <span class="status-label">Transactional email</span>
            <span class="status-value ${status.emailConfigured ? "ok" : "missing"}">
              ${status.emailConfigured ? "Configured" : "Not configured"}
            </span>
          </div>
          <div class="status-hint">
            Set up SMTP variables (<code>SMTP_HOST</code>, <code>SMTP_USER</code>, etc.) in
            <code>.env</code> to enable contact form notifications and test emails.
          </div>
        </div>

        <div class="admin-card">
          <h3>Last saved</h3>
          <p>${status.lastSaved ? new Date(status.lastSaved).toLocaleString() : "No saves yet"}</p>
        </div>
      `;
    } catch (err) {
      contentArea.innerHTML = `<div class="empty-state"><h3>Error loading overview</h3><p>${escapeHtml(err.message)}</p></div>`;
    }
  }

  // ═════════════════════════════════════════════════════════
  // WEBSITE CONTENT (settings)
  // ═════════════════════════════════════════════════════════

  async function renderContent() {
    try {
      const settings = await apiFetch(`${ADMIN_API}/settings`);

      const fields = [
        { key: "site_title", label: "Site title", type: "text" },
        { key: "site_tagline", label: "Site tagline", type: "text" },
        { key: "hero_headline", label: "Hero headline", type: "text" },
        { key: "hero_subhead", label: "Hero subhead", type: "textarea" },
        { key: "hero_button_text", label: "Hero button text", type: "text" },
        { key: "hero_button_link", label: "Hero button link", type: "text" },
        { key: "services_headline", label: "Services heading", type: "text" },
        { key: "services_dek", label: "Services dek", type: "textarea" },
        { key: "portfolio_headline", label: "Portfolio heading", type: "text" },
        { key: "portfolio_dek", label: "Portfolio dek", type: "textarea" },
        { key: "about_headline", label: "About headline", type: "text" },
        { key: "about_body", label: "About body text", type: "textarea" },
        { key: "about_founder_name", label: "Founder name", type: "text" },
        { key: "about_founder_role", label: "Founder role", type: "text" },
        { key: "about_founder_bio", label: "Founder bio", type: "textarea" },
        { key: "contact_headline", label: "Contact heading", type: "text" },
        { key: "contact_dek", label: "Contact dek", type: "textarea" },
        { key: "contact_email", label: "Contact email", type: "email" },
        { key: "contact_phone", label: "Contact phone", type: "text" },
        { key: "contact_address", label: "Contact address (optional)", type: "textarea" },
        { key: "footer_text", label: "Footer copyright text", type: "text" },
        { key: "footer_tagline", label: "Footer tagline", type: "text" },
        { key: "social_instagram", label: "Instagram URL", type: "url" },
        { key: "social_linkedin", label: "LinkedIn URL", type: "url" },
        { key: "social_twitter", label: "Twitter / X URL", type: "url" },
        { key: "social_email", label: "Email URL (mailto)", type: "url" },
      ];

      let html = `
        <div class="form-grid">
          ${fields.map((f) => `
            <div class="field">
              <label>${escapeHtml(f.label)}</label>
              ${f.type === "textarea"
                ? `<textarea name="${escapeHtml(f.key)}" rows="3">${escapeHtml(settings[f.key] || "")}</textarea>`
                : `<input type="${escapeHtml(f.type)}" name="${escapeHtml(f.key)}" value="${escapeHtml(settings[f.key] || "")}" />`}
              <div class="field-help">Changes here appear on the public website after saving and reloading.</div>
            </div>
          `).join("")}
        </div>
        <div style="display:flex; gap:0.75rem;">
          <button class="btn btn-primary" id="btn-save-content">Save all changes</button>
          <button class="btn btn-text" id="btn-reset-content">Reset</button>
        </div>
      `;

      contentArea.innerHTML = html;

      document.getElementById("btn-save-content").addEventListener("click", async () => {
        const form = contentArea.querySelector(".form-grid");
        const inputs = form.querySelectorAll("input, textarea");
        let failed = false;

        for (const input of inputs) {
          try {
            await apiFetch(`${ADMIN_API}/settings/${escapeHtml(input.name)}`, {
              method: "PUT",
              body: JSON.stringify({ value: input.value }),
            });
          } catch (err) {
            failed = true;
            toast(`Failed to save ${escapeHtml(input.name)}: ${err.message}`, "error");
          }
        }

        if (!failed) {
          setDirty(false);
          toast("All content saved. Changes are live on the public site after reload.");
        }
      });

      document.getElementById("btn-reset-content").addEventListener("click", () => {
        renderContent();
      });

      // Track dirty state
      contentArea.querySelectorAll("input, textarea").forEach((input) => {
        input.addEventListener("input", () => setDirty(true));
      });
    } catch (err) {
      contentArea.innerHTML = `<div class="empty-state"><h3>Error loading content</h3><p>${escapeHtml(err.message)}</p></div>`;
    }
  }

  // ═════════════════════════════════════════════════════════
  // SERVICES
  // ═════════════════════════════════════════════════════════

  async function renderServices() {
    try {
      const services = await apiFetch(`${ADMIN_API}/services`);

      let html = `
        <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:1.5rem; flex-wrap:wrap; gap:1rem;">
          <h2>Services</h2>
          <button class="btn btn-primary" id="btn-add-service">+ Add service</button>
        </div>

        <div class="admin-card">
          <h3>Manage services</h3>
          <div class="item-list" id="services-list">
            ${services.map((s) => renderServiceItem(s)).join("")}
          </div>
          ${services.length === 0 ? '<div class="empty-state"><p>No services yet. Add one above.</p></div>' : ""}
        </div>

        <div id="service-editor" class="hidden">
          <div class="admin-card">
            <h3 id="editor-title">Add new service</h3>
            <div class="form-grid">
              <div class="field">
                <label>Title</label>
                <input id="svc-title" type="text" required />
              </div>
              <div class="field">
                <label>Description</label>
                <textarea id="svc-desc" rows="3" required></textarea>
              </div>
              <div class="field">
                <label>Button text</label>
                <input id="svc-btn-text" type="text" />
              </div>
              <div class="field">
                <label>Button link</label>
                <input id="svc-btn-link" type="url" />
              </div>
              <div class="field checkbox-field">
                <input type="checkbox" id="svc-visible" checked />
                <label for="svc-visible">Visible on public site</label>
              </div>
              <div class="field checkbox-field">
                <input type="checkbox" id="svc-sample" />
                <label for="svc-sample">Mark as sample / example</label>
                <div class="field-help">Mark clearly as a sample until replaced with real work.</div>
              </div>
            </div>
            <div style="display:flex; gap:0.75rem; margin-top:1rem;">
              <button class="btn btn-primary" id="svc-save">Save</button>
              <button class="btn btn-text" id="svc-cancel">Cancel</button>
            </div>
            <input type="hidden" id="svc-id" />
          </div>
        </div>
      `;

      contentArea.innerHTML = html;
      bindServiceEvents();
    } catch (err) {
      contentArea.innerHTML = `<div class="empty-state"><h3>Error loading services</h3><p>${escapeHtml(err.message)}</p></div>`;
    }
  }

  function renderServiceItem(s) {
    return `
      <div class="list-item" data-id="${escapeHtml(s.id)}">
        <div class="list-item-content">
          <div class="list-item-title">${escapeHtml(s.title)} ${s.is_sample ? '<span class="sample-badge">SAMPLE</span>' : ""}</div>
          <div class="list-item-desc">${escapeHtml(s.description)}</div>
        </div>
        <div class="list-item-actions">
          <span class="reorder-handle" title="Drag to reorder">⠇</span>
          <button class="btn btn-sm btn-text" onclick="app.editService('${escapeHtml(s.id)}')">Edit</button>
          <button class="btn btn-sm btn-text" onclick="app.toggleVisible('services', '${escapeHtml(s.id)}', ${s.visible})">${s.visible ? "Hide" : "Show"}</button>
          <button class="btn btn-sm btn-text" onclick="app.deleteItem('services', '${escapeHtml(s.id)}')">Delete</button>
        </div>
      </div>
    `;
  }

  function bindServiceEvents() {
    document.getElementById("btn-add-service").addEventListener("click", () => openServiceEditor());
    document.getElementById("svc-cancel").addEventListener("click", closeServiceEditor);
    document.getElementById("svc-save").addEventListener("click", saveService);

    ["svc-title", "svc-desc", "svc-btn-text", "svc-btn-link"].forEach((id) => {
      const el = document.getElementById(id);
      if (el) el.addEventListener("input", () => setDirty(true));
    });
  }

  function openServiceEditor(id = null) {
    const editor = document.getElementById("service-editor");
    const title = document.getElementById("editor-title");
    ["svc-title", "svc-desc", "svc-btn-text", "svc-btn-link"].forEach((f) => {
      document.getElementById(f).value = "";
    });
    document.getElementById("svc-visible").checked = true;
    document.getElementById("svc-sample").checked = false;
    document.getElementById("svc-id").value = id || "";
    title.textContent = id ? "Edit service" : "Add new service";
    editor.classList.remove("hidden");
    setDirty(true);
  }

  function closeServiceEditor() {
    document.getElementById("service-editor").classList.add("hidden");
    setDirty(false);
  }

  async function saveService() {
    const id = document.getElementById("svc-id").value;
    const title = document.getElementById("svc-title").value;
    const desc = document.getElementById("svc-desc").value;
    if (!title || !desc) {
      toast("Title and description are required.", "error");
      return;
    }

    const payload = {
      title, description,
      button_text: document.getElementById("svc-btn-text").value,
      button_link: document.getElementById("svc-btn-link").value,
      visible: document.getElementById("svc-visible").checked,
      is_sample: document.getElementById("svc-sample").checked,
    };

    try {
      if (id) {
        await apiFetch(`${ADMIN_API}/services/${id}`, { method: "PUT", body: JSON.stringify(payload) });
      } else {
        await apiFetch(`${ADMIN_API}/services`, { method: "POST", body: JSON.stringify(payload) });
      }
      closeServiceEditor();
      setDirty(false);
      renderServices();
      toast("Service saved.");
    } catch (err) {
      toast("Save failed: " + err.message, "error");
    }
  }

  window.app = window.app || {};
  window.app.editService = (id) => {
    apiFetch(`${ADMIN_API}/services`)
      .then((list) => {
        const s = list.find((x) => x.id === id);
        if (!s) return;
        document.getElementById("svc-id").value = s.id;
        document.getElementById("svc-title").value = s.title;
        document.getElementById("svc-desc").value = s.description;
        document.getElementById("svc-btn-text").value = s.button_text || "";
        document.getElementById("svc-btn-link").value = s.button_link || "";
        document.getElementById("svc-visible").checked = s.visible === 1;
        document.getElementById("svc-sample").checked = s.is_sample === 1;
        document.getElementById("editor-title").textContent = "Edit service";
        document.getElementById("service-editor").classList.remove("hidden");
        setDirty(true);
      });
  };

  // ═════════════════════════════════════════════════════════
  // PORTFOLIO
  // ═════════════════════════════════════════════════════════

  async function renderPortfolio() {
    try {
      const items = await apiFetch(`${ADMIN_API}/portfolio`);

      let html = `
        <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:1.5rem; flex-wrap:wrap; gap:1rem;">
          <h2>Portfolio</h2>
          <button class="btn btn-primary" id="btn-add-portfolio">+ Add project</button>
        </div>

        <div class="admin-card">
          <h3>Manage portfolio projects</h3>
          <div class="item-list" id="portfolio-list">
            ${items.map((p) => renderPortfolioItem(p)).join("")}
          </div>
          ${items.length === 0 ? '<div class="empty-state"><p>No portfolio items yet. Add one above.</p></div>' : ""}
        </div>

        <div id="portfolio-editor" class="hidden">
          <div class="admin-card">
            <h3 id="portfolio-editor-title">Add new project</h3>
            <div class="form-grid">
              <div class="field">
                <label>Title</label>
                <input id="port-title" type="text" required />
              </div>
              <div class="field">
                <label>Description</label>
                <textarea id="port-desc" rows="3" required></textarea>
              </div>
              <div class="field">
                <label>Category</label>
                <input id="port-category" type="text" />
              </div>
              <div class="field">
                <label>Client (optional — do not invent real clients)</label>
                <input id="port-client" type="text" />
              </div>
              <div class="field">
                <label>Image URL</label>
                <div class="image-url-input">
                  <input id="port-image" type="url" placeholder="/uploads/filename.jpg" />
                  <button class="btn btn-sm btn-text" id="port-pick-image">Choose image</button>
                </div>
                <div class="field-help">Upload images under Images, then paste the URL here.</div>
              </div>
              <div class="field">
                <label>Image alt text</label>
                <input id="port-alt" type="text" placeholder="Describe the image" />
              </div>
              <div class="field checkbox-field">
                <input type="checkbox" id="port-visible" checked />
                <label for="port-visible">Visible on public site</label>
              </div>
              <div class="field checkbox-field">
                <input type="checkbox" id="port-sample" />
                <label for="port-sample">Mark as sample / example</label>
                <div class="field-help">Clearly mark as a sample until replaced with real work.</div>
              </div>
            </div>
            <div style="display:flex; gap:0.75rem; margin-top:1rem;">
              <button class="btn btn-primary" id="port-save">Save</button>
              <button class="btn btn-text" id="port-cancel">Cancel</button>
            </div>
            <input type="hidden" id="port-id" />
          </div>
        </div>
      `;

      contentArea.innerHTML = html;
      bindPortfolioEvents();
    } catch (err) {
      contentArea.innerHTML = `<div class="empty-state"><h3>Error loading portfolio</h3><p>${escapeHtml(err.message)}</p></div>`;
    }
  }

  function renderPortfolioItem(p) {
    return `
      <div class="list-item" data-id="${escapeHtml(p.id)}">
        <div class="list-item-content">
          <div class="list-item-title">${escapeHtml(p.title)} ${p.is_sample ? '<span class="sample-badge">SAMPLE</span>' : ""}</div>
          <div class="list-item-desc">${escapeHtml(p.description)}</div>
        </div>
        <div class="list-item-actions">
          <span class="reorder-handle" title="Drag to reorder">⠇</span>
          <button class="btn btn-sm btn-text" onclick="app.editPortfolio('${escapeHtml(p.id)}')">Edit</button>
          <button class="btn btn-sm btn-text" onclick="app.toggleVisible('portfolio', '${escapeHtml(p.id)}', ${p.visible})">${p.visible ? "Hide" : "Show"}</button>
          <button class="btn btn-sm btn-text" onclick="app.deleteItem('portfolio', '${escapeHtml(p.id)}')">Delete</button>
        </div>
      </div>
    `;
  }

  function bindPortfolioEvents() {
    document.getElementById("btn-add-portfolio").addEventListener("click", () => openPortfolioEditor());
    document.getElementById("port-cancel").addEventListener("click", closePortfolioEditor);
    document.getElementById("port-save").addEventListener("click", savePortfolio);

    ["port-title", "port-desc", "port-category", "port-client", "port-image", "port-alt"].forEach((id) => {
      const el = document.getElementById(id);
      if (el) el.addEventListener("input", () => setDirty(true));
    });

    document.getElementById("port-pick-image").addEventListener("click", () => {
      switchSection("images");
    });
  }

  function openPortfolioEditor(id = null) {
    const editor = document.getElementById("portfolio-editor");
    document.getElementById("portfolio-editor-title").textContent = id ? "Edit project" : "Add new project";
    ["port-title", "port-desc", "port-category", "port-client", "port-image", "port-alt"].forEach((f) => {
      document.getElementById(f).value = "";
    });
    document.getElementById("port-visible").checked = true;
    document.getElementById("port-sample").checked = false;
    document.getElementById("port-id").value = id || "";
    editor.classList.remove("hidden");
    setDirty(true);
  }

  function closePortfolioEditor() {
    document.getElementById("portfolio-editor").classList.add("hidden");
    setDirty(false);
  }

  async function savePortfolio() {
    const id = document.getElementById("port-id").value;
    const title = document.getElementById("port-title").value;
    const desc = document.getElementById("port-desc").value;
    if (!title || !desc) {
      toast("Title and description are required.", "error");
      return;
    }

    const payload = {
      title, description,
      category: document.getElementById("port-category").value,
      client: document.getElementById("port-client").value,
      image_url: document.getElementById("port-image").value,
      image_alt: document.getElementById("port-alt").value,
      visible: document.getElementById("port-visible").checked,
      is_sample: document.getElementById("port-sample").checked,
    };

    try {
      if (id) {
        await apiFetch(`${ADMIN_API}/portfolio/${id}`, { method: "PUT", body: JSON.stringify(payload) });
      } else {
        await apiFetch(`${ADMIN_API}/portfolio`, { method: "POST", body: JSON.stringify(payload) });
      }
      closePortfolioEditor();
      setDirty(false);
      renderPortfolio();
      toast("Project saved.");
    } catch (err) {
      toast("Save failed: " + err.message, "error");
    }
  }

  window.app.editPortfolio = (id) => {
    apiFetch(`${ADMIN_API}/portfolio`)
      .then((list) => {
        const p = list.find((x) => x.id === id);
        if (!p) return;
        document.getElementById("port-id").value = p.id;
        document.getElementById("port-title").value = p.title;
        document.getElementById("port-desc").value = p.description;
        document.getElementById("port-category").value = p.category || "";
        document.getElementById("port-client").value = p.client || "";
        document.getElementById("port-image").value = p.image_url || "";
        document.getElementById("port-alt").value = p.image_alt || "";
        document.getElementById("port-visible").checked = p.visible === 1;
        document.getElementById("port-sample").checked = p.is_sample === 1;
        document.getElementById("portfolio-editor-title").textContent = "Edit project";
        document.getElementById("portfolio-editor").classList.remove("hidden");
        setDirty(true);
      });
  };

  // ═════════════════════════════════════════════════════════
  // PEOPLE (public profiles only — NOT accounts)
  // ═════════════════════════════════════════════════════════

  async function renderPeople() {
    try {
      const people = await apiFetch(`${ADMIN_API}/people`);

      let html = `
        <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:1.5rem; flex-wrap:wrap; gap:1rem;">
          <h2>People profiles</h2>
          <button class="btn btn-primary" id="btn-add-person">+ Add person</button>
        </div>

        <div class="admin-card">
          <h3>Public-facing people</h3>
          <p class="field-help">These are public profiles only. Adding a person does NOT create an account or admin access. You remain the only administrator.</p>
          <div class="item-list" id="people-list">
            ${people.map((p) => renderPeopleItem(p)).join("")}
          </div>
          ${people.length === 0 ? '<div class="empty-state"><p>No people profiles yet. Add one above.</p></div>' : ""}
        </div>

        <div id="people-editor" class="hidden">
          <div class="admin-card">
            <h3 id="people-editor-title">Add new person</h3>
            <div class="form-grid">
              <div class="field">
                <label>Name</label>
                <input id="ppl-name" type="text" required />
              </div>
              <div class="field">
                <label>Role / title</label>
                <input id="ppl-role" type="text" />
              </div>
              <div class="field">
                <label>Short biography</label>
                <textarea id="ppl-bio" rows="3"></textarea>
              </div>
              <div class="field">
                <label>Profile photo URL</label>
                <div class="image-url-input">
                  <input id="ppl-image" type="url" placeholder="/uploads/filename.jpg" />
                  <button class="btn btn-sm btn-text" id="ppl-pick-image">Choose image</button>
                </div>
              </div>
              <div class="field">
                <label>Image alt text</label>
                <input id="ppl-alt" type="text" placeholder="Describe the photo" />
              </div>
              <div class="field">
                <label>Social links (JSON array)</label>
                <textarea id="ppl-social" rows="2" placeholder='[{"platform":"instagram","url":"https://..."}]'></textarea>
                <div class="field-help">Optional. Leave blank if no social links.</div>
              </div>
              <div class="field checkbox-field">
                <input type="checkbox" id="ppl-visible" checked />
                <label for="ppl-visible">Visible on public site</label>
              </div>
            </div>
            <div style="display:flex; gap:0.75rem; margin-top:1rem;">
              <button class="btn btn-primary" id="ppl-save">Save</button>
              <button class="btn btn-text" id="ppl-cancel">Cancel</button>
            </div>
            <input type="hidden" id="ppl-id" />
          </div>
        </div>
      `;

      contentArea.innerHTML = html;
      bindPeopleEvents();
    } catch (err) {
      contentArea.innerHTML = `<div class="empty-state"><h3>Error loading people</h3><p>${escapeHtml(err.message)}</p></div>`;
    }
  }

  function renderPeopleItem(p) {
    return `
      <div class="list-item" data-id="${escapeHtml(p.id)}">
        <div class="list-item-content">
          <div class="list-item-title">${escapeHtml(p.name)}</div>
          <div class="list-item-desc">${escapeHtml(p.role || "")} · ${escapeHtml((p.bio || "").slice(0, 80))}</div>
        </div>
        <div class="list-item-actions">
          <span class="reorder-handle" title="Drag to reorder">⠇</span>
          <button class="btn btn-sm btn-text" onclick="app.editPeople('${escapeHtml(p.id)}')">Edit</button>
          <button class="btn btn-sm btn-text" onclick="app.toggleVisible('people', '${escapeHtml(p.id)}', ${p.visible})">${p.visible ? "Hide" : "Show"}</button>
          <button class="btn btn-sm btn-text" onclick="app.deleteItem('people', '${escapeHtml(p.id)}')">Delete</button>
        </div>
      </div>
    `;
  }

  function bindPeopleEvents() {
    document.getElementById("btn-add-person").addEventListener("click", () => openPeopleEditor());
    document.getElementById("ppl-cancel").addEventListener("click", closePeopleEditor);
    document.getElementById("ppl-save").addEventListener("click", savePeople);

    ["ppl-name", "ppl-role", "ppl-bio", "ppl-image", "ppl-alt", "ppl-social"].forEach((id) => {
      const el = document.getElementById(id);
      if (el) el.addEventListener("input", () => setDirty(true));
    });

    document.getElementById("ppl-pick-image").addEventListener("click", () => {
      switchSection("images");
    });
  }

  function openPeopleEditor(id = null) {
    const editor = document.getElementById("people-editor");
    document.getElementById("people-editor-title").textContent = id ? "Edit person" : "Add new person";
    ["ppl-name", "ppl-role", "ppl-bio", "ppl-image", "ppl-alt", "ppl-social"].forEach((f) => {
      document.getElementById(f).value = "";
    });
    document.getElementById("ppl-visible").checked = true;
    document.getElementById("ppl-id").value = id || "";
    editor.classList.remove("hidden");
    setDirty(true);
  }

  function closePeopleEditor() {
    document.getElementById("people-editor").classList.add("hidden");
    setDirty(false);
  }

  async function savePeople() {
    const id = document.getElementById("ppl-id").value;
    const name = document.getElementById("ppl-name").value;
    if (!name) {
      toast("Name is required.", "error");
      return;
    }

    let social = [];
    try {
      const raw = document.getElementById("ppl-social").value.trim();
      if (raw) social = JSON.parse(raw);
      if (!Array.isArray(social)) throw new Error("Not an array");
    } catch (err) {
      toast("Social links must be a JSON array.", "error");
      return;
    }

    const payload = {
      name,
      role: document.getElementById("ppl-role").value,
      bio: document.getElementById("ppl-bio").value,
      image_url: document.getElementById("ppl-image").value,
      image_alt: document.getElementById("ppl-alt").value,
      social_links: social,
      visible: document.getElementById("ppl-visible").checked,
    };

    try {
      if (id) {
        await apiFetch(`${ADMIN_API}/people/${id}`, { method: "PUT", body: JSON.stringify(payload) });
      } else {
        await apiFetch(`${ADMIN_API}/people`, { method: "POST", body: JSON.stringify(payload) });
      }
      closePeopleEditor();
      setDirty(false);
      renderPeople();
      toast("Person saved.");
    } catch (err) {
      toast("Save failed: " + err.message, "error");
    }
  }

  window.app.editPeople = (id) => {
    apiFetch(`${ADMIN_API}/people`)
      .then((list) => {
        const p = list.find((x) => x.id === id);
        if (!p) return;
        document.getElementById("ppl-id").value = p.id;
        document.getElementById("ppl-name").value = p.name;
        document.getElementById("ppl-role").value = p.role || "";
        document.getElementById("ppl-bio").value = p.bio || "";
        document.getElementById("ppl-image").value = p.image_url || "";
        document.getElementById("ppl-alt").value = p.image_alt || "";
        document.getElementById("ppl-social").value = p.social_links ? JSON.stringify(JSON.parse(p.social_links), null, 2) : "";
        document.getElementById("ppl-visible").checked = p.visible === 1;
        document.getElementById("people-editor-title").textContent = "Edit person";
        document.getElementById("people-editor").classList.remove("hidden");
        setDirty(true);
      });
  };

  // ═════════════════════════════════════════════════════════
  // IMAGES
  // ═════════════════════════════════════════════════════════

  async function renderImages() {
    try {
      contentArea.innerHTML = `
        <h2>Images</h2>
        <div class="admin-card">
          <h3>Upload an image</h3>
          <p class="field-help">Upload JPEG, PNG, WebP, or GIF (max 5 MB). Images are stored persistently and can be used across the site.</p>
          <div class="image-dropzone" id="image-dropzone">
            <p>Click to upload or drag an image here</p>
            <input type="file" id="image-file" accept="image/jpeg,image/png,image/webp,image/gif" />
          </div>
          <div id="image-upload-alert" class="form-alert" style="margin-top:0.75rem;"></div>
        </div>

        <div class="admin-card">
          <h3>Uploaded images</h3>
          <p class="field-help">Copy an image URL and paste it into portfolio or people fields.</p>
          <div class="image-preview-list" id="image-preview-list">
            <div class="empty-state"><p>No images uploaded yet.</p></div>
          </div>
        </div>

        <div class="admin-card">
          <h3>Use image URL</h3>
          <p class="field-help">Click the copy button under any image, then paste the URL into portfolio or people image fields.</p>
        </div>
      `;

      const dropzone = document.getElementById("image-dropzone");
      const fileInput = document.getElementById("image-file");
      const alertEl = document.getElementById("image-upload-alert");
      const listEl = document.getElementById("image-preview-list");

      dropzone.addEventListener("click", () => fileInput.click());

      dropzone.addEventListener("dragover", (e) => {
        e.preventDefault();
        dropzone.classList.add("drag-over");
      });
      dropzone.addEventListener("dragleave", () => dropzone.classList.remove("drag-over"));
      dropzone.addEventListener("drop", (e) => {
        e.preventDefault();
        dropzone.classList.remove("drag-over");
        if (e.dataTransfer.files.length) {
          fileInput.files = e.dataTransfer.files;
          uploadImage(fileInput.files[0]);
        }
      });

      fileInput.addEventListener("change", () => {
        if (fileInput.files.length) uploadImage(fileInput.files[0]);
      });

      async function loadImageList() {
        try {
          const res = await fetch(`${API}/upload`);
          const images = await res.json();
          if (!res.ok) throw new Error(images.error || "Failed to load images");
          renderImageList(images);
        } catch (err) {
          listEl.innerHTML = `<div class="empty-state"><p>Could not load images: ${escapeHtml(err.message)}</p></div>`;
        }
      }

      function renderImageList(images) {
        if (!images || images.length === 0) {
          listEl.innerHTML = '<div class="empty-state"><p>No images uploaded yet.</p></div>';
          return;
        }
        listEl.innerHTML = images.map((img) => `
          <div class="image-preview-card" data-filename="${escapeHtml(img.filename)}">
            <img src="${escapeHtml(img.url)}?t=${Date.now()}" alt="Uploaded image" loading="lazy" />
            <div class="image-preview-actions">
              <button class="btn btn-sm btn-text" onclick="window.copyImageUrl('${escapeHtml(img.url)}')" title="Copy URL">📋</button>
              <button class="btn btn-sm btn-text" onclick="window.deleteImage('${escapeHtml(img.filename)}')" title="Delete">🗑️</button>
            </div>
            <div style="padding:0.5rem; font-size:0.75rem; color:var(--text-soft); word-break:break-all; background:var(--ivory-soft);">
              ${escapeHtml(img.url)}
            </div>
          </div>
        `).join("");
      }

      async function uploadImage(file) {
        alertEl.textContent = "";
        alertEl.className = "form-alert";
        alertEl.style.display = "none";

        const formData = new FormData();
        formData.append("image", file);

        try {
          const data = await apiUploadForm(`${API}/upload`, formData);
          alertEl.className = "form-alert success";
          alertEl.textContent = `Uploaded: ${escapeHtml(data.filename)}`;
          alertEl.style.display = "block";
          toast("Image uploaded.");
          loadImageList();
        } catch (err) {
          alertEl.className = "form-alert error";
          alertEl.textContent = err.message || "Upload failed.";
          alertEl.style.display = "block";
          toast("Upload failed: " + err.message, "error");
        }
      }

      window.copyImageUrl = (url) => {
        navigator.clipboard.writeText(url).then(() => {
          toast("URL copied to clipboard.");
        }).catch(() => {
          const textArea = document.createElement("textarea");
          textArea.value = url;
          document.body.appendChild(textArea);
          textArea.select();
          document.execCommand("copy");
          document.body.removeChild(textArea);
          toast("URL copied to clipboard.");
        });
      };

      window.deleteImage = async (filename) => {
        const ok = await confirmAction("Delete image", "This will remove the image from the server. Any portfolio or people items using it will show a broken image.", "Delete");
        if (!ok) return;
        try {
          // Attach CSRF token header manually for DELETE
          const headers = {};
          if (csrfToken) headers["X-CSRF-Token"] = csrfToken;
          const res = await fetch(`${API}/upload/${encodeURIComponent(filename)}`, {
            method: "DELETE",
            headers,
          });
          const data = await res.json();
          if (!res.ok) throw new Error(data.error || "Delete failed");
          toast("Image deleted.");
          loadImageList();
        } catch (err) {
          toast("Delete failed: " + err.message, "error");
        }
      };

      loadImageList();
    } catch (err) {
      contentArea.innerHTML = `<div class="empty-state"><h3>Error loading images</h3><p>${escapeHtml(err.message)}</p></div>`;
    }
  }

  // ═════════════════════════════════════════════════════════
  // EMAIL
  // ═════════════════════════════════════════════════════════

  async function renderEmail() {
    try {
      const status = await apiFetch(`${API}/email/status`);
      const templates = await apiFetch(`${API}/email/templates`);

      contentArea.innerHTML = `
        <h2>Email automation</h2>
        <div class="admin-card">
          <h3>Configuration</h3>
          <div class="email-status">
            <div class="status-row">
              <span class="status-label">Provider</span>
              <span class="status-value">${escapeHtml(status.provider || "smtp")}</span>
            </div>
            <div class="status-row">
              <span class="status-label">Sender email</span>
              <span class="status-value">${escapeHtml(status.from || "Not set")}</span>
            </div>
            <div class="status-row">
              <span class="status-label">Studio inbox</span>
              <span class="status-value">${escapeHtml(status.studioInbox || "loopcampusdigitalstudio@gmail.com")}</span>
            </div>
            <div class="status-row">
              <span class="status-label">Contact notifications</span>
              <span class="status-value ${status.notifyEnabled ? "ok" : "missing"}">
                ${status.notifyEnabled ? "Enabled" : "Disabled"}
              </span>
            </div>
            <div class="status-row">
              <span class="status-label">Visitor acknowledgement</span>
              <span class="status-value ${status.ackEnabled ? "ok" : "missing"}">
                ${status.ackEnabled ? "Enabled" : "Disabled"}
              </span>
            </div>
          </div>
          <div class="status-hint">
            To configure email, set these variables in <code>.env</code> and restart the server:
            <br><code>EMAIL_PROVIDER=smtp</code><br>
            <code>SMTP_HOST</code>, <code>SMTP_PORT</code>, <code>SMTP_USER</code>,
            <code>SMTP_PASS</code>, <code>EMAIL_FROM</code>, <code>STUDIO_INBOX</code><br>
            Current status: ${escapeHtml(status.error || "Configured")}
          </div>
          <div style="margin-top:1rem; display:flex; gap:0.75rem;">
            <button class="btn btn-primary" id="btn-test-email">Send test email</button>
          </div>
        </div>

        <div class="admin-card">
          <h3>Email templates</h3>
          <div class="form-grid">
            <div class="field checkbox-field">
              <input type="checkbox" id="email-ack" ${templates.ackEnabled ? "checked" : ""} />
              <label for="email-ack">Send acknowledgement to contact form visitors</label>
            </div>
            <div class="field">
              <label>Acknowledgement subject</label>
              <input id="email-ack-subject" type="text" value="${escapeHtml(templates.ackSubject || "")}" />
            </div>
            <div class="field">
              <label>Acknowledgement body (use {{name}} for the visitor's name)</label>
              <textarea id="email-ack-body" rows="4">${escapeHtml(templates.ackBody || "")}</textarea>
            </div>
            <div class="field checkbox-field">
              <input type="checkbox" id="email-notify" ${templates.notifyEnabled ? "checked" : ""} />
              <label for="email-notify">Send contact notification to studio inbox</label>
            </div>
          </div>
          <div style="display:flex; gap:0.75rem; margin-top:1rem;">
            <button class="btn btn-primary" id="btn-save-email">Save email settings</button>
          </div>
        </div>
      `;

      document.getElementById("btn-test-email").addEventListener("click", async () => {
        try {
          const res = await fetch(`${API}/email/test`, {
            method: "POST",
            headers: { "Content-Type": "application/json", ...(csrfToken ? { "X-CSRF-Token": csrfToken } : {}) },
          });
          const data = await res.json();
          if (!res.ok) throw new Error(data.error || "Test failed");
          toast(data.message || "Test email sent.");
        } catch (err) {
          toast("Test email failed: " + err.message, "error");
        }
      });

      document.getElementById("btn-save-email").addEventListener("click", async () => {
        try {
          await apiFetch(`${API}/email/templates`, {
            method: "PUT",
            body: JSON.stringify({
              ackEnabled: document.getElementById("email-ack").checked,
              ackSubject: document.getElementById("email-ack-subject").value,
              ackBody: document.getElementById("email-ack-body").value,
              notifyEnabled: document.getElementById("email-notify").checked,
            }),
          });
          toast("Email settings saved.");
        } catch (err) {
          toast("Save failed: " + err.message, "error");
        }
      });
    } catch (err) {
      contentArea.innerHTML = `<div class="empty-state"><h3>Error loading email settings</h3><p>${escapeHtml(err.message)}</p></div>`;
    }
  }

  // ═════════════════════════════════════════════════════════
  // SETTINGS (site config / maintenance)
  // ═════════════════════════════════════════════════════════

  async function renderSettings() {
    try {
      const settings = await apiFetch(`${ADMIN_API}/settings`);
      contentArea.innerHTML = `
        <h2>Settings</h2>
        <div class="admin-card">
          <h3>Maintenance mode</h3>
          <div class="form-grid">
            <div class="field checkbox-field">
              <input type="checkbox" id="maint-mode" ${settings.maintenance_mode === "1" ? "checked" : ""} />
              <label for="maint-mode">Enable maintenance mode (public site shows a notice)</label>
            </div>
          </div>
          <div style="margin-top:1rem; display:flex; gap:0.75rem;">
            <button class="btn btn-primary" id="btn-save-maint">Save</button>
          </div>
        </div>

        <div class="admin-card">
          <h3>Session &amp; security</h3>
          <p class="field-help">Admin session expires after 8 hours. Login is rate-limited to 5 attempts per 15 minutes per IP. Only you (loopcampus.online) can administer this site.</p>
        </div>
      `;

      document.getElementById("btn-save-maint").addEventListener("click", async () => {
        try {
          await apiFetch(`${ADMIN_API}/settings/maintenance_mode`, {
            method: "PUT",
            body: JSON.stringify({ value: document.getElementById("maint-mode").checked ? "1" : "0" }),
          });
          toast("Maintenance mode updated.");
        } catch (err) {
          toast("Save failed: " + err.message, "error");
        }
      });
    } catch (err) {
      contentArea.innerHTML = `<div class="empty-state"><h3>Error loading settings</h3><p>${escapeHtml(err.message)}</p></div>`;
    }
  }

  // ═════════════════════════════════════════════════════════
  // Shared helpers exposed on window.app
  // ═════════════════════════════════════════════════════════

  window.app.toggleVisible = async (table, id, current) => {
    try {
      await apiFetch(`${ADMIN_API}/${table}/${id}`, {
        method: "PUT",
        body: JSON.stringify({ visible: current === 1 ? 0 : 1 }),
      });
      setDirty(false);
      loadSection(currentSection);
      toast("Visibility updated.");
    } catch (err) {
      toast("Failed: " + err.message, "error");
    }
  };

  window.app.deleteItem = async (table, id) => {
    const ok = await confirmAction("Delete item", "This will remove the item from the public website. This cannot be undone.", "Delete");
    if (!ok) return;
    try {
      await apiFetch(`${ADMIN_API}/${table}/${id}`, { method: "DELETE" });
      setDirty(false);
      loadSection(currentSection);
      toast("Item deleted.");
    } catch (err) {
      toast("Delete failed: " + err.message, "error");
    }
  };

  // ── Start ───────────────────────────────────────────────
  init();

})();
