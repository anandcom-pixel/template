/**
 * ==========================================================================
 * FIREBASE & ADMIN CONFIGURATION
 * ==========================================================================
 * Static-site Firebase Firestore setup for Enquiries and Program Registrations.
 *
 * NOTE ON CLIENT-SIDE ADMIN MODE:
 * The built-in Admin Edit Mode (default credentials below + sessionStorage /
 * localStorage) is intended for quick demo or single-browser editing on static
 * hosting. For multi-user authentication and live content syncing across
 * devices, connect this template to Firebase Auth or a Cloudflare Worker + D1.
 */
const firebaseConfig = {
  apiKey: "AIzaSyCVlwru1cIz3hGscG0k_MEhj9c8jxZWIe0",
  authDomain: "templatemaker-8e63d.firebaseapp.com",
  projectId: "templatemaker-8e63d",
  storageBucket: "templatemaker-8e63d.firebasestorage.app",
  messagingSenderId: "622032711979",
  appId: "1:622032711979:web:c1848747ce361aff76d56e",
  measurementId: "G-N73S1R5Y7R"
};

const COLLECTIONS = {
  enquiries: "template_enquiries",
  registrations: "template_registrations",
  settingsCollection: "template_settings",
  settingsDocId: "site"
};

const ADMIN_CONFIG = {
  username: "admin",
  password: "template1234",
  demoUsername: "demo",
  demoPassword: "demo",
  contentStorageKey: "template_site_content_v1",
  demoStorageKey: "template_demo_preview_v1",
  sessionKey: "template_admin_session_v1"
};

const VALID_THEMES = [
  "blue",
  "cream-black",
  "dark-pink",
  "blue-mint",
  "forest-ivory-yellow"
];
const DEFAULT_THEME = "blue";
const DEFAULT_WHATSAPP_MESSAGE =
  "Hi, I saw your website and would like to enquire about your services.";

const defaultSiteContent = {};
let db = null;
let currentBrandLogo = "";
let currentTheme = DEFAULT_THEME;
let currentWhatsApp = {
  whatsappNumber: "",
  whatsappMessage: DEFAULT_WHATSAPP_MESSAGE,
  whatsappEnabled: true
};
let currentRole = null; // null | "admin" | "demo"
let isAdminMode = false;
let toastTimer = null;

function initFirebase() {
  if (typeof firebase === "undefined") {
    console.error("Firebase SDK failed to load.");
    return null;
  }
  try {
    if (!firebase.apps.length) {
      firebase.initializeApp(firebaseConfig);
    }
    db = firebase.firestore();
    return db;
  } catch (error) {
    console.error("Failed to initialize Firebase Firestore:", error);
    return null;
  }
}

function getFirestoreDb() {
  return db || initFirebase();
}

/**
 * Updates the total message count badge in the Admin Toolbar.
 */
async function refreshInboxCounts() {
  const firestore = getFirestoreDb();
  const badgeEl = document.getElementById("admin-messages-count");
  const enqCountEl = document.getElementById("inbox-count-enquiries");
  const regCountEl = document.getElementById("inbox-count-registrations");
  if (!firestore || !badgeEl) return;

  try {
    const [enqRes, regRes] = await Promise.allSettled([
      firestore.collection(COLLECTIONS.enquiries).get(),
      firestore.collection(COLLECTIONS.registrations).get()
    ]);

    let total = 0;
    if (enqRes.status === "fulfilled") {
      if (enqCountEl) enqCountEl.textContent = String(enqRes.value.size);
      total += enqRes.value.size;
    } else {
      console.error(`Failed to count ${COLLECTIONS.enquiries}:`, enqRes.reason);
    }

    if (regRes.status === "fulfilled") {
      if (regCountEl) regCountEl.textContent = String(regRes.value.size);
      total += regRes.value.size;
    } else {
      console.error(`Failed to count ${COLLECTIONS.registrations}:`, regRes.reason);
    }

    badgeEl.textContent = String(total);
  } catch (error) {
    console.error("Failed to refresh inbox counts:", error);
  }
}

document.addEventListener("DOMContentLoaded", () => {
  initFirebase();
  captureDefaultSiteContent();
  loadSavedSiteContent();
  syncProgramsToForm();
  initFooterYear();
  initMobileNavigation();
  initActiveSectionHighlight();
  initContactForm();
  initProgramRegistration();
  initAdminEditMode();
});

/**
 * Keeps the footer copyright year current automatically.
 */
function initFooterYear() {
  const yearEl = document.getElementById("current-year");
  if (yearEl) {
    yearEl.textContent = String(new Date().getFullYear());
  }
}

/**
 * Accessible mobile hamburger navigation toggle.
 */
function initMobileNavigation() {
  const toggleBtn = document.getElementById("nav-toggle");
  const navMenu = document.getElementById("primary-navigation");
  if (!toggleBtn || !navMenu) return;

  const setMenuOpen = (isOpen) => {
    toggleBtn.setAttribute("aria-expanded", String(isOpen));
    navMenu.classList.toggle("is-open", isOpen);
  };

  toggleBtn.addEventListener("click", () => {
    const currentlyOpen = toggleBtn.getAttribute("aria-expanded") === "true";
    setMenuOpen(!currentlyOpen);
  });

  // Close mobile menu when a nav link or CTA is clicked
  navMenu.querySelectorAll("a").forEach((link) => {
    link.addEventListener("click", () => setMenuOpen(false));
  });

  // Close on Escape key
  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape" && navMenu.classList.contains("is-open")) {
      setMenuOpen(false);
      toggleBtn.focus();
    }
  });

  // Close when clicking outside the header
  document.addEventListener("click", (event) => {
    if (
      navMenu.classList.contains("is-open") &&
      !navMenu.contains(event.target) &&
      !toggleBtn.contains(event.target)
    ) {
      setMenuOpen(false);
    }
  });
}

/**
 * Highlights the active navigation link based on scroll position.
 */
function initActiveSectionHighlight() {
  const navLinks = Array.from(document.querySelectorAll(".nav-link"));
  const sections = navLinks
    .map((link) => {
      const id = link.getAttribute("href");
      return id && id.startsWith("#") ? document.querySelector(id) : null;
    })
    .filter(Boolean);

  if (!("IntersectionObserver" in window) || sections.length === 0) return;

  const observer = new IntersectionObserver(
    (entries) => {
      entries.forEach((entry) => {
        if (!entry.isIntersecting) return;
        const activeId = `#${entry.target.id}`;
        navLinks.forEach((link) => {
          link.classList.toggle("is-active", link.getAttribute("href") === activeId);
        });
      });
    },
    { rootMargin: "-40% 0px -50% 0px" }
  );

  sections.forEach((section) => observer.observe(section));
}

