/* BharatLens — Clean Structured Controls: Directory Search/Pagination, Veg/Non-Veg Filter, Dropzone, GPS, Maps, QR */

document.addEventListener("DOMContentLoaded", () => {
  initMobileNav();
  document.getElementById("help").onclick = () =>
    document.getElementById("guide").showModal();
  initDropzone();
  initLocationToggle();
  initDirectoryControls();
  initDietFilters();
  initTabs();
  initLeafletMap();
  initQrModal();
});

function initMobileNav() {
  const btn = document.getElementById("mobileMenuBtn");
  const links = document.getElementById("navLinks");
  if (!btn || !links) return;
  const menu = (open) => {
    links.classList.toggle("open", open);
    btn.setAttribute("aria-expanded", open);
  };
  btn.onclick = () => menu(!links.classList.contains("open"));
  links.addEventListener("click", () => menu(false));
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && links.classList.contains("open")) {
      menu(false);
      btn.focus();
    }
  });
  document
    .getElementById("quick")
    ?.addEventListener("click", () =>
      document.getElementById("quickDialog").showModal(),
    );
}

function initDirectoryControls() {
  const cards = [...document.querySelectorAll("[data-region-card]")];
  if (!cards.length) return;
  const get = (id) => document.getElementById(id);
  const pills = [...document.querySelectorAll("[data-region-filter]")];
  const search = get("directorySearch");
  const toggle = get("toggleAllCardsBtn");
  const savedLink = document.querySelector(".saved");
  const key = "bharat.saved." + document.body.dataset.account;
  let saved = new Set();
  try {
    saved = new Set(JSON.parse(localStorage.getItem(key) || "[]"));
  } catch {}
  let region = "All",
    expanded = false;
  const highlights = ["taj_mahal", "alleppey", "hawa_mahal", "kedarnath"];
  const rank = (card) => {
    const index = highlights.indexOf(
      card.querySelector("img").src.split("/").pop().split(".")[0],
    );
    return index < 0 ? highlights.length : index;
  };
  cards.sort((a, b) => rank(a) - rank(b));
  document.querySelector(".places").append(...cards);
  const preview = get("previewPlace");
  document.querySelectorAll("[data-summary]").forEach((link) => {
    link.addEventListener("click", (event) => {
      if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey)
        return;
      event.preventDefault();
      preview.querySelector("img").src = link.querySelector("img").src;
      get("previewTitle").textContent = link.querySelector("h3").textContent;
      preview.querySelector("span").textContent =
        link.querySelector(".location").textContent;
      preview.querySelector("p").textContent = link.dataset.summary;
      preview.querySelector("strong").textContent =
        "Best time to visit · " + link.querySelector("small").textContent;
      preview.querySelector("a").href = link.href;
      preview.showModal();
    });
  });
  function render() {
    const onlySaved = location.hash === "#saved";
    savedLink.classList.toggle("selected", onlySaved);
    savedLink.dataset.count = saved.size || "";
    document
      .querySelector(".discover")
      .classList.toggle("selected", !onlySaved);
    document.querySelector("#explore h2").textContent = onlySaved
      ? "Saved destinations"
      : "Explore destinations";
    const query = search.value.toLowerCase().trim();
    const limited = !onlySaved && region === "All" && !query;
    let count = 0;
    for (const card of cards) {
      const marked = saved.has(card.dataset.key);
      card.querySelector("button").setAttribute("aria-pressed", marked);
      const match =
        (!onlySaved || marked) &&
        (region === "All" || region === card.dataset.regionCard) &&
        card.dataset.searchText.toLowerCase().includes(query);
      if (match) count++;
      card.hidden = !match || (limited && !expanded && count > 8);
    }
    for (const pill of pills) {
      const active = pill.dataset.regionFilter === region;
      pill.classList.toggle("active", active);
      pill.setAttribute("aria-pressed", active);
    }
    get("directoryCountLabel").textContent =
      count + (count === 1 ? " destination" : " destinations");
    toggle.hidden = !limited || count <= 8;
    toggle.textContent = expanded
      ? "Show fewer"
      : "View all " + count + " destinations";
    get("nothing").hidden = get("reset").hidden = !!count;
    get("nothing").textContent =
      onlySaved && !saved.size
        ? "Tap a heart to save a destination in this browser."
        : "No matches. Try another place or region.";
  }
  cards.forEach(
    (card) =>
      (card.querySelector("button").onclick = () => {
        const id = card.dataset.key;
        if (saved.has(id)) saved.delete(id);
        else saved.add(id);
        try {
          localStorage.setItem(key, JSON.stringify([...saved]));
        } catch {}
        render();
      }),
  );
  pills.forEach(
    (pill) =>
      (pill.onclick = () => {
        region = pill.dataset.regionFilter;
        render();
      }),
  );
  search.oninput = render;
  toggle.onclick = () => {
    expanded = !expanded;
    render();
    if (!expanded) get("explore").scrollIntoView();
  };
  function navigate() {
    region = "All";
    search.value = "";
    expanded = false;
    render();
    if (["#saved", "#explore"].includes(location.hash))
      get("explore").scrollIntoView();
  }
  window.addEventListener("hashchange", navigate);
  savedLink.onclick = () => {
    if (location.hash === "#saved") navigate();
  };
  get("reset").onclick = () => {
    location.hash = "explore";
    navigate();
  };
  navigate();

  const scenes = [...document.querySelectorAll(".scene")];
  const dots = [...document.querySelectorAll(".dots button")];
  let current = 0;
  function slide(index) {
    current = (index + scenes.length) % scenes.length;
    scenes.forEach((scene, i) =>
      scene.classList.toggle("current", i === current),
    );
    dots.forEach((dot, i) => dot.setAttribute("aria-pressed", i === current));
    get("place").textContent = scenes[current].dataset.title;
  }
  dots.forEach((dot, i) => (dot.onclick = () => slide(i)));
  document
    .querySelectorAll("[data-step]")
    .forEach(
      (btn) => (btn.onclick = () => slide(current + Number(btn.dataset.step))),
    );
}
function initDietFilters() {
  const pills = document.querySelectorAll("[data-diet-filter]");
  const cards = document.querySelectorAll("[data-diet-card]");
  if (!pills.length || !cards.length) return;

  pills.forEach((pill) => {
    pill.addEventListener("click", () => {
      const mode = pill.getAttribute("data-diet-filter");
      pills.forEach((p) => {
        p.classList.remove("active");
        p.setAttribute("aria-pressed", p === pill);
      });
      pill.classList.add("active");

      cards.forEach((card) => {
        const diet = card.getAttribute("data-diet-card") || "";
        if (mode === "All") {
          card.style.display = "";
        } else if (mode === "Veg") {
          card.style.display =
            diet.includes("Veg") && diet !== "Non-Veg" ? "" : "none";
        } else if (mode === "Non-Veg") {
          card.style.display = diet.includes("Non-Veg") ? "" : "none";
        }
      });
    });
  });
}

