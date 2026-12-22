// LoopCampus Digital Studio — public frontend logic
// Loads content from the API, renders the site, handles contact form submission,
// and adds scroll-reveal animations for a premium feel.

(function () {
  const API = "/api";

  // ── Selectors ───────────────────────────────────────────
  const els = {
    heroHeadline: document.querySelector("[data-field='hero_headline']"),
    heroSubhead: document.querySelector("[data-field='hero_subhead']"),
    heroButtonText: document.querySelector("[data-field='hero_button_text']"),
    heroButtonLink: document.querySelector("[data-field='hero_button_link']"),
    servicesList: document.getElementById("services-list"),
    portfolioList: document.getElementById("portfolio-list"),
    peopleList: document.getElementById("people-list"),
    servicesHeading: document.querySelector("[data-field='services_headline']"),
    servicesDek: document.querySelector("[data-field='services_dek']"),
    portfolioHeading: document.querySelector("[data-field='portfolio_headline']"),
    portfolioDek: document.querySelector("[data-field='portfolio_dek']"),
    aboutHeading: document.querySelector("[data-field='about_headline']"),
    aboutBody: document.querySelector("[data-field='about_body']"),
    contactHeadline: document.querySelector("[data-field='contact_headline']"),
    contactDek: document.querySelector("[data-field='contact_dek']"),
    contactEmail: document.querySelector("[data-field='contact_email']"),
    contactPhone: document.querySelector("[data-field='contact_phone']"),
    footerTagline: document.querySelector("[data-field='footer_tagline']"),
    footerText: document.querySelector("[data-field='footer_text']"),
    socialLinks: document.querySelectorAll(".social-link"),
    contactForm: document.getElementById("contact-form"),
    contactAlert: document.getElementById("contact-form-alert"),
    navToggle: document.querySelector(".nav-toggle"),
    primaryNav: document.getElementById("primary-nav"),
    header: document.querySelector(".site-header"),
  };

  // ── Helpers ─────────────────────────────────────────────
  function setText(el, value) {
    if (!el) return;
    el.textContent = value || "";
  }

  function setAttr(el, attr, value) {
    if (!el) return;
    el.setAttribute(attr, value || "");
  }

  function escapeHtml(text) {
    if (!text) return "";
    const div = document.createElement("div");
    div.textContent = text;
    return div.innerHTML;
  }

  function imageWithFallback(url, alt) {
    if (!url) return "";
    return `<img src="${escapeHtml(url)}" alt="${escapeHtml(alt || "Project image")}" class="portfolio-image" loading="lazy" />`;
  }

  // ── Load settings ───────────────────────────────────────
  async function loadSettings() {
    try {
      const res = await fetch(`${API}/settings`);
      if (!res.ok) throw new Error("Failed to load settings");
      const settings = await res.json();
      applySettings(settings);
    } catch (err) {
      console.error("Settings load error:", err);
    }
  }

  function applySettings(s) {
    setText(els.heroHeadline, s.hero_headline);
    setText(els.heroSubhead, s.hero_subhead);
    if (els.heroButtonText) {
      setText(els.heroButtonText, s.hero_button_text || "Get in touch");
      els.heroButtonText.href = s.hero_button_link || "#contact";
    }
    if (els.servicesHeading) setText(els.servicesHeading, s.services_headline || "Services");
    if (els.servicesDek) setText(els.servicesDek, s.services_dek);
    if (els.portfolioHeading) setText(els.portfolioHeading, s.portfolio_headline || "Selected Work");
    if (els.portfolioDek) setText(els.portfolioDek, s.portfolio_dek);
    if (els.aboutHeading) setText(els.aboutHeading, s.about_headline || "About the studio");
    if (els.aboutBody) setText(els.aboutBody, s.about_body);
    if (els.contactHeadline) setText(els.contactHeadline, s.contact_headline || "Get in touch");
    if (els.contactDek) setText(els.contactDek, s.contact_dek);
    if (els.contactEmail) {
      setText(els.contactEmail, s.contact_email || "loopcampusdigitalstudio@gmail.com");
      els.contactEmail.href = `mailto:${s.contact_email || "loopcampusdigitalstudio@gmail.com"}`;
    }
    if (els.contactPhone) {
      setText(els.contactPhone, s.contact_phone || "9148156509");
      els.contactPhone.href = `tel:${s.contact_phone || "9148156509"}`;
    }
    if (els.footerTagline) setText(els.footerTagline, s.footer_tagline || "A student-run digital marketing and branding studio.");
    if (els.footerText) setText(els.footerText, s.footer_text || "LoopCampus Digital Studio. All rights reserved.");

    // Social links
    els.socialLinks.forEach((link) => {
      const platform = link.dataset.platform;
      const url = s[`social_${platform}`];
      if (url) {
        link.href = url;
      } else {
        link.href = "#";
        link.style.opacity = "0.4";
        link.style.pointerEvents = "none";
        link.title = `No ${platform} link configured`;
      }
    });
  }

  // ── Load services ───────────────────────────────────────
  async function loadServices() {
    try {
      const res = await fetch(`${API}/services`);
      if (!res.ok) throw new Error("Failed to load services");
      const services = await res.json();
      renderServices(services);
    } catch (err) {
      console.error("Services load error:", err);
    }
  }

  function renderServices(services) {
    if (!els.servicesList) return;
    els.servicesList.innerHTML = services.map((s) => `
      <article class="service-card reveal">
        <h3>${escapeHtml(s.title)}</h3>
        <p>${escapeHtml(s.description)}</p>
        ${s.button_text ? `<a href="${escapeHtml(s.button_link || "#")}" class="service-link">${escapeHtml(s.button_text)} <span>→</span></a>` : ""}
      </article>
    `).join("");
  }

  // ── Load portfolio ──────────────────────────────────────
  async function loadPortfolio() {
    try {
      const res = await fetch(`${API}/portfolio`);
      if (!res.ok) throw new Error("Failed to load portfolio");
      const items = await res.json();
      renderPortfolio(items);
    } catch (err) {
      console.error("Portfolio load error:", err);
    }
  }

  function renderPortfolio(items) {
    if (!els.portfolioList) return;
    els.portfolioList.innerHTML = items.map((p) => `
      <article class="portfolio-card reveal">
        ${p.is_sample ? `<span class="portfolio-sample-badge">SAMPLE</span>` : ""}
        ${p.image_url ? imageWithFallback(p.image_url, p.image_alt) : `<div class="portfolio-image-placeholder" aria-hidden="true"></div>`}
        <div class="portfolio-meta">
          <span class="portfolio-category">${escapeHtml(p.category || "Project")}</span>
          <h3 class="portfolio-title">${escapeHtml(p.title)}</h3>
          ${p.client ? `<span class="portfolio-client">${escapeHtml(p.client)}</span>` : ""}
        </div>
      </article>
    `).join("");
  }

  // ── Load people ─────────────────────────────────────────
  async function loadPeople() {
    try {
      const res = await fetch(`${API}/people`);
      if (!res.ok) throw new Error("Failed to load people");
      const people = await res.json();
      renderPeople(people);
    } catch (err) {
      console.error("People load error:", err);
    }
  }

  function renderPeople(people) {
    if (!els.peopleList) return;
    els.peopleList.innerHTML = people.map((p) => `
      <div class="person-card reveal">
        ${p.image_url
          ? `<img src="${escapeHtml(p.image_url)}" alt="${escapeHtml(p.image_alt || p.name)}" class="person-image" />`
          : `<div class="person-image" aria-hidden="true"></div>`}
        <div class="person-info">
          <h3>${escapeHtml(p.name)}</h3>
          ${p.role ? `<div class="person-role">${escapeHtml(p.role)}</div>` : ""}
          ${p.bio ? `<p class="person-bio">${escapeHtml(p.bio)}</p>` : ""}
        </div>
      </div>
    `).join("");
  }

  // ── Contact form ────────────────────────────────────────
  if (els.contactForm) {
    els.contactForm.addEventListener("submit", async (e) => {
      e.preventDefault();
      const btn = els.contactForm.querySelector(".btn-submit");
      const resetBtn = els.contactForm.querySelector(".btn-reset");
      const alert = els.contactAlert;

      alert.textContent = "";
      alert.className = "form-alert";
      alert.style.display = "none";
      btn.disabled = true;

      const formData = new FormData(els.contactForm);
      const payload = {
        name: formData.get("name"),
        email: formData.get("email"),
        subject: formData.get("subject"),
        message: formData.get("message"),
        service_of_interest: formData.get("service_of_interest") || null,
      };

      try {
        const res = await fetch(`${API}/contact`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        });

        const result = await res.json();

        if (!res.ok) {
          throw new Error(result.error || "Submission failed.");
        }

        alert.className = "form-alert success";
        alert.textContent = result.message || "Thanks — your message has been sent.";
        alert.style.display = "block";

        els.contactForm.reset();
        btn.style.display = "none";
        resetBtn.style.display = "inline-flex";
        btn.disabled = false;
      } catch (err) {
        alert.className = "form-alert error";
        alert.textContent = err.message || "Could not send your message. Please try again.";
        alert.style.display = "block";
        btn.disabled = false;
      }
    });

    if (els.contactForm.querySelector(".btn-reset")) {
      els.contactForm.querySelector(".btn-reset").addEventListener("click", () => {
        els.contactForm.reset();
        els.contactAlert.style.display = "none";
        els.contactForm.querySelector(".btn-submit").style.display = "inline-flex";
        els.contactForm.querySelector(".btn-reset").style.display = "none";
      });
    }
  }

  // ── Mobile navigation ───────────────────────────────────
  if (els.navToggle && els.primaryNav) {
    els.navToggle.addEventListener("click", () => {
      const open = els.navToggle.getAttribute("aria-expanded") === "true";
      els.navToggle.setAttribute("aria-expanded", String(!open));
      els.primaryNav.classList.toggle("open");
    });

    els.primaryNav.querySelectorAll("a").forEach((a) => {
      a.addEventListener("click", () => {
        els.navToggle.setAttribute("aria-expanded", "false");
        els.primaryNav.classList.remove("open");
      });
    });
  }

  // ── Header scroll effect ────────────────────────────────
  if (els.header) {
    let ticking = false;
    window.addEventListener("scroll", () => {
      if (!ticking) {
        window.requestAnimationFrame(() => {
          if (window.scrollY > 20) {
            els.header.classList.add("scrolled");
          } else {
            els.header.classList.remove("scrolled");
          }
          ticking = false;
        });
        ticking = true;
      }
    });
  }

  // ── Scroll reveal animations ────────────────────────────
  function revealOnScroll() {
    const reveals = document.querySelectorAll(".reveal");
    const windowHeight = window.innerHeight;
    const revealPoint = 100;

    reveals.forEach((el) => {
      const top = el.getBoundingClientRect().top;
      if (top < windowHeight - revealPoint) {
        el.classList.add("active");
      }
    });
  }

  window.addEventListener("scroll", revealOnScroll);

  // ── Initialize ──────────────────────────────────────────
  loadSettings();
  loadServices();
  loadPortfolio();
  loadPeople();

  // Trigger initial reveal check
  setTimeout(revealOnScroll, 100);

})();