/**
 * Shared helpers for inline form feedback, validation, and submission.
 */
function showFormStatus(statusBox, type, message) {
  statusBox.textContent = message;
  statusBox.className = `form-status ${type === "success" ? "is-success" : "is-error"}`;
  statusBox.hidden = false;
}

function clearFormStatus(statusBox) {
  statusBox.hidden = true;
  statusBox.textContent = "";
  statusBox.className = "form-status";
}

function validateFormField(field) {
  const errorMsg = field.validate(field.el.value);
  field.errorEl.textContent = errorMsg;
  field.el.setAttribute("aria-invalid", errorMsg ? "true" : "false");
  return !errorMsg;
}

function bindInteractiveValidation(fields) {
  fields.forEach((field) => {
    const eventName = field.el.tagName === "SELECT" ? "change" : "input";
    field.el.addEventListener(eventName, () => {
      if (field.el.getAttribute("aria-invalid") === "true") {
        validateFormField(field);
      }
    });
  });
}

/**
 * Saves a validated form submission directly to a Firestore collection.
 */
async function saveToFirestoreCollection({
  collectionName,
  payload,
  form,
  fields,
  submitBtn,
  statusBox,
  successMessage,
  errorMessage
}) {
  const originalBtnText = submitBtn.textContent;
  submitBtn.disabled = true;
  submitBtn.textContent = "Sending...";

  try {
    const firestore = getFirestoreDb();
    if (!firestore) {
      throw new Error("Firestore is unavailable.");
    }

    await firestore.collection(collectionName).add({
      ...payload,
      createdAt: firebase.firestore.FieldValue.serverTimestamp(),
      status: "new"
    });

    showFormStatus(statusBox, "success", successMessage);
    form.reset();
    fields.forEach((field) => field.el.setAttribute("aria-invalid", "false"));

    if (currentRole === "admin") {
      refreshInboxCounts();
    }
  } catch (error) {
    console.error(`Error saving to ${collectionName}:`, error);
    showFormStatus(statusBox, "error", errorMessage);
  } finally {
    submitBtn.disabled = false;
    submitBtn.textContent = originalBtnText;
  }
}

/**
 * Validates and submits the General Enquiries form to Firestore.
 */
function initContactForm() {
  const form = document.getElementById("contact-form");
  if (!form) return;

  const nameInput = document.getElementById("contact-name");
  const emailInput = document.getElementById("contact-email");
  const subjectSelect = document.getElementById("contact-subject");
  const messageInput = document.getElementById("contact-message");
  const submitBtn = document.getElementById("contact-submit");
  const statusBox = document.getElementById("form-status");

  const fields = [
    {
      el: nameInput,
      errorEl: document.getElementById("error-name"),
      validate: (val) => (val.trim().length >= 2 ? "" : "Please enter your name.")
    },
    {
      el: emailInput,
      errorEl: document.getElementById("error-email"),
      validate: (val) =>
        /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(val.trim())
          ? ""
          : "Please enter a valid email address."
    },
    {
      el: subjectSelect,
      errorEl: document.getElementById("error-subject"),
      validate: (val) => (val.trim() ? "" : "Please choose a subject or track.")
    },
    {
      el: messageInput,
      errorEl: document.getElementById("error-message"),
      validate: (val) =>
        val.trim().length >= 10
          ? ""
          : "Please include a short message (at least 10 characters)."
    }
  ];

  bindInteractiveValidation(fields);

  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    clearFormStatus(statusBox);

    const results = fields.map(validateFormField);
    const firstInvalidIndex = results.indexOf(false);
    if (firstInvalidIndex !== -1) {
      fields[firstInvalidIndex].el.focus();
      return;
    }

    const payload = {
      name: nameInput.value.trim(),
      email: emailInput.value.trim(),
      subject: subjectSelect.value.trim(),
      message: messageInput.value.trim()
    };

    await saveToFirestoreCollection({
      collectionName: COLLECTIONS.enquiries,
      form,
      fields,
      submitBtn,
      statusBox,
      payload,
      successMessage: "Message sent! I will reply soon.",
      errorMessage: "Sorry, we couldn’t send your message right now. Please try again."
    });
  });
}

/**
 * Wires program card "Register / Show Interest" buttons and handles
 * the Upcoming Programs registration form submission.
 */
function initProgramRegistration() {
  const form = document.getElementById("program-form");
  if (!form) return;

  const nameInput = document.getElementById("program-name");
  const emailInput = document.getElementById("program-email");
  const phoneInput = document.getElementById("program-phone");
  const programSelect = document.getElementById("program-select");
  const noteInput = document.getElementById("program-note");
  const submitBtn = document.getElementById("program-submit");
  const statusBox = document.getElementById("program-form-status");
  const preferenceError = document.getElementById("error-program-preference");

  const fields = [
    {
      el: nameInput,
      errorEl: document.getElementById("error-program-name"),
      validate: (val) => (val.trim().length >= 2 ? "" : "Please enter your full name.")
    },
    {
      el: emailInput,
      errorEl: document.getElementById("error-program-email"),
      validate: (val) =>
        /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(val.trim())
          ? ""
          : "Please enter a valid email address."
    },
    {
      el: programSelect,
      errorEl: document.getElementById("error-program-select"),
      validate: (val) => (val.trim() ? "" : "Please select a program.")
    }
  ];

  bindInteractiveValidation(fields);

  // Wire each program card button to pre-select that program and focus Name
  document.querySelectorAll(".program-select-btn").forEach((button) => {
    button.addEventListener("click", (event) => {
      if (isAdminMode && button.querySelector('[data-editable][contenteditable="true"]')) {
        event.preventDefault();
        return;
      }
      const selectedProgram = button.getAttribute("data-program");
      if (selectedProgram) {
        programSelect.value = selectedProgram;
        validateFormField(fields[2]);
      }
      clearFormStatus(statusBox);
      nameInput.scrollIntoView({ behavior: "smooth", block: "center" });
      nameInput.focus({ preventScroll: true });
    });
  });

  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    clearFormStatus(statusBox);
    if (preferenceError) preferenceError.textContent = "";

    const results = fields.map(validateFormField);
    const firstInvalidIndex = results.indexOf(false);
    if (firstInvalidIndex !== -1) {
      fields[firstInvalidIndex].el.focus();
      return;
    }

    const selectedPref = form.querySelector('input[name="preference"]:checked');
    if (!selectedPref) {
      if (preferenceError) {
        preferenceError.textContent = "Please choose an attendance preference.";
      }
      const firstRadio = form.querySelector('input[name="preference"]');
      if (firstRadio) firstRadio.focus();
      return;
    }

    const payload = {
      name: nameInput.value.trim(),
      email: emailInput.value.trim(),
      phone: phoneInput ? phoneInput.value.trim() : "",
      program: programSelect.value.trim(),
      preference: selectedPref.value,
      notes: noteInput ? noteInput.value.trim() : ""
    };

    await saveToFirestoreCollection({
      collectionName: COLLECTIONS.registrations,
      form,
      fields,
      submitBtn,
      statusBox,
      payload,
      successMessage: "Registration received!",
      errorMessage: "Sorry, we couldn’t submit your registration right now. Please try again."
    });
  });
}

