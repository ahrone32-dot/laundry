/* =========================================================
   RHAJJ LAUNDRY SHOP
   SERVICES AND PRICING PAGE
   (header + sidebar behavior lives in dashboard.js,
    which must be loaded before this file)
========================================================= */

document.addEventListener("DOMContentLoaded", function () {

    /* =====================================================
       ELEMENTS
    ====================================================== */

    const serviceGrid = document.getElementById("serviceGrid");
    const rulesList = document.getElementById("rulesList");
    const rulesEmpty = document.getElementById("rulesEmpty");
    const rulesCount = document.getElementById("rulesCount");
    const addRuleButton = document.getElementById("addRuleButton");

    // edit service modal
    const svcBackdrop = document.getElementById("svcBackdrop");
    const svcForm = document.getElementById("svcForm");
    const svcModalTitle = document.getElementById("svcModalTitle");
    const svcClose = document.getElementById("svcClose");
    const svcCancel = document.getElementById("svcCancel");
    const imagePreview = document.getElementById("imagePreview");
    const imageInput = document.getElementById("imageInput");
    const uploadButton = document.getElementById("uploadButton");
    const removeImage = document.getElementById("removeImage");
    const imageError = document.getElementById("imageError");
    const svcName = document.getElementById("svcName");
    const svcTurnaround = document.getElementById("svcTurnaround");
    const svcDescription = document.getElementById("svcDescription");
    const svcAvailable = document.getElementById("svcAvailable");
    const priceRows = document.getElementById("priceRows");
    const addPrice = document.getElementById("addPrice");
    const priceError = document.getElementById("priceError");

    // rule modal
    const ruleBackdrop = document.getElementById("ruleBackdrop");
    const ruleForm = document.getElementById("ruleForm");
    const ruleModalTitle = document.getElementById("ruleModalTitle");
    const ruleClose = document.getElementById("ruleClose");
    const ruleCancel = document.getElementById("ruleCancel");
    const ruleSubmit = document.getElementById("ruleSubmit");
    const ruleTitle = document.getElementById("ruleTitle");
    const ruleDetails = document.getElementById("ruleDetails");

    // operating hours
    const hoursList = document.getElementById("hoursList");
    const hoursStatus = document.getElementById("hoursStatus");
    const dayChips = document.getElementById("dayChips");
    const editHoursButton = document.getElementById("editHoursButton");
    const hoursBackdrop = document.getElementById("hoursBackdrop");
    const hoursForm = document.getElementById("hoursForm");
    const hoursClose = document.getElementById("hoursClose");
    const hoursCancel = document.getElementById("hoursCancel");
    const hoursRows = document.getElementById("hoursRows");
    const hoursError = document.getElementById("hoursError");
    const sameHours = document.getElementById("sameHours");

    const toast = document.getElementById("toast");


    /* =====================================================
       DATA LAYER
       Saved in the browser (localStorage) for now so the
       page works on its own. When your backend is ready,
       replace loadShop() and saveShop() with API calls
       (for example GET and PUT /api/shop).

       The clients' page can read this same shape:

         {
           version: 1,
           updatedAt: ISO date,
           services: [{
             id, name, description, turnaround, available,
             image,                 // picture as a data URL, or null
             prices: [{ id, label, price, unit, minKg }],   // minKg is optional: the least weight charged
             updatedAt
           }],
           rules: [{ id, title, details }],
           hours: [{ day, open, from, to }]   // 7 entries, Monday first, 24-hour "HH:MM"
         }

       Services marked available:false should not be orderable.
       The values below are only samples. Edit them on the page.
    ====================================================== */

    const STORAGE_KEY = "rhajj.shop.v1";
    const MAX_IMAGE_MB = 5;
    const IMAGE_MAX_WIDTH = 900;

    function defaultShop() {
        const now = new Date().toISOString();

        return {
            version: 1,
            updatedAt: now,

            hours: defaultHours(),

            services: [
                {
                    id: "wash-fold",
                    name: "Wash & Fold",
                    description: "Your clothes are washed, dried, and neatly folded, ready to wear.",
                    turnaround: "1 to 2 days",
                    available: true,
                    image: null,
                    updatedAt: now,
                    prices: [
                        { id: "wf-1", label: "Regular clothes", price: 50, unit: "per kg" },
                        { id: "wf-2", label: "Bedsheets and towels", price: 60, unit: "per kg" },
                        { id: "wf-3", label: "Comforters and blankets", price: 90, unit: "per kg" }
                    ]
                }
            ],

            rules: [
                { id: "r-1", title: "Minimum weight for Wash & Fold", details: "Orders are charged for a minimum of 3 kg." },
                { id: "r-2", title: "Pick-up and delivery", details: "Choose your preferred schedule when placing an order. Our logistics team will confirm it." },
                { id: "r-3", title: "Payment", details: "We accept Cash and GCash. Payment is collected when your laundry is delivered." },
                { id: "r-4", title: "Loyalty card", details: "Every completed laundry transaction earns 1 stamp. Collect 10 stamps for 1 free wash." },
                { id: "r-5", title: "Concerns and claims", details: "Please report any concern within 24 hours after your laundry is delivered." },
                { id: "r-6", title: "Pockets and valuables", details: "Please remove money and valuables from pockets before handing over your laundry." }
            ]
        };
    }

    function loadShop() {
        try {
            const raw = localStorage.getItem(STORAGE_KEY);
            if (raw) {
                const data = JSON.parse(raw);
                if (data && Array.isArray(data.services) && Array.isArray(data.rules)) {
                    // Dry Clean is no longer offered: remove it from data saved earlier
                    data.services = data.services.filter(function (s) { return s.id !== "dry-clean"; });

                    // data saved before operating hours existed gets the default hours
                    if (!Array.isArray(data.hours) || data.hours.length !== 7) {
                        data.hours = defaultHours();
                    }

                    return data.services.length ? data : defaultShop();
                }
            }
        } catch (error) {
            // fall through to the defaults
        }
        return defaultShop();
    }

    // keep a shared copy in MongoDB so staff and clients on other devices get the same prices
    function pushShopToServer() {
        fetch("/shop", {
            method: "PUT",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ data: shop })
        }).catch(function (error) {
            console.error("SHOP SYNC ERROR:", error);
        });
    }

    // take the shared copy when there is one (keeping the pictures saved in this browser);
    // when there is none yet, share the one saved here so the prices carry over
    async function pullShopFromServer() {
        try {
            const response = await fetch("/shop");
            if (!response.ok) return;

            const body = await response.json();
            const remote = body && body.data;

            if (!remote || !Array.isArray(remote.services) || !Array.isArray(remote.rules)) {
                if (localStorage.getItem(STORAGE_KEY)) pushShopToServer();
                return;
            }

            remote.services.forEach(function (service) {
                const mine = shop.services.find(function (s) { return s.id === service.id; });
                if (!service.image && mine && mine.image) service.image = mine.image;
            });

            if (!Array.isArray(remote.hours) || remote.hours.length !== 7) remote.hours = defaultHours();

            shop = remote;
            localStorage.setItem(STORAGE_KEY, JSON.stringify(shop));
            renderAll();

        } catch (error) {
            console.error("SHOP LOAD ERROR:", error);
        }
    }

    function saveShop() {
        try {
            localStorage.setItem(STORAGE_KEY, JSON.stringify(shop));
            pushShopToServer();
            return true;
        } catch (error) {
            return false;       // storage full or blocked
        }
    }

    const DAY_NAMES = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];

    // Monday to Sunday, 7:00 AM to 6:00 PM
    function defaultHours() {
        return DAY_NAMES.map(function (day) {
            return { day: day, open: true, from: "07:00", to: "18:00" };
        });
    }

    let shop = loadShop();


    /* =====================================================
       SIDEBAR
       Make sure Services and Pricing is the highlighted item
       and the Accounts menu stays closed on this page.
    ====================================================== */

    document.querySelectorAll("a.nav-item").forEach(function (link) {
        const target = (link.getAttribute("href") || "").split("/").pop();
        link.classList.toggle("active", target === "services.html");
    });


    /* =====================================================
       HELPERS
    ====================================================== */

    function esc(value) {
        return String(value == null ? "" : value)
            .replace(/&/g, "&amp;")
            .replace(/</g, "&lt;")
            .replace(/>/g, "&gt;")
            .replace(/"/g, "&quot;")
            .replace(/'/g, "&#39;");
    }

    function uid(prefix) {
        return prefix + "-" + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
    }

    function formatPrice(amount) {
        return new Intl.NumberFormat("en-PH", {
            style: "currency",
            currency: "PHP"
        }).format(Number(amount) || 0);
    }

    function formatDate(iso) {
        return new Date(iso).toLocaleDateString("en-US", {
            month: "short",
            day: "numeric",
            year: "numeric"
        });
    }

    // only accept pictures we created ourselves (data URLs)
    function isSafeImage(src) {
        return typeof src === "string" && /^data:image\/(jpeg|png|webp);base64,/.test(src);
    }

    const WASH_SVG =
        '<svg viewBox="0 0 24 24" fill="none" aria-hidden="true">' +
            '<rect x="4" y="3" width="16" height="18" rx="3" stroke="currentColor" stroke-width="1.6"/>' +
            '<circle cx="12" cy="13" r="4" stroke="currentColor" stroke-width="1.6"/>' +
            '<path d="M8 7h.01M11 7h.01M15 7h2" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/>' +
            '<path d="M10 13c.6-1 1.6-1.4 2.6-1" stroke="currentColor" stroke-width="1.3" stroke-linecap="round"/>' +
        '</svg>';

    function placeholderHtml(service, label) {
        return '<div class="svc-placeholder wash">' +
                   WASH_SVG +
                   (label ? '<span>' + esc(label) + '</span>' : '') +
               '</div>';
    }

    let toastTimer = null;

    function showToast(message, isError) {
        toast.className = "toast" + (isError ? " error" : "");
        toast.innerHTML = (isError ? '<i class="icon-triangle-alert"></i>' : '<i class="icon-circle-check"></i>') + '<span></span>';
        toast.querySelector("span").textContent = message;
        toast.hidden = false;

        clearTimeout(toastTimer);
        toastTimer = setTimeout(function () {
            toast.hidden = true;
        }, isError ? 4200 : 2600);
    }

    // Try to save; if the browser refuses (storage full), undo the change
    function commit(applyChange, successMessage) {
        const backup = JSON.stringify(shop);

        applyChange();
        shop.updatedAt = new Date().toISOString();

        if (!saveShop()) {
            shop = JSON.parse(backup);
            renderAll();
            showToast("Could not save. The browser storage may be full. Try a smaller picture.", true);
            return false;
        }

        renderAll();
        if (successMessage) showToast(successMessage);
        return true;
    }


    /* =====================================================
       RENDER: SERVICES
    ====================================================== */

    function renderServices() {
        serviceGrid.classList.toggle("single", shop.services.length === 1);

        serviceGrid.innerHTML = shop.services.map(function (s) {

            const media = isSafeImage(s.image)
                ? '<img src="' + s.image + '" alt="' + esc(s.name) + '">'
                : placeholderHtml(s, "No picture yet");

            const prices = s.prices.map(function (p) {
                return '<li>' +
                           '<span class="pl-label">' + esc(p.label) + '</span>' +
                           '<span class="pl-price">' + esc(formatPrice(p.price)) + '</span>' +
                           '<span class="pl-unit">' + esc(p.unit) + (p.minKg ? ' \u00b7 min. ' + esc(p.minKg) + ' kg' : '') + '</span>' +
                       '</li>';
            }).join("");

            return (
                '<article class="svc-card ' + (s.available ? "" : "is-unavailable") + '">' +

                    '<div class="svc-media">' +
                        media +
                        '<span class="pill ' + (s.available ? "available" : "unavailable") + '">' +
                            (s.available ? "Available" : "Unavailable") +
                        '</span>' +
                    '</div>' +

                    '<div class="svc-body">' +

                        '<div class="svc-head">' +
                            '<h4>' + esc(s.name) + '</h4>' +
                            (s.turnaround ? '<span class="svc-turn"><i class="icon-clock"></i>' + esc(s.turnaround) + '</span>' : '') +
                        '</div>' +

                        '<p class="svc-desc">' + esc(s.description) + '</p>' +

                        '<ul class="price-list">' + prices + '</ul>' +

                        '<div class="svc-foot">' +
                            '<span class="svc-updated">Updated ' + esc(formatDate(s.updatedAt)) + '</span>' +
                            '<div class="svc-actions">' +
                                '<button type="button" class="btn btn-ghost btn-sm" data-action="toggle" data-id="' + esc(s.id) + '">' +
                                    '<i class="' + (s.available ? "icon-eye-off" : "icon-eye") + '"></i>' +
                                    '<span>' + (s.available ? "Mark unavailable" : "Mark available") + '</span>' +
                                '</button>' +
                                '<button type="button" class="btn btn-primary btn-sm" data-action="edit" data-id="' + esc(s.id) + '">' +
                                    '<i class="icon-pencil"></i><span>Edit</span>' +
                                '</button>' +
                            '</div>' +
                        '</div>' +

                    '</div>' +

                '</article>'
            );
        }).join("");
    }

    serviceGrid.addEventListener("click", function (event) {
        const button = event.target.closest("button[data-action]");
        if (!button) return;

        const service = shop.services.find(function (s) { return s.id === button.dataset.id; });
        if (!service) return;

        if (button.dataset.action === "edit") {
            openServiceModal(service);
        }

        if (button.dataset.action === "toggle") {
            const makeAvailable = !service.available;

            commit(function () {
                const target = shop.services.find(function (s) { return s.id === service.id; });
                target.available = makeAvailable;
                target.updatedAt = new Date().toISOString();
            }, service.name + " is now " + (makeAvailable ? "available" : "unavailable") + " to clients");
        }
    });


    /* =====================================================
       RENDER: RULES
    ====================================================== */

    function renderRules() {
        rulesCount.textContent = shop.rules.length;
        rulesEmpty.hidden = shop.rules.length !== 0;

        rulesList.innerHTML = shop.rules.map(function (rule, index) {
            const last = shop.rules.length - 1;

            return (
                '<li class="rule">' +

                    '<span class="rule-no">' + (index + 1) + '</span>' +

                    '<div class="rule-text">' +
                        '<strong>' + esc(rule.title) + '</strong>' +
                        (rule.details ? '<p>' + esc(rule.details) + '</p>' : '') +
                    '</div>' +

                    '<div class="rule-actions">' +
                        '<button type="button" class="icon-btn" data-action="up" data-id="' + esc(rule.id) + '" aria-label="Move rule up" title="Move up"' + (index === 0 ? " disabled" : "") + '><i class="icon-chevron-up"></i></button>' +
                        '<button type="button" class="icon-btn" data-action="down" data-id="' + esc(rule.id) + '" aria-label="Move rule down" title="Move down"' + (index === last ? " disabled" : "") + '><i class="icon-chevron-down"></i></button>' +
                        '<button type="button" class="icon-btn" data-action="edit" data-id="' + esc(rule.id) + '" aria-label="Edit rule" title="Edit"><i class="icon-pencil"></i></button>' +
                        '<button type="button" class="icon-btn danger" data-action="delete" data-id="' + esc(rule.id) + '" aria-label="Delete rule" title="Delete"><i class="icon-trash-2"></i></button>' +
                    '</div>' +

                '</li>'
            );
        }).join("");
    }

    rulesList.addEventListener("click", function (event) {
        const button = event.target.closest("button[data-action]");
        if (!button || button.disabled) return;

        const index = shop.rules.findIndex(function (r) { return r.id === button.dataset.id; });
        if (index === -1) return;

        const action = button.dataset.action;

        if (action === "edit") {
            openRuleModal(shop.rules[index]);
        }

        if (action === "up" || action === "down") {
            const swapWith = action === "up" ? index - 1 : index + 1;
            if (swapWith < 0 || swapWith >= shop.rules.length) return;

            commit(function () {
                const temp = shop.rules[index];
                shop.rules[index] = shop.rules[swapWith];
                shop.rules[swapWith] = temp;
            });
        }

        if (action === "delete") {
            const rule = shop.rules[index];

            if (window.confirm("Delete this rule?\n\n" + rule.title + "\n\nClients will no longer see it.")) {
                commit(function () {
                    shop.rules.splice(index, 1);
                }, "Rule deleted");
            }
        }
    });

    function renderAll() {
        renderServices();
        renderHours();
        renderRules();
    }


    /* =====================================================
       MODAL HELPERS
    ====================================================== */

    function openBackdrop(backdrop) {
        backdrop.hidden = false;
        document.body.style.overflow = "hidden";
    }

    function closeBackdrop(backdrop) {
        backdrop.hidden = true;
        document.body.style.overflow = "";
    }

    function setFieldError(inputId, message) {
        const input = document.getElementById(inputId);
        input.closest(".field").classList.add("invalid");
        document.getElementById(inputId + "Error").textContent = message;
    }

    function clearFieldErrors(ids) {
        ids.forEach(function (id) {
            document.getElementById(id).closest(".field").classList.remove("invalid");
            document.getElementById(id + "Error").textContent = "";
        });
    }

    [svcBackdrop, hoursBackdrop, ruleBackdrop].forEach(function (backdrop) {
        // click the dark area outside the card to close
        backdrop.addEventListener("mousedown", function (event) {
            if (event.target === backdrop) closeBackdrop(backdrop);
        });
    });

    document.addEventListener("keydown", function (event) {
        if (event.key !== "Escape") return;

        if (!ruleBackdrop.hidden) closeBackdrop(ruleBackdrop);
        else if (!hoursBackdrop.hidden) closeBackdrop(hoursBackdrop);
        else if (!svcBackdrop.hidden) closeBackdrop(svcBackdrop);
    });


    /* =====================================================
       EDIT SERVICE MODAL
    ====================================================== */

    const svcFieldIds = ["svcName", "svcTurnaround", "svcDescription"];

    let editingServiceId = null;
    let draftImage = null;          // picture chosen in the open modal

    function renderImagePreview() {
        const service = shop.services.find(function (s) { return s.id === editingServiceId; });

        if (isSafeImage(draftImage)) {
            imagePreview.innerHTML = '<img src="' + draftImage + '" alt="Service picture preview">';
        } else {
            imagePreview.innerHTML = placeholderHtml(service || { id: "wash-fold" }, "");
        }

        removeImage.disabled = !isSafeImage(draftImage);
        removeImage.style.opacity = removeImage.disabled ? "0.5" : "";
    }

    function addPriceRow(item) {
        const row = document.createElement("div");
        row.className = "price-row";
        row.dataset.id = item && item.id ? item.id : uid("p");

        row.innerHTML =
            '<input type="text" class="pr-label" maxlength="50" placeholder="e.g. Regular clothes" aria-label="Item or load" autocomplete="off">' +
            '<div class="pr-money"><span>\u20b1</span><input type="text" class="pr-price" inputmode="decimal" placeholder="0.00" aria-label="Price" autocomplete="off"></div>' +
            '<input type="text" class="pr-unit" maxlength="20" placeholder="per kg" aria-label="Unit" autocomplete="off">' +
            '<input type="text" class="pr-min" inputmode="decimal" maxlength="6" placeholder="none" aria-label="Minimum kg charged" title="Least weight charged, in kg. Leave empty for no minimum." autocomplete="off">' +
            '<button type="button" class="icon-btn danger pr-remove" aria-label="Remove this price" title="Remove"><i class="icon-trash-2"></i></button>';

        // set values through the DOM so quotes or symbols can't break the markup
        row.querySelector(".pr-label").value = item ? item.label : "";
        row.querySelector(".pr-price").value = item ? Number(item.price).toFixed(2) : "";
        row.querySelector(".pr-unit").value = item ? item.unit : "";
        row.querySelector(".pr-min").value = item && item.minKg ? String(item.minKg) : "";

        priceRows.appendChild(row);
        return row;
    }

    priceRows.addEventListener("click", function (event) {
        const remove = event.target.closest(".pr-remove");
        if (!remove) return;

        remove.closest(".price-row").remove();
        priceError.textContent = "";
    });

    priceRows.addEventListener("input", function (event) {
        const row = event.target.closest(".price-row");
        if (row) row.classList.remove("invalid");
        priceError.textContent = "";
    });

    addPrice.addEventListener("click", function () {
        const row = addPriceRow(null);
        row.querySelector(".pr-label").focus();
    });

    function openServiceModal(service) {
        editingServiceId = service.id;
        draftImage = service.image;

        clearFieldErrors(svcFieldIds);
        priceError.textContent = "";
        imageError.textContent = "";

        svcModalTitle.textContent = "Edit " + service.name;
        svcName.value = service.name;
        svcTurnaround.value = service.turnaround || "";
        svcDescription.value = service.description || "";
        svcAvailable.checked = !!service.available;

        priceRows.innerHTML = "";
        service.prices.forEach(function (p) { addPriceRow(p); });
        if (service.prices.length === 0) addPriceRow(null);

        renderImagePreview();
        openBackdrop(svcBackdrop);
        svcName.focus();
    }

    function closeServiceModal() {
        closeBackdrop(svcBackdrop);
        editingServiceId = null;
        draftImage = null;
        imageInput.value = "";
    }

    svcClose.addEventListener("click", closeServiceModal);
    svcCancel.addEventListener("click", closeServiceModal);

    svcFieldIds.forEach(function (id) {
        document.getElementById(id).addEventListener("input", function () {
            this.closest(".field").classList.remove("invalid");
            document.getElementById(id + "Error").textContent = "";
        });
    });


    /* ---------- picture upload ---------- */

    // Check the file, shrink it, and return it as a small JPEG data URL
    function processImage(file) {
        return new Promise(function (resolve, reject) {
            if (!/^image\/(jpeg|png|webp)$/.test(file.type)) {
                reject(new Error("Please use a JPG, PNG or WebP picture."));
                return;
            }

            if (file.size > MAX_IMAGE_MB * 1024 * 1024) {
                reject(new Error("That picture is larger than " + MAX_IMAGE_MB + " MB."));
                return;
            }

            const reader = new FileReader();

            reader.onerror = function () {
                reject(new Error("The picture could not be read."));
            };

            reader.onload = function () {
                const img = new Image();

                img.onerror = function () {
                    reject(new Error("That file is not a readable picture."));
                };

                img.onload = function () {
                    const scale = Math.min(1, IMAGE_MAX_WIDTH / img.width);
                    const canvas = document.createElement("canvas");

                    canvas.width = Math.round(img.width * scale);
                    canvas.height = Math.round(img.height * scale);

                    const ctx = canvas.getContext("2d");
                    ctx.fillStyle = "#ffffff";                 // flatten transparent PNGs
                    ctx.fillRect(0, 0, canvas.width, canvas.height);
                    ctx.drawImage(img, 0, 0, canvas.width, canvas.height);

                    resolve(canvas.toDataURL("image/jpeg", 0.82));
                };

                img.src = reader.result;
            };

            reader.readAsDataURL(file);
        });
    }

    function handleImageFile(file) {
        if (!file) return;

        imageError.textContent = "";

        processImage(file).then(function (dataUrl) {
            draftImage = dataUrl;
            renderImagePreview();
        }).catch(function (error) {
            imageError.textContent = error.message;
        });
    }

    uploadButton.addEventListener("click", function () {
        imageInput.click();
    });

    imageInput.addEventListener("change", function () {
        handleImageFile(imageInput.files[0]);
        imageInput.value = "";      // lets the same file be chosen again
    });

    removeImage.addEventListener("click", function () {
        draftImage = null;
        imageError.textContent = "";
        renderImagePreview();
    });

    // drag a picture onto the preview
    ["dragenter", "dragover"].forEach(function (name) {
        imagePreview.addEventListener(name, function (event) {
            event.preventDefault();
            imagePreview.classList.add("dragging");
        });
    });

    ["dragleave", "drop"].forEach(function (name) {
        imagePreview.addEventListener(name, function (event) {
            event.preventDefault();
            imagePreview.classList.remove("dragging");
        });
    });

    imagePreview.addEventListener("drop", function (event) {
        handleImageFile(event.dataTransfer.files[0]);
    });


    /* ---------- validate + save the service ---------- */

    function readPriceRows() {
        const rows = Array.prototype.slice.call(priceRows.querySelectorAll(".price-row"));
        let ok = true;

        const prices = rows.map(function (row) {
            const label = row.querySelector(".pr-label").value.trim();
            const rawPrice = row.querySelector(".pr-price").value.replace(/[\u20b1,\s]/g, "");
            const unit = row.querySelector(".pr-unit").value.trim();

            const rawMin = row.querySelector(".pr-min").value.replace(/[\s]/g, "");
            const minOk = rawMin === "" || (/^\d{1,4}(\.\d{1,2})?$/.test(rawMin) && Number(rawMin) > 0);

            const price = Number(rawPrice);
            const valid = label !== "" && unit !== "" && minOk &&
                          /^\d{1,6}(\.\d{1,2})?$/.test(rawPrice) && price > 0;

            row.classList.toggle("invalid", !valid);
            if (!valid) ok = false;

            const item = { id: row.dataset.id, label: label, price: price, unit: unit };
            if (rawMin !== "" && minOk) item.minKg = Number(rawMin);

            return item;
        });

        return { ok: ok, prices: prices };
    }

    svcForm.addEventListener("submit", function (event) {
        event.preventDefault();

        clearFieldErrors(svcFieldIds);
        priceError.textContent = "";

        let valid = true;
        let focusId = null;

        function fail(id, message) {
            setFieldError(id, message);
            valid = false;
            if (!focusId) focusId = id;
        }

        const name = svcName.value.trim();
        const description = svcDescription.value.trim();
        const turnaround = svcTurnaround.value.trim();

        if (!name) fail("svcName", "Enter the service name.");
        if (!description) fail("svcDescription", "Enter a short description for clients.");

        const result = readPriceRows();

        if (result.prices.length === 0) {
            priceError.textContent = "Add at least one price.";
            valid = false;
        } else if (!result.ok) {
            priceError.textContent = "Each price needs an item, an amount above zero (like 50 or 50.00), a unit, and a minimum kg above zero (or leave it empty).";
            valid = false;
        }

        if (!valid) {
            if (focusId) document.getElementById(focusId).focus();
            return;
        }

        const serviceId = editingServiceId;
        const picture = draftImage;
        const available = svcAvailable.checked;

        const saved = commit(function () {
            const target = shop.services.find(function (s) { return s.id === serviceId; });

            target.name = name;
            target.description = description;
            target.turnaround = turnaround;
            target.available = available;
            target.image = picture;
            target.prices = result.prices;
            target.updatedAt = new Date().toISOString();
        }, name + " updated");

        if (saved) closeServiceModal();
    });


    /* =====================================================
       OPERATING HOURS
       Times are stored as 24-hour "HH:MM" and shown as 12-hour.
       The "open now" line uses the time on this device.
    ====================================================== */

    function fmtTime(hhmm) {
        const parts = String(hhmm).split(":");
        const h = Number(parts[0]);
        const m = Number(parts[1]);
        const h12 = h % 12 === 0 ? 12 : h % 12;

        return h12 + ":" + String(m).padStart(2, "0") + " " + (h >= 12 ? "PM" : "AM");
    }

    function toMinutes(hhmm) {
        const parts = String(hhmm).split(":");
        return Number(parts[0]) * 60 + Number(parts[1]);
    }

    function hoursLabel(d) {
        return d.open ? fmtTime(d.from) + " \u2013 " + fmtTime(d.to) : "Closed";
    }

    // join neighbouring days that share the same hours:
    // Monday \u2013 Friday 7:00 AM \u2013 6:00 PM, Saturday 8:00 AM \u2013 12:00 PM, Sunday Closed
    function groupHours(hours) {
        const groups = [];

        hours.forEach(function (d, index) {
            const label = hoursLabel(d);
            const last = groups[groups.length - 1];

            if (last && last.label === label) {
                last.end = index;
            } else {
                groups.push({ start: index, end: index, label: label });
            }
        });

        return groups.map(function (g) {
            return {
                days: g.start === g.end
                    ? DAY_NAMES[g.start]
                    : DAY_NAMES[g.start] + " \u2013 " + DAY_NAMES[g.end],
                label: g.label,
                closed: g.label === "Closed"
            };
        });
    }

    // is the shop open right now, and if not, when does it open next?
    function openStatus(hours, now) {
        const index = (now.getDay() + 6) % 7;            // Monday = 0
        const minutes = now.getHours() * 60 + now.getMinutes();
        const today = hours[index];

        if (today.open && minutes >= toMinutes(today.from) && minutes < toMinutes(today.to)) {
            return { open: true, text: "Open now", detail: "Closes at " + fmtTime(today.to) };
        }

        if (today.open && minutes < toMinutes(today.from)) {
            return { open: false, text: "Closed now", detail: "Opens today at " + fmtTime(today.from) };
        }

        for (let step = 1; step <= 7; step++) {
            const next = hours[(index + step) % 7];

            if (next.open) {
                return {
                    open: false,
                    text: "Closed now",
                    detail: "Opens " + (step === 1 ? "tomorrow" : next.day) + " at " + fmtTime(next.from)
                };
            }
        }

        return { open: false, text: "Closed", detail: "No open days are set" };
    }

    function updateHoursStatus() {
        const status = openStatus(shop.hours, new Date());

        hoursStatus.className = "hours-status " + (status.open ? "open" : "closed");
        hoursStatus.innerHTML =
            '<span class="dot"></span>' +
            '<strong>' + esc(status.text) + '</strong>' +
            '<em>' + esc(status.detail) + '</em>';
    }

    function renderHours() {
        hoursList.innerHTML = groupHours(shop.hours).map(function (g) {
            return '<li class="hours-group' + (g.closed ? " is-closed" : "") + '">' +
                       '<span class="hg-days">' + esc(g.days) + '</span>' +
                       '<strong class="hg-time">' + esc(g.label) + '</strong>' +
                   '</li>';
        }).join("");

        const todayIndex = (new Date().getDay() + 6) % 7;

        dayChips.innerHTML = shop.hours.map(function (d, index) {
            return '<span class="day-chip' + (d.open ? "" : " off") + (index === todayIndex ? " today" : "") + '"' +
                       ' title="' + esc(d.day + ": " + hoursLabel(d)) + '"' +
                       ' aria-label="' + esc(d.day + ": " + hoursLabel(d)) + '">' +
                       esc(d.day.charAt(0)) +
                   '</span>';
        }).join("");

        updateHoursStatus();
    }


    /* ---------- edit hours ---------- */

    let hoursDraft = [];

    function renderHoursRows() {
        hoursRows.innerHTML = hoursDraft.map(function (d, index) {
            return (
                '<div class="hours-row' + (d.open ? "" : " closed") + '" data-index="' + index + '">' +
                    '<span class="hr-day">' + esc(d.day) + '</span>' +
                    '<label class="hr-open">' +
                        '<input type="checkbox" class="switch" data-field="open"' + (d.open ? " checked" : "") + ' aria-label="' + esc(d.day) + ' is open">' +
                        '<span>' + (d.open ? "Open" : "Closed") + '</span>' +
                    '</label>' +
                    '<input type="time" class="hr-time" data-field="from" value="' + esc(d.from) + '"' + (d.open ? "" : " disabled") + ' aria-label="' + esc(d.day) + ' opens at">' +
                    '<span class="hr-to">to</span>' +
                    '<input type="time" class="hr-time" data-field="to" value="' + esc(d.to) + '"' + (d.open ? "" : " disabled") + ' aria-label="' + esc(d.day) + ' closes at">' +
                '</div>'
            );
        }).join("");
    }

    function onHoursEdit(event) {
        const target = event.target;
        const row = target.closest ? target.closest(".hours-row") : null;
        if (!row) return;

        const index = Number(row.dataset.index);
        const field = target.dataset ? target.dataset.field : null;
        if (!hoursDraft[index] || !field) return;

        if (field === "open") {
            if (event.type !== "change") return;

            hoursDraft[index].open = !!target.checked;
            renderHoursRows();

            // keep keyboard focus on the switch that was just used
            const again = hoursRows.querySelector('.hours-row[data-index="' + index + '"] .switch');
            if (again) again.focus();
        } else {
            hoursDraft[index][field] = target.value;
        }

        hoursError.textContent = "";
    }

    hoursRows.addEventListener("change", onHoursEdit);
    hoursRows.addEventListener("input", onHoursEdit);

    sameHours.addEventListener("click", function () {
        const monday = hoursDraft[0];

        hoursDraft.forEach(function (d) {
            d.open = monday.open;
            d.from = monday.from;
            d.to = monday.to;
        });

        renderHoursRows();
        hoursError.textContent = "";
    });

    function openHoursModal() {
        hoursDraft = JSON.parse(JSON.stringify(shop.hours));
        hoursError.textContent = "";

        renderHoursRows();
        openBackdrop(hoursBackdrop);
    }

    function closeHoursModal() {
        closeBackdrop(hoursBackdrop);
        hoursDraft = [];
    }

    editHoursButton.addEventListener("click", openHoursModal);
    hoursClose.addEventListener("click", closeHoursModal);
    hoursCancel.addEventListener("click", closeHoursModal);

    hoursForm.addEventListener("submit", function (event) {
        event.preventDefault();

        const bad = hoursDraft.filter(function (d) {
            return d.open && (!d.from || !d.to || toMinutes(d.from) >= toMinutes(d.to));
        });

        if (bad.length) {
            hoursError.textContent =
                "Check " + bad.map(function (d) { return d.day; }).join(", ") +
                ": the closing time must be later than the opening time.";
            return;
        }

        if (!hoursDraft.some(function (d) { return d.open; })) {
            hoursError.textContent = "At least one day must be open. To stop new orders, mark the service unavailable instead.";
            return;
        }

        const newHours = JSON.parse(JSON.stringify(hoursDraft));

        const saved = commit(function () {
            shop.hours = newHours;
        }, "Operating hours updated");

        if (saved) closeHoursModal();
    });

    // keep the "open now" line fresh
    setInterval(updateHoursStatus, 60000);


    /* =====================================================
       RULE MODAL  (add / edit)
    ====================================================== */

    const ruleFieldIds = ["ruleTitle", "ruleDetails"];
    let editingRuleId = null;

    function openRuleModal(rule) {
        editingRuleId = rule ? rule.id : null;

        clearFieldErrors(ruleFieldIds);

        ruleModalTitle.textContent = rule ? "Edit rule" : "Add rule";
        ruleSubmit.textContent = rule ? "Save changes" : "Add rule";

        ruleTitle.value = rule ? rule.title : "";
        ruleDetails.value = rule ? (rule.details || "") : "";

        openBackdrop(ruleBackdrop);
        ruleTitle.focus();
    }

    function closeRuleModal() {
        closeBackdrop(ruleBackdrop);
        editingRuleId = null;
    }

    addRuleButton.addEventListener("click", function () {
        openRuleModal(null);
    });

    ruleClose.addEventListener("click", closeRuleModal);
    ruleCancel.addEventListener("click", closeRuleModal);

    ruleFieldIds.forEach(function (id) {
        document.getElementById(id).addEventListener("input", function () {
            this.closest(".field").classList.remove("invalid");
            document.getElementById(id + "Error").textContent = "";
        });
    });

    ruleForm.addEventListener("submit", function (event) {
        event.preventDefault();

        clearFieldErrors(ruleFieldIds);

        const title = ruleTitle.value.trim();
        const details = ruleDetails.value.trim();

        if (!title) {
            setFieldError("ruleTitle", "Enter a title for the rule.");
            ruleTitle.focus();
            return;
        }

        const ruleId = editingRuleId;

        const saved = commit(function () {
            if (ruleId) {
                const target = shop.rules.find(function (r) { return r.id === ruleId; });
                target.title = title;
                target.details = details;
            } else {
                shop.rules.push({ id: uid("r"), title: title, details: details });
            }
        }, ruleId ? "Rule updated" : "Rule added");

        if (saved) closeRuleModal();
    });


    /* =====================================================
       START
    ====================================================== */

    renderAll();
    pullShopFromServer();

});