function initDropzone() {
  const dropzone = document.getElementById("photoDropzone");
  const fileInput = document.getElementById("photoInput");
  const preview = document.getElementById("photoPreview");
  const label = document.getElementById("dropzoneLabel");
  if (!dropzone || !fileInput) return;

  const clear = document.getElementById("clearPhoto");
  const url = document.getElementById("image_url");
  const form = fileInput.form;
  const submit = form.querySelector('[type="submit"]');
  const initialLabel = label.textContent;
  dropzone.onclick = (event) => {
    if (event.target !== fileInput) fileInput.click();
  };
  dropzone.onkeydown = (event) => {
    if (["Enter", " "].includes(event.key)) {
      event.preventDefault();
      fileInput.click();
    }
  };
  clear.onclick = () => {
    fileInput.value = "";
    preview.hidden = clear.hidden = true;
    preview.removeAttribute("src");
    label.textContent = initialLabel;
    url.disabled = false;
    dropzone.focus();
  };
  function selectPhoto() {
    const file = fileInput.files[0];
    if (!file) return clear.click();
    if (
      !["image/jpeg", "image/png", "image/webp"].includes(file.type) ||
      file.size > 10485760
    ) {
      clear.click();
      label.textContent = "Choose a JPG, PNG or WebP under 10 MB.";
      return;
    }
    clear.hidden = false;
    url.disabled = true;
    url.setCustomValidity("");
    showPreview(file, preview, label);
  }
  url.oninput = () => url.setCustomValidity("");
  form.onsubmit = (event) => {
    if (!fileInput.files.length && !url.value.trim()) {
      event.preventDefault();
      url.setCustomValidity("Choose a photo or enter an image link.");
      url.reportValidity();
      return;
    }
    submit.textContent = "Finding your location…";
    submit.disabled = true;
  };
  window.addEventListener("pageshow", () => {
    submit.disabled = false;
    submit.textContent = "Identify location";
  });

  fileInput.onchange = selectPhoto;

  ["dragenter", "dragover"].forEach((evt) => {
    dropzone.addEventListener(evt, (e) => {
      e.preventDefault();
      dropzone.classList.add("drag-over");
    });
  });

  ["dragleave", "drop"].forEach((evt) => {
    dropzone.addEventListener(evt, (e) => {
      e.preventDefault();
      dropzone.classList.remove("drag-over");
    });
  });

  dropzone.addEventListener("drop", (e) => {
    const files = e.dataTransfer?.files;
    if (files && files.length > 0) {
      fileInput.files = files;
      selectPhoto();
    }
  });
}

function showPreview(file, previewEl, labelEl) {
  if (labelEl) labelEl.textContent = `Selected: ${file.name}`;
  if (!previewEl) return;
  const reader = new FileReader();
  reader.onload = (ev) => {
    previewEl.src = ev.target.result;
    previewEl.hidden = false;
  };
  reader.readAsDataURL(file);
}