/**
 * ==========================================================================
 * ADMIN EDIT MODE (CONTENT PERSISTENCE, LOGIN, TOOLBAR, JSON IMPORT/EXPORT)
 * ==========================================================================
 */
function captureDefaultSiteContent() {
  document.querySelectorAll("[data-editable]").forEach((el) => {
    const key = el.getAttribute("data-editable");
    if (key) {
      defaultSiteContent[key] = el.textContent.trim();
    }
  });
}

function collectEditableContent() {
  const data = {};
  document.querySelectorAll("[data-editable]").forEach((el) => {
    const key = el.getAttribute("data-editable");
    if (key) {
      data[key] = el.textContent.trim();
    }
  });
  data.brand_logo = currentBrandLogo;
  data.site_theme = currentTheme;
  data.whatsappNumber = currentWhatsApp.whatsappNumber;
  data.whatsappMessage = currentWhatsApp.whatsappMessage;
  data.whatsappEnabled = currentWhatsApp.whatsappEnabled;
  return data;
}

function collectDemoEditableContent() {
  const data = {};
  document.querySelectorAll("[data-editable]").forEach((el) => {
    if (!isElementEditableForRole(el, "demo")) return;
    const key = el.getAttribute("data-editable");
    if (key) {
      data[key] = el.textContent.trim();
    }
  });
  data.site_theme = currentTheme;
  return data;
}

function isElementEditableForRole(el, role) {
  if (role === "admin") return true;
  if (role === "demo") {
    return Boolean(el.closest(".site-header, #home, #services, .programs-list-col"));
  }
  return false;
}

function applyTheme(themeId) {
  const validTheme = VALID_THEMES.includes(themeId) ? themeId : DEFAULT_THEME;
  currentTheme = validTheme;
  document.documentElement.setAttribute("data-theme", validTheme);

  const themeSelect = document.getElementById("admin-theme-select");
  if (themeSelect && themeSelect.value !== validTheme) {
    themeSelect.value = validTheme;
  }

  document.querySelectorAll(".theme-swatch").forEach((swatch) => {
    swatch.classList.toggle("is-active", swatch.getAttribute("data-theme-option") === validTheme);
  });
}

function sanitizeWhatsAppNumber(raw) {
  return String(raw || "").replace(/[^\d]/g, "");
}

function applyWhatsAppSettings(settings) {
  if (settings && typeof settings === "object") {
    if (typeof settings.whatsappNumber === "string") {
      currentWhatsApp.whatsappNumber = settings.whatsappNumber.trim();
    }
    if (typeof settings.whatsappMessage === "string") {
      currentWhatsApp.whatsappMessage =
        settings.whatsappMessage.trim() || DEFAULT_WHATSAPP_MESSAGE;
    }
    if (typeof settings.whatsappEnabled === "boolean") {
      currentWhatsApp.whatsappEnabled = settings.whatsappEnabled;
    }
  }

  const floatBtn = document.getElementById("whatsapp-float-btn");
  if (!floatBtn) return;

  const cleanNumber = sanitizeWhatsAppNumber(currentWhatsApp.whatsappNumber);
  if (!currentWhatsApp.whatsappEnabled || !cleanNumber) {
    floatBtn.setAttribute("href", "#");
    floatBtn.hidden = true;
    return;
  }

  const message = currentWhatsApp.whatsappMessage || DEFAULT_WHATSAPP_MESSAGE;
  floatBtn.setAttribute(
    "href",
    `https://wa.me/${cleanNumber}?text=${encodeURIComponent(message)}`
  );
  floatBtn.hidden = false;
}

async function loadSiteSettingsFromFirestore() {
  const firestore = getFirestoreDb();
  if (!firestore) return;

  try {
    const doc = await firestore
      .collection(COLLECTIONS.settingsCollection)
      .doc(COLLECTIONS.settingsDocId)
      .get();
    if (!doc.exists) return;

    const data = doc.data() || {};
    if (data.content && typeof data.content === "object") {
      applySiteContent(data.content);
    }
    if (typeof data.theme === "string" && VALID_THEMES.includes(data.theme)) {
      applyTheme(data.theme);
    }
    applyWhatsAppSettings({
      whatsappNumber:
        typeof data.whatsappNumber === "string"
          ? data.whatsappNumber
          : currentWhatsApp.whatsappNumber,
      whatsappMessage:
        typeof data.whatsappMessage === "string"
          ? data.whatsappMessage
          : currentWhatsApp.whatsappMessage,
      whatsappEnabled:
        typeof data.whatsappEnabled === "boolean"
          ? data.whatsappEnabled
          : currentWhatsApp.whatsappEnabled
    });
  } catch (error) {
    console.error(
      `Failed to load ${COLLECTIONS.settingsCollection}/${COLLECTIONS.settingsDocId} from Firestore:`,
      error
    );
  }
}

async function saveSiteSettingsToFirestore(themeId, contentMap) {
  const firestore = getFirestoreDb();
  if (!firestore) {
    return {
      ok: false,
      errorMessage: "Firebase Firestore is not initialized."
    };
  }

  try {
    await firestore
      .collection(COLLECTIONS.settingsCollection)
      .doc(COLLECTIONS.settingsDocId)
      .set(
        {
          theme: themeId,
          content: contentMap,
          whatsappNumber: currentWhatsApp.whatsappNumber,
          whatsappMessage: currentWhatsApp.whatsappMessage,
          whatsappEnabled: currentWhatsApp.whatsappEnabled,
          updatedAt: firebase.firestore.FieldValue.serverTimestamp()
        },
        { merge: true }
      );
    return { ok: true, errorMessage: "" };
  } catch (error) {
    console.error(
      `Failed to save ${COLLECTIONS.settingsCollection}/${COLLECTIONS.settingsDocId} to Firestore:`,
      error
    );
    const code = error && error.code ? `[${error.code}] ` : "";
    const msg = (error && error.message) || String(error);
    return { ok: false, errorMessage: `${code}${msg}` };
  }
}

/**
 * Displays or hides the custom navbar logo and its Remove Logo toolbar button.
 */
function applyBrandLogo(dataUrl) {
  const logoImg = document.getElementById("brand-logo");
  const removeBtn = document.getElementById("admin-remove-logo-btn");
  const validDataUrl =
    typeof dataUrl === "string" && dataUrl.startsWith("data:image/") ? dataUrl : "";

  currentBrandLogo = validDataUrl;

  if (logoImg) {
    if (validDataUrl) {
      logoImg.src = validDataUrl;
      logoImg.hidden = false;
    } else {
      logoImg.removeAttribute("src");
      logoImg.hidden = true;
    }
  }

  if (removeBtn && currentRole === "admin") {
    removeBtn.hidden = !validDataUrl;
  }
}

function applySiteContent(contentMap) {
  if (!contentMap || typeof contentMap !== "object") return;
  document.querySelectorAll("[data-editable]").forEach((el) => {
    const key = el.getAttribute("data-editable");
    if (key && typeof contentMap[key] === "string") {
      el.textContent = contentMap[key];
    }
  });
  if (Object.prototype.hasOwnProperty.call(contentMap, "brand_logo")) {
    applyBrandLogo(contentMap.brand_logo);
  }
  if (typeof contentMap.site_theme === "string") {
    applyTheme(contentMap.site_theme);
  }
  if (
    Object.prototype.hasOwnProperty.call(contentMap, "whatsappNumber") ||
    Object.prototype.hasOwnProperty.call(contentMap, "whatsappMessage") ||
    Object.prototype.hasOwnProperty.call(contentMap, "whatsappEnabled")
  ) {
    applyWhatsAppSettings({
      whatsappNumber: contentMap.whatsappNumber,
      whatsappMessage: contentMap.whatsappMessage,
      whatsappEnabled: contentMap.whatsappEnabled
    });
  }
  syncProgramsToForm();
}

function loadSavedSiteContent() {
  try {
    const raw = localStorage.getItem(ADMIN_CONFIG.contentStorageKey);
    if (!raw) {
      applyTheme(DEFAULT_THEME);
      return;
    }
    const parsed = JSON.parse(raw);
    applySiteContent(parsed);
  } catch (error) {
    applyTheme(DEFAULT_THEME);
  }
}

/**
 * Keeps the #program-select dropdown options and card button data attributes
 * synchronized with the current program card titles.
 */
function syncProgramsToForm() {
  const selectEl = document.getElementById("program-select");
  if (!selectEl) return;

  for (let i = 1; i <= 3; i += 1) {
    const titleEl = document.querySelector(`[data-editable="programs.card${i}.title"]`);
    const buttonEl = document.querySelector(`.program-select-btn[data-program-index="${i}"]`);
    if (!titleEl) continue;

    const titleText = titleEl.textContent.trim();
    if (!titleText) continue;

    const optionEl = selectEl.options[i];
    if (optionEl) {
      optionEl.value = titleText;
      optionEl.textContent = titleText;
    }

    if (buttonEl) {
      buttonEl.setAttribute("data-program", titleText);
    }
  }
}

function showAdminToast(message) {
  const toastEl = document.getElementById("admin-toast");
  if (!toastEl) return;

  toastEl.textContent = message;
  toastEl.hidden = false;
  if (toastTimer) clearTimeout(toastTimer);
  toastTimer = setTimeout(() => {
    toastEl.hidden = true;
  }, 3200);
}