function initLocationToggle() {
  const btn = document.getElementById("useGpsBtn");
  const latField = document.getElementById("browserLat");
  const lonField = document.getElementById("browserLon");
  const statusEl = document.getElementById("gpsStatus");
  if (!btn || !latField || !lonField) return;

  btn.addEventListener("click", () => {
    if (latField.value) {
      latField.value = lonField.value = "";
      statusEl.textContent = "Location removed.";
      btn.textContent = "Attach my location";
      return;
    }
    if (!navigator.geolocation) {
      if (statusEl) statusEl.textContent = "Browser GPS is unavailable.";
      return;
    }
    if (statusEl) statusEl.textContent = "Detecting location...";
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        btn.textContent = "Remove location";
        latField.value = pos.coords.latitude.toFixed(6);
        lonField.value = pos.coords.longitude.toFixed(6);
        if (statusEl)
          statusEl.textContent = `GPS attached (${latField.value}, ${lonField.value})`;
      },
      () => {
        if (statusEl)
          statusEl.textContent = "Location declined — visual AI still works.";
      },
      { timeout: 6000 },
    );
  });
}

function initTabs() {
  const buttons = document.querySelectorAll("[data-tab-target]");
  const panels = document.querySelectorAll(".tab-panel");
  if (!buttons.length) return;

  buttons.forEach((btn) => {
    btn.setAttribute("aria-controls", btn.dataset.tabTarget);
    btn.setAttribute("aria-pressed", btn.classList.contains("active"));
    btn.addEventListener("click", () => {
      const targetId = btn.getAttribute("data-tab-target");
      buttons.forEach((b) => {
        b.classList.remove("active");
        b.setAttribute("aria-pressed", b === btn);
      });
      panels.forEach((p) => p.classList.remove("active"));
      btn.classList.add("active");
      const targetPanel = document.getElementById(targetId);
      if (targetPanel) targetPanel.classList.add("active");
    });
  });

  if (window.location.hash === "#reviews") {
    const revBtn = document.querySelector('[data-tab-target="tabReviews"]');
    if (revBtn) revBtn.click();
  }
}

function initLeafletMap() {
  const mapEl = document.getElementById("travelMap");
  if (!mapEl) return;
  if (typeof L === "undefined") {
    mapEl.textContent = "Map unavailable. Use Google Maps for directions.";
    return;
  }

  let points = [];
  try {
    points = JSON.parse(mapEl.getAttribute("data-points") || "[]");
  } catch {
    points = [];
  }
  if (!points.length) {
    mapEl.textContent = "No places to map yet.";
    return;
  }

  const first = points[0];
  const map = L.map(mapEl).setView([first.lat, first.lon], 10);
  L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
    maxZoom: 18,
    attribution: "&copy; OpenStreetMap contributors",
  }).addTo(map);

  const bounds = [];
  points.forEach((pt, idx) => {
    const marker = L.marker([pt.lat, pt.lon]).addTo(map);
    const label =
      pt.distance_km !== undefined
        ? `<strong>${escapeHtml(pt.name)}</strong><br>${pt.distance_km} km away`
        : `<strong>${escapeHtml(pt.name)}</strong>${pt.score ? `<br>Match: ${pt.score}%` : ""}`;
    const linkHtml = pt.url
      ? `<br><a href="${pt.url}">Open place &rarr;</a>`
      : "";
    marker.bindPopup(label + linkHtml);
    if (idx === 0) marker.openPopup();
    bounds.push([pt.lat, pt.lon]);
  });

  if (bounds.length > 1) {
    map.fitBounds(bounds, { padding: [36, 36] });
  }
}

function initQrModal() {
  const openBtn = document.getElementById("openQrBtn");
  const modal = document.getElementById("qrModal");

  const qrBox = document.getElementById("qrBox");
  if (!openBtn || !modal) return;

  let rendered = false;
  openBtn.addEventListener("click", () => {
    if (["localhost", "127.0.0.1"].includes(location.hostname)) {
      modal.querySelector("p").textContent =
        "This preview runs on this computer only. To scan from a phone, open BharatLens at a network-accessible address first.";
    }
    modal.showModal();
    if (!rendered && qrBox && typeof QRCode !== "undefined") {
      qrBox.innerHTML = "";
      new QRCode(qrBox, {
        text: window.location.origin + "/login",
        width: 180,
        height: 180,
        colorDark: "#0f172a",
        colorLight: "#ffffff",
      });
      rendered = true;
    }
  });

  modal.addEventListener("click", (e) => {
    if (e.target === modal) modal.close();
  });
}

function fillDemoLogin() {
  const idInput = document.getElementById("loginIdentifier");
  const pwInput = document.getElementById("loginPassword");
  if (idInput && pwInput) {
    idInput.value = "asha@travel.local";
    pwInput.value = "travel123";
  }
}

function escapeHtml(str) {
  return String(str)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}