function initAdminEditMode() {
  const triggerBtn = document.getElementById("admin-login-trigger");
  const loginModal = document.getElementById("admin-login-modal");
  const loginCloseBtn = document.getElementById("admin-modal-close");
  const loginForm = document.getElementById("admin-login-form");
  const usernameInput = document.getElementById("admin-username");
  const passwordInput = document.getElementById("admin-password");
  const loginError = document.getElementById("admin-login-error");

  const toolbar = document.getElementById("admin-toolbar");
  const modeLabel = document.getElementById("admin-mode-label");
  const themeSelect = document.getElementById("admin-theme-select");
  const saveBtn = document.getElementById("admin-save-btn");
  const demoSaveBtn = document.getElementById("demo-save-btn");
  const messagesBtn = document.getElementById("admin-messages-btn");
  const messagesCountBadge = document.getElementById("admin-messages-count");
  const uploadLogoBtn = document.getElementById("admin-upload-logo-btn");
  const logoFileInput = document.getElementById("admin-logo-file");
  const removeLogoBtn = document.getElementById("admin-remove-logo-btn");
  const whatsappBtn = document.getElementById("admin-whatsapp-btn");
  const whatsappModal = document.getElementById("admin-whatsapp-modal");
  const whatsappCloseBtn = document.getElementById("admin-whatsapp-close");
  const whatsappForm = document.getElementById("admin-whatsapp-form");
  const waNumberInput = document.getElementById("admin-wa-number");
  const waMessageInput = document.getElementById("admin-wa-message");
  const waEnabledCheckbox = document.getElementById("admin-wa-enabled");
  const exportBtn = document.getElementById("admin-export-btn");
  const importBtn = document.getElementById("admin-import-btn");
  const importFileInput = document.getElementById("admin-import-file");
  const resetBtn = document.getElementById("admin-reset-btn");
  const logoutBtn = document.getElementById("admin-logout-btn");

  const inboxModal = document.getElementById("admin-inbox-modal");
  const inboxCloseBtn = document.getElementById("admin-inbox-close");
  const inboxRefreshBtn = document.getElementById("inbox-refresh-btn");
  const inboxTabEnquiries = document.getElementById("inbox-tab-enquiries");
  const inboxTabRegistrations = document.getElementById("inbox-tab-registrations");
  const inboxCountEnquiries = document.getElementById("inbox-count-enquiries");
  const inboxCountRegistrations = document.getElementById("inbox-count-registrations");
  const inboxPanelEnquiries = document.getElementById("inbox-panel-enquiries");
  const inboxPanelRegistrations = document.getElementById("inbox-panel-registrations");

  if (!triggerBtn || !loginModal || !toolbar) return;

  const setEditSession = (role) => {
    const normalizedRole = role === "admin" || role === "demo" ? role : null;
    currentRole = normalizedRole;
    isAdminMode = Boolean(normalizedRole);

    document.body.classList.toggle("is-admin-mode", isAdminMode);
    document.body.classList.toggle("is-demo-mode", normalizedRole === "demo");
    toolbar.hidden = !isAdminMode;

    if (modeLabel) {
      modeLabel.textContent =
        normalizedRole === "demo"
          ? "Demo Mode — Try Editing (Changes reset on refresh or save locally)"
          : "Admin Edit Mode Active";
    }

    if (normalizedRole === "admin") {
      triggerBtn.textContent = "Admin (Active)";
    } else if (normalizedRole === "demo") {
      triggerBtn.textContent = "Demo (Active)";
    } else {
      triggerBtn.textContent = "Admin";
    }

    // Show/hide admin-only vs demo controls
    toolbar.querySelectorAll('[data-admin-only="true"]').forEach((el) => {
      if (el === removeLogoBtn) {
        el.hidden = normalizedRole !== "admin" || !currentBrandLogo;
      } else {
        el.hidden = normalizedRole !== "admin";
      }
    });

    if (demoSaveBtn) {
      demoSaveBtn.hidden = normalizedRole !== "demo";
    }

    document.querySelectorAll("[data-editable]").forEach((el) => {
      if (isElementEditableForRole(el, normalizedRole)) {
        el.setAttribute("contenteditable", "true");
        el.setAttribute("spellcheck", "true");
      } else {
        el.removeAttribute("contenteditable");
        el.removeAttribute("spellcheck");
      }
    });

    if (normalizedRole === "admin") {
      refreshInboxCounts();
    } else {
      if (inboxModal && !inboxModal.hidden) closeModal(inboxModal);
      if (whatsappModal && !whatsappModal.hidden) closeModal(whatsappModal);
      if (messagesCountBadge) messagesCountBadge.textContent = "0";
    }
  };

  const openModal = (modalEl, focusTarget) => {
    modalEl.hidden = false;
    if (focusTarget) focusTarget.focus();
  };

  const closeModal = (modalEl) => {
    modalEl.hidden = true;
  };

  // Prevent navigation / button clicks from triggering when editing inline text
  document.addEventListener("click", (event) => {
    if (!isAdminMode) return;
    const editableEl = event.target.closest("[data-editable]");
    if (
      editableEl &&
      editableEl.getAttribute("contenteditable") === "true" &&
      editableEl.closest("a, button")
    ) {
      event.preventDefault();
    }
  });

  // Live-sync program card titles to the dropdown and prevent accidental newlines in single-line fields
  document.addEventListener("input", (event) => {
    if (!isAdminMode) return;
    const editableEl = event.target.closest("[data-editable]");
    if (!editableEl) return;

    const key = editableEl.getAttribute("data-editable") || "";
    if (/^programs\.card[1-3]\.title$/.test(key)) {
      syncProgramsToForm();
    }
  });

  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape") {
      if (!loginModal.hidden) closeModal(loginModal);
      if (inboxModal && !inboxModal.hidden) closeModal(inboxModal);
      if (whatsappModal && !whatsappModal.hidden) closeModal(whatsappModal);
      return;
    }

    if (!isAdminMode || event.key !== "Enter") return;
    const editableEl = event.target.closest("[data-editable]");
    if (!editableEl) return;

    // Allow Enter only in multi-line descriptions/bio paragraphs; keep titles, links, badges single-line
    const key = editableEl.getAttribute("data-editable") || "";
    const allowMultiline =
      key.endsWith(".desc") ||
      key.endsWith(".subtitle") ||
      key.endsWith(".lead") ||
      key.endsWith(".intro") ||
      key.startsWith("about.bio");

    if (!allowMultiline) {
      event.preventDefault();
      editableEl.blur();
    }
  });

  // Trigger button in footer
  triggerBtn.addEventListener("click", () => {
    if (isAdminMode) {
      showAdminToast("Admin Edit Mode is already active below.");
      return;
    }
    loginError.textContent = "";
    loginForm.reset();
    openModal(loginModal, usernameInput);
  });

  loginCloseBtn.addEventListener("click", () => closeModal(loginModal));
  loginModal.addEventListener("click", (event) => {
    if (event.target === loginModal) closeModal(loginModal);
  });

  // Handle login submit (supports full admin + sandboxed demo user)
  loginForm.addEventListener("submit", (event) => {
    event.preventDefault();
    loginError.textContent = "";

    const enteredUser = usernameInput.value.trim();
    const enteredPass = passwordInput.value;

    if (enteredUser === ADMIN_CONFIG.username && enteredPass === ADMIN_CONFIG.password) {
      sessionStorage.setItem(ADMIN_CONFIG.sessionKey, "admin");
      closeModal(loginModal);
      setEditSession("admin");
      showAdminToast("Admin Edit Mode enabled. Click any text to edit.");
    } else if (
      enteredUser === ADMIN_CONFIG.demoUsername &&
      enteredPass === ADMIN_CONFIG.demoPassword
    ) {
      sessionStorage.setItem(ADMIN_CONFIG.sessionKey, "demo");
      closeModal(loginModal);
      setEditSession("demo");
      showAdminToast("Demo Mode active. Try editing Header, Hero, What We Do, or Upcoming Sessions.");
    } else {
      loginError.textContent = "Invalid username or password.";
      passwordInput.value = "";
      passwordInput.focus();
    }
  });

  // Color Theme Switcher (live preview for both admin & demo)
  if (themeSelect) {
    themeSelect.addEventListener("change", () => {
      applyTheme(themeSelect.value);
    });
  }

  document.querySelectorAll(".theme-swatch").forEach((swatch) => {
    swatch.addEventListener("click", () => {
      const chosen = swatch.getAttribute("data-theme-option");
      if (chosen) applyTheme(chosen);
    });
  });

  // Save Changes (Admin) -> localStorage + Firestore template_settings/site
  saveBtn.addEventListener("click", async () => {
    if (currentRole !== "admin") return;
    syncProgramsToForm();
    const content = collectEditableContent();

    let savedLocal = false;
    try {
      localStorage.setItem(ADMIN_CONFIG.contentStorageKey, JSON.stringify(content));
      savedLocal = true;
    } catch (error) {
      console.error("Failed to save content locally:", error);
    }

    const originalText = saveBtn.textContent;
    saveBtn.disabled = true;
    saveBtn.textContent = "Saving...";

    try {
      const remoteResult = await saveSiteSettingsToFirestore(currentTheme, content);

      if (remoteResult.ok) {
        showAdminToast("Saved & synced to Firestore!");
      } else if (savedLocal) {
        showAdminToast(`Saved locally. Firestore error: ${remoteResult.errorMessage}`);
      } else {
        showAdminToast(`Save failed: ${remoteResult.errorMessage}`);
      }
    } finally {
      saveBtn.disabled = false;
      saveBtn.textContent = originalText;
    }
  });

  // Save Preview (Demo) -> localStorage demo key only (never touches live admin/Firestore)
  if (demoSaveBtn) {
    demoSaveBtn.addEventListener("click", () => {
      if (currentRole !== "demo") return;
      syncProgramsToForm();
      const demoData = collectDemoEditableContent();
      try {
        localStorage.setItem(ADMIN_CONFIG.demoStorageKey, JSON.stringify(demoData));
        sessionStorage.setItem(ADMIN_CONFIG.demoStorageKey, JSON.stringify(demoData));
        showAdminToast("Demo preview saved locally in this browser.");
      } catch (error) {
        showAdminToast("Could not save demo preview.");
      }
    });
  }

  // Upload & Remove Logo (NOTE: Large image files can hit localStorage size
  // limits (~5MB total), so compact PNG/JPG/SVG logos work best.)
  if (uploadLogoBtn && logoFileInput) {
    uploadLogoBtn.addEventListener("click", () => {
      logoFileInput.click();
    });

    logoFileInput.addEventListener("change", () => {
      const file = logoFileInput.files && logoFileInput.files[0];
      if (!file) return;

      if (!file.type.startsWith("image/")) {
        showAdminToast("Please select an image file (PNG, JPG, SVG, or WebP).");
        logoFileInput.value = "";
        return;
      }

      const reader = new FileReader();
      reader.onload = () => {
        const previousLogo = currentBrandLogo;
        const dataUrl = String(reader.result || "");
        applyBrandLogo(dataUrl);

        try {
          localStorage.setItem(
            ADMIN_CONFIG.contentStorageKey,
            JSON.stringify(collectEditableContent())
          );
          showAdminToast("Logo uploaded and saved.");
        } catch (error) {
          applyBrandLogo(previousLogo);
          showAdminToast(
            "Logo is too large for browser storage. Please use a smaller PNG/JPG/SVG."
          );
        } finally {
          logoFileInput.value = "";
        }
      };
      reader.readAsDataURL(file);
    });
  }

  if (removeLogoBtn) {
    removeLogoBtn.addEventListener("click", () => {
      applyBrandLogo("");
      try {
        localStorage.setItem(
          ADMIN_CONFIG.contentStorageKey,
          JSON.stringify(collectEditableContent())
        );
      } catch (error) {
        // Ignore storage errors if quota was not used
      }
      showAdminToast("Custom logo removed.");
    });
  }

  // WhatsApp Floating Button settings modal (Admin only)
  if (whatsappBtn && whatsappModal && whatsappForm) {
    whatsappBtn.addEventListener("click", () => {
      if (currentRole !== "admin") return;
      if (waNumberInput) waNumberInput.value = currentWhatsApp.whatsappNumber;
      if (waMessageInput) {
        waMessageInput.value =
          currentWhatsApp.whatsappMessage || DEFAULT_WHATSAPP_MESSAGE;
      }
      if (waEnabledCheckbox) {
        waEnabledCheckbox.checked = Boolean(currentWhatsApp.whatsappEnabled);
      }
      openModal(whatsappModal, waNumberInput);
    });

    if (whatsappCloseBtn) {
      whatsappCloseBtn.addEventListener("click", () => closeModal(whatsappModal));
    }
    whatsappModal.addEventListener("click", (event) => {
      if (event.target === whatsappModal) closeModal(whatsappModal);
    });

    whatsappForm.addEventListener("submit", (event) => {
      event.preventDefault();
      if (currentRole !== "admin") return;

      applyWhatsAppSettings({
        whatsappNumber: waNumberInput ? waNumberInput.value.trim() : "",
        whatsappMessage: waMessageInput
          ? waMessageInput.value.trim() || DEFAULT_WHATSAPP_MESSAGE
          : DEFAULT_WHATSAPP_MESSAGE,
        whatsappEnabled: waEnabledCheckbox ? waEnabledCheckbox.checked : true
      });

      try {
        localStorage.setItem(
          ADMIN_CONFIG.contentStorageKey,
          JSON.stringify(collectEditableContent())
        );
      } catch (error) {
        console.error("Failed to save WhatsApp settings locally:", error);
      }

      closeModal(whatsappModal);
      showAdminToast("WhatsApp preview updated. Click Save Changes to sync to Firestore.");
    });
  }

  // Inbox modal: tabs, loading, sorting, rendering, and deleting Firestore messages
  function getTimestampMillis(value) {
    if (!value) return 0;
    if (typeof value.toMillis === "function") return value.toMillis();
    if (typeof value.toDate === "function") return value.toDate().getTime();
    if (value instanceof Date) return value.getTime();
    if (typeof value === "number") return value;
    if (typeof value === "string") {
      const parsed = Date.parse(value);
      return Number.isNaN(parsed) ? 0 : parsed;
    }
    return 0;
  }

  function formatFirestoreDate(timestamp) {
    const millis = getTimestampMillis(timestamp);
    if (millis > 0) {
      return new Date(millis).toLocaleString(undefined, {
        dateStyle: "medium",
        timeStyle: "short"
      });
    }
    return "Date unavailable";
  }

  function renderInboxState(container, text, isError = false) {
    container.textContent = "";
    const msgEl = document.createElement("p");
    msgEl.className = isError ? "inbox-error" : "inbox-empty";
    if (isError) msgEl.setAttribute("role", "alert");
    msgEl.textContent = text;
    container.appendChild(msgEl);
  }

  function createInboxCard({ docId, collectionName, title, email, dateText, pills, bodyText, onDeleted }) {
    const card = document.createElement("article");
    card.className = "inbox-card";

    const header = document.createElement("div");
    header.className = "inbox-card-header";

    const titleWrap = document.createElement("div");
    const titleEl = document.createElement("h3");
    titleEl.className = "inbox-card-title";
    titleEl.textContent = title || "Anonymous";

    const emailEl = document.createElement("div");
    emailEl.className = "inbox-card-email";
    emailEl.textContent = email || "No email";

    titleWrap.appendChild(titleEl);
    titleWrap.appendChild(emailEl);

    const actionsWrap = document.createElement("div");
    actionsWrap.className = "inbox-card-actions";

    const dateEl = document.createElement("span");
    dateEl.className = "inbox-card-date";
    dateEl.textContent = dateText;

    const deleteBtn = document.createElement("button");
    deleteBtn.type = "button";
    deleteBtn.className = "inbox-delete-btn";
    deleteBtn.textContent = "Delete";
    deleteBtn.addEventListener("click", async () => {
      if (!window.confirm("Delete this message permanently?")) return;
      deleteBtn.disabled = true;
      deleteBtn.textContent = "Deleting...";
      try {
        const firestore = getFirestoreDb();
        await firestore.collection(collectionName).doc(docId).delete();
        showAdminToast("Message deleted.");
        onDeleted();
      } catch (error) {
        console.error("Failed to delete message:", error);
        showAdminToast("Could not delete message.");
        deleteBtn.disabled = false;
        deleteBtn.textContent = "Delete";
      }
    });

    actionsWrap.appendChild(dateEl);
    actionsWrap.appendChild(deleteBtn);

    header.appendChild(titleWrap);
    header.appendChild(actionsWrap);
    card.appendChild(header);

    const cleanPills = pills.filter(Boolean);
    if (cleanPills.length > 0) {
      const meta = document.createElement("div");
      meta.className = "inbox-card-meta";
      cleanPills.forEach((pillText) => {
        const pill = document.createElement("span");
        pill.className = "inbox-meta-pill";
        pill.textContent = pillText;
        meta.appendChild(pill);
      });
      card.appendChild(meta);
    }

    const msgEl = document.createElement("p");
    msgEl.className = "inbox-card-message";
    msgEl.textContent = bodyText || "No additional notes.";
    card.appendChild(msgEl);

    return card;
  }

  async function fetchSortedDocs(firestore, collectionName) {
    const snap = await firestore.collection(collectionName).get();
    return snap.docs.slice().sort((a, b) => {
      const aData = a.data() || {};
      const bData = b.data() || {};
      const aTime = aData.createdAt?.toMillis?.() || getTimestampMillis(aData.createdAt) || 0;
      const bTime = bData.createdAt?.toMillis?.() || getTimestampMillis(bData.createdAt) || 0;
      return bTime - aTime;
    });
  }

  function formatReadError(error) {
    if (!error) return "Unknown Firestore error.";
    const code = error.code ? `[${error.code}] ` : "";
    const msg = error.message || String(error);
    return `${code}${msg}`;
  }

  async function loadInboxMessages() {
    if (!inboxPanelEnquiries || !inboxPanelRegistrations) return;

    const firestore = getFirestoreDb();
    if (!firestore) {
      const initErr =
        "Firebase Firestore is not initialized. Verify that Firebase CDN scripts loaded.";
      console.error(initErr);
      renderInboxState(inboxPanelEnquiries, initErr, true);
      renderInboxState(inboxPanelRegistrations, initErr, true);
      return;
    }

    if (inboxRefreshBtn) {
      inboxRefreshBtn.disabled = true;
      inboxRefreshBtn.textContent = "Refreshing...";
    }

    renderInboxState(inboxPanelEnquiries, "Loading enquiries...");
    renderInboxState(inboxPanelRegistrations, "Loading registrations...");

    let enquiriesCount = 0;
    let regsCount = 0;

    try {
      const [enqRes, regRes] = await Promise.allSettled([
        fetchSortedDocs(firestore, COLLECTIONS.enquiries),
        fetchSortedDocs(firestore, COLLECTIONS.registrations)
      ]);

      if (enqRes.status === "fulfilled") {
        const docs = enqRes.value;
        enquiriesCount = docs.length;
        if (inboxCountEnquiries) inboxCountEnquiries.textContent = String(enquiriesCount);

        if (docs.length === 0) {
          renderInboxState(inboxPanelEnquiries, "No enquiries received yet.");
        } else {
          inboxPanelEnquiries.textContent = "";
          docs.forEach((doc) => {
            const data = doc.data() || {};
            const topic = data.subject || data.track || "";
            inboxPanelEnquiries.appendChild(
              createInboxCard({
                docId: doc.id,
                collectionName: COLLECTIONS.enquiries,
                title: data.name,
                email: data.email,
                dateText: formatFirestoreDate(data.createdAt),
                pills: [topic ? `Subject: ${topic}` : ""],
                bodyText: data.message,
                onDeleted: loadInboxMessages
              })
            );
          });
        }
      } else {
        console.error(`Failed to load ${COLLECTIONS.enquiries}:`, enqRes.reason);
        renderInboxState(
          inboxPanelEnquiries,
          `Error loading enquiries from "${COLLECTIONS.enquiries}": ${formatReadError(enqRes.reason)}`,
          true
        );
      }

      if (regRes.status === "fulfilled") {
        const docs = regRes.value;
        regsCount = docs.length;
        if (inboxCountRegistrations) inboxCountRegistrations.textContent = String(regsCount);

        if (docs.length === 0) {
          renderInboxState(inboxPanelRegistrations, "No program registrations yet.");
        } else {
          inboxPanelRegistrations.textContent = "";
          docs.forEach((doc) => {
            const data = doc.data() || {};
            inboxPanelRegistrations.appendChild(
              createInboxCard({
                docId: doc.id,
                collectionName: COLLECTIONS.registrations,
                title: data.name,
                email: data.email,
                dateText: formatFirestoreDate(data.createdAt),
                pills: [
                  data.program ? `Program: ${data.program}` : "",
                  data.preference ? `Preference: ${data.preference}` : "",
                  data.phone ? `Phone: ${data.phone}` : ""
                ],
                bodyText: data.notes || data.note || "",
                onDeleted: loadInboxMessages
              })
            );
          });
        }
      } else {
        console.error(`Failed to load ${COLLECTIONS.registrations}:`, regRes.reason);
        renderInboxState(
          inboxPanelRegistrations,
          `Error loading registrations from "${COLLECTIONS.registrations}": ${formatReadError(regRes.reason)}`,
          true
        );
      }

      if (messagesCountBadge) {
        messagesCountBadge.textContent = String(enquiriesCount + regsCount);
      }
    } catch (error) {
      console.error("Unexpected error loading Firestore inbox:", error);
      const errText = `Unexpected error loading inbox: ${formatReadError(error)}`;
      renderInboxState(inboxPanelEnquiries, errText, true);
      renderInboxState(inboxPanelRegistrations, errText, true);
    } finally {
      if (inboxRefreshBtn) {
        inboxRefreshBtn.disabled = false;
        inboxRefreshBtn.textContent = "Refresh";
      }
    }
  }

  function setInboxTab(tabName) {
    const showEnquiries = tabName === "enquiries";
    if (inboxTabEnquiries) {
      inboxTabEnquiries.classList.toggle("is-active", showEnquiries);
      inboxTabEnquiries.setAttribute("aria-selected", String(showEnquiries));
    }
    if (inboxTabRegistrations) {
      inboxTabRegistrations.classList.toggle("is-active", !showEnquiries);
      inboxTabRegistrations.setAttribute("aria-selected", String(!showEnquiries));
    }
    if (inboxPanelEnquiries) inboxPanelEnquiries.hidden = !showEnquiries;
    if (inboxPanelRegistrations) inboxPanelRegistrations.hidden = showEnquiries;
  }

  if (messagesBtn && inboxModal) {
    messagesBtn.addEventListener("click", () => {
      if (currentRole !== "admin") return;
      openModal(inboxModal, inboxCloseBtn);
      loadInboxMessages();
    });

    inboxCloseBtn.addEventListener("click", () => closeModal(inboxModal));
    inboxModal.addEventListener("click", (event) => {
      if (event.target === inboxModal) closeModal(inboxModal);
    });

    if (inboxTabEnquiries) {
      inboxTabEnquiries.addEventListener("click", () => setInboxTab("enquiries"));
    }
    if (inboxTabRegistrations) {
      inboxTabRegistrations.addEventListener("click", () => setInboxTab("registrations"));
    }
    if (inboxRefreshBtn) {
      inboxRefreshBtn.addEventListener("click", () => loadInboxMessages());
    }
  }

  // Export JSON -> site-content.json
  exportBtn.addEventListener("click", () => {
    syncProgramsToForm();
    const exportPayload = {
      version: 1,
      exportedAt: new Date().toISOString(),
      content: collectEditableContent()
    };

    const blob = new Blob([JSON.stringify(exportPayload, null, 2)], {
      type: "application/json"
    });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = "site-content.json";
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
    showAdminToast("Downloaded site-content.json.");
  });

  // Import JSON
  importBtn.addEventListener("click", () => {
    importFileInput.click();
  });

  importFileInput.addEventListener("change", () => {
    const file = importFileInput.files && importFileInput.files[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = JSON.parse(String(reader.result));
        const contentObj =
          parsed && typeof parsed.content === "object" ? parsed.content : parsed;

        if (!Object.prototype.hasOwnProperty.call(contentObj, "brand_logo")) {
          applyBrandLogo("");
        }
        applySiteContent(contentObj);
        localStorage.setItem(
          ADMIN_CONFIG.contentStorageKey,
          JSON.stringify(collectEditableContent())
        );

        showAdminToast("Imported JSON and updated page content.");
      } catch (error) {
        showAdminToast("Invalid JSON file. Please export a valid site-content.json.");
      } finally {
        importFileInput.value = "";
      }
    };
    reader.readAsText(file);
  });

  // Reset to Default (Admin only)
  resetBtn.addEventListener("click", async () => {
    if (currentRole !== "admin") return;
    const confirmed = window.confirm(
      "Reset all edited text, logo, and theme back to the default template?"
    );
    if (!confirmed) return;

    localStorage.removeItem(ADMIN_CONFIG.contentStorageKey);
    applyBrandLogo("");
    applyTheme(DEFAULT_THEME);
    applyWhatsAppSettings({
      whatsappNumber: "",
      whatsappMessage: DEFAULT_WHATSAPP_MESSAGE,
      whatsappEnabled: true
    });
    applySiteContent(defaultSiteContent);
    const remoteResult = await saveSiteSettingsToFirestore(
      DEFAULT_THEME,
      collectEditableContent()
    );
    if (remoteResult.ok) {
      showAdminToast("Reset to default template & synced to Firestore!");
    } else {
      showAdminToast(`Reset locally. Firestore error: ${remoteResult.errorMessage}`);
    }
  });

  // Logout (handles both Admin and Demo safely)
  logoutBtn.addEventListener("click", () => {
    const previousRole = currentRole;
    sessionStorage.removeItem(ADMIN_CONFIG.sessionKey);

    if (previousRole === "demo") {
      sessionStorage.removeItem(ADMIN_CONFIG.demoStorageKey);
      localStorage.removeItem(ADMIN_CONFIG.demoStorageKey);
      applyBrandLogo("");
      applyTheme(DEFAULT_THEME);
      applySiteContent(defaultSiteContent);
      loadSavedSiteContent();
      loadSiteSettingsFromFirestore();
    }

    setEditSession(null);
    showAdminToast(
      previousRole === "demo"
        ? "Exited Demo Mode. Restored live site content."
        : "Logged out of Admin Edit Mode."
    );
  });

  // Restore session if already logged in during this browser session
  const storedSession = sessionStorage.getItem(ADMIN_CONFIG.sessionKey);
  if (storedSession === "admin" || storedSession === "authenticated") {
    setEditSession("admin");
    loadSiteSettingsFromFirestore();
  } else if (storedSession === "demo") {
    try {
      const demoRaw =
        sessionStorage.getItem(ADMIN_CONFIG.demoStorageKey) ||
        localStorage.getItem(ADMIN_CONFIG.demoStorageKey);
      if (demoRaw) {
        applySiteContent(JSON.parse(demoRaw));
      }
    } catch (error) {
      // Ignore malformed demo preview
    }
    setEditSession("demo");
  } else {
    loadSiteSettingsFromFirestore();
  }
}
