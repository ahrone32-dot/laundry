/* =========================================================
   RHAJJ LAUNDRY SHOP
   REPORTS PAGE  (order history)
   (header + sidebar behavior lives in dashboard.js,
    which must be loaded before this file)
========================================================= */

document.addEventListener("DOMContentLoaded", function () {

    /* =====================================================
       ELEMENTS
    ====================================================== */

    const searchInput = document.getElementById("searchInput");
    const searchClear = document.getElementById("searchClear");
    const sortSelect = document.getElementById("sortSelect");
    const refreshButton = document.getElementById("refreshButton");

    const periodFilter = document.getElementById("periodFilter");
    const typeFilter = document.getElementById("typeFilter");
    const payFilter = document.getElementById("payFilter");
    const clearFilters = document.getElementById("clearFilters");

    const ordersBody = document.getElementById("ordersBody");
    const emptyState = document.getElementById("emptyState");
    const resultCount = document.getElementById("resultCount");

    const sumOrders = document.getElementById("sumOrders");
    const sumSales = document.getElementById("sumSales");
    const sumWeight = document.getElementById("sumWeight");
    const sumCash = document.getElementById("sumCash");
    const sumCashless = document.getElementById("sumCashless");

    const rowMenu = document.getElementById("rowMenu");
    const menuOrder = document.getElementById("menuOrder");
    const menuDate = document.getElementById("menuDate");
    const menuBody = document.getElementById("menuBody");

    const toast = document.getElementById("toast");



    /* =====================================================
       DATA
       The history is the paid orders saved by the Order Requests
       page, plus the sample orders below (made up) so the page is
       never empty. Later, load the order history from your
       database/API and keep this same shape.

         id             order number
         date           when the order was paid (ISO)
         customerId     the client's account (CLT-...)
         customer       { name, contact }
         address        the address on the client's account. It is copied
                        into the order, so it stays correct even if the
                        client moves later. Walk-in orders keep it too.
         type           "walk-in" or "pick-up"
         items          what the client brought, only the types that were
                        filled in: [{ key, kg, price }] where key is
                        "clothes", "linens" or "comforter"
         kg             total weight in kilograms (sum of the items)
         total          total price in pesos (sum of the items). It is
                        copied into the order when it is made, so later
                        price changes never change old records
         paymentMode    "cash" or "cashless"
         paymentMethod  for cashless: "GCash" or "Bank transfer"
         acceptedBy     { role: "admin" | "staff", name }
         processedBy    { role: "admin" | "staff", name }  (marked it done)

       Dates below are made relative to today so the Period filter
       always has something to show.
    ====================================================== */

    // the types of laundry (same names as the Order Requests page)
    const ITEM_LABELS = {
        clothes: "Assorted clothes",
        linens: "Linens and towels",
        comforter: "Comforter",
        general: "Laundry"          // old orders that only have a total
    };

    // The reports are the paid orders in MongoDB (the same ones the admin sees).
    let orders = [];

    async function loadReportsFromDatabase() {
        try {
            const response = await fetch("/orders");
            if (!response.ok) throw new Error("Could not load paid orders");

            const databaseOrders = await response.json();
            if (!Array.isArray(databaseOrders)) throw new Error("Orders API did not return an array");

            orders = databaseOrders
                .filter(function (order) { return order.status === "paid" && order.payment; })
                .map(function (order) {
                    return {
                        mongoId: order._id,
                        id: order.orderNumber,
                        date: order.payment.at || order.updatedAt || order.createdAt,
                        customerId: order.customerId,
                        customer: order.customer || { name: "", contact: "" },
                        address: order.address || "",
                        type: order.type,
                        items: Array.isArray(order.items) ? order.items : [],
                        kg: order.kg ?? 0,
                        total: order.price ?? 0,
                        discount: order.discount ?? 0,
                        paymentMode: order.payment.mode,
                        paymentMethod: order.payment.method || null,
                        acceptedBy: order.acceptedBy || null,
                        processedBy: order.processedBy || null,
                        pickedUpBy: order.pickedUpBy || null,
                        deliveredBy: order.deliveredBy || null
                    };
                });

            render();

        } catch (error) {
            console.error("REPORTS ERROR:", error);
            showToast("Could not load reports: " + error.message);
        }
    }

    /* =====================================================
       KEEP THE SEARCH, SORT AND FILTERS
       They are saved in this browser (per account) every time they change,
       and put back when the page opens, so a refresh does not reset them.
    ====================================================== */

    const FILTERS_KEY = (function () {
        let who = "guest";

        try {
            const session = JSON.parse(sessionStorage.getItem("rhajj.session"));
            if (session && session.id) who = (session.role || "user") + "." + session.id;
        } catch (error) {
            // no session: the guest key is used
        }

        return "rhajj.reportFilters.v1.staff." + who;
    })();

    function saveFilters() {
        try {
            localStorage.setItem(FILTERS_KEY, JSON.stringify({
                search: searchInput.value,
                sort: sortSelect.value,
                period: periodFilter.value,
                type: typeFilter.value,
                payment: payFilter.value
            }));
        } catch (error) {
            // storage blocked or full: the filters just reset on refresh
        }
    }

    // only use a saved value if the dropdown still has that choice
    function setSelect(select, value, fallback) {
        const exists = Array.prototype.some.call(select.options, function (option) {
            return option.value === value;
        });

        select.value = exists ? value : fallback;
    }

    function restoreFilters() {
        try {
            const filters = JSON.parse(localStorage.getItem(FILTERS_KEY));
            if (!filters) return;

            searchInput.value = filters.search || "";
            searchClear.hidden = searchInput.value === "";

            setSelect(sortSelect, filters.sort, "newest");
            setSelect(periodFilter, filters.period, "all");
            setSelect(typeFilter, filters.type, "all");
            setSelect(payFilter, filters.payment, "all");
        } catch (error) {
            // damaged saved filters: start with the defaults
        }
    }



    /* =====================================================
       SIDEBAR
       Make sure Reports is the highlighted item and the
       Accounts menu stays closed on this page.
    ====================================================== */

    document.querySelectorAll("a.nav-item").forEach(function (link) {
        const target = (link.getAttribute("href") || "").split("/").pop();
        link.classList.toggle("active", target === "reports.html");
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

    const peso = new Intl.NumberFormat("en-PH", { style: "currency", currency: "PHP" });

    function money(amount) {
        return peso.format(Number(amount) || 0);
    }

    function formatDate(iso) {
        return new Date(iso).toLocaleDateString("en-US", {
            month: "short",
            day: "numeric",
            year: "numeric"
        });
    }

    function formatTime(iso) {
        return new Date(iso).toLocaleTimeString("en-US", {
            hour: "numeric",
            minute: "2-digit"
        });
    }

    function formatKg(kg) {
        return (Math.round(Number(kg) * 100) / 100) + " kg";
    }

    function paymentLabel(order) {
        if (order.paymentMode === "cash") return "Cash";
        return "Cashless" + (order.paymentMethod ? " (" + order.paymentMethod + ")" : "");
    }

    function typeLabel(order) {
        return order.type === "walk-in" ? "Walk-in" : "Pick-up";
    }

    function roleLabel(role) {
        return role === "admin" ? "Administrator" : "Staff";
    }

    function itemLabel(key) {
        return ITEM_LABELS[key] || ITEM_LABELS.general;
    }

    let toastTimer = null;

    function showToast(message) {
        toast.innerHTML = '<i class="icon-circle-check"></i><span></span>';
        toast.querySelector("span").textContent = message;
        toast.hidden = false;

        clearTimeout(toastTimer);
        toastTimer = setTimeout(function () {
            toast.hidden = true;
        }, 2600);
    }


    /* =====================================================
       FILTER + SEARCH + SORT
    ====================================================== */

    function inPeriod(iso, period) {
        if (period === "all") return true;

        const date = new Date(iso);
        const now = new Date();

        const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate());

        if (period === "today") {
            return date >= startOfToday;
        }

        if (period === "week") {
            // weeks start on Monday
            const day = (startOfToday.getDay() + 6) % 7;
            const monday = new Date(startOfToday);
            monday.setDate(monday.getDate() - day);
            return date >= monday;
        }

        if (period === "month") {
            return date.getFullYear() === now.getFullYear() && date.getMonth() === now.getMonth();
        }

        if (period === "lastMonth") {
            const last = new Date(now.getFullYear(), now.getMonth() - 1, 1);
            return date.getFullYear() === last.getFullYear() && date.getMonth() === last.getMonth();
        }

        return true;
    }

    function filtersActive() {
        return searchInput.value.trim() !== "" ||
            periodFilter.value !== "all" ||
            typeFilter.value !== "all" ||
            payFilter.value !== "all";
    }

    function getVisibleOrders() {
        const query = searchInput.value.trim().toLowerCase();

        const list = orders.filter(function (o) {
            if (!inPeriod(o.date, periodFilter.value)) return false;
            if (typeFilter.value !== "all" && o.type !== typeFilter.value) return false;
            if (payFilter.value !== "all" && o.paymentMode !== payFilter.value) return false;

            if (!query) return true;

            const haystack = [
                o.id,
                o.customer.name,
                o.customer.contact,
                o.address,
                typeLabel(o),
                paymentLabel(o),
                o.acceptedBy ? o.acceptedBy.name : "",
                o.processedBy ? o.processedBy.name : "",
                o.items.map(function (i) { return itemLabel(i.key); }).join(" "),
                formatDate(o.date),
                formatKg(o.kg),
                o.total
            ].join(" ").toLowerCase();

            return haystack.indexOf(query) !== -1;
        });

        const byText = function (a, b) {
            return a.localeCompare(b, undefined, { sensitivity: "base" });
        };

        const sorters = {
            "newest":        function (a, b) { return new Date(b.date) - new Date(a.date); },
            "oldest":        function (a, b) { return new Date(a.date) - new Date(b.date); },
            "customer-asc":  function (a, b) { return byText(a.customer.name, b.customer.name); },
            "customer-desc": function (a, b) { return byText(b.customer.name, a.customer.name); },
            "total-desc":    function (a, b) { return b.total - a.total; },
            "total-asc":     function (a, b) { return a.total - b.total; }
        };

        list.sort(sorters[sortSelect.value] || sorters.newest);

        return list;
    }


    /* =====================================================
       RENDER
    ====================================================== */

    function renderSummary(list) {
        let sales = 0, kg = 0, cash = 0, cashless = 0;

        list.forEach(function (o) {
            sales += o.total;
            kg += o.kg;
            if (o.paymentMode === "cash") cash += o.total;
            else cashless += o.total;
        });

        sumOrders.textContent = list.length;
        sumSales.textContent = money(sales);
        sumWeight.textContent = (Math.round(kg * 10) / 10) + " kg";
        sumCash.textContent = money(cash);
        sumCashless.textContent = money(cashless);
    }

    function render() {
        saveFilters();
        closeRowMenu();

        const list = getVisibleOrders();

        ordersBody.innerHTML = list.map(function (o) {

            const address = o.address
                ? '<span class="addr-text">' + esc(o.address) + '</span>'
                : '<span class="addr-text muted">No address on file</span>';

            const typePill =
                '<span class="type-pill ' + esc(o.type) + '">' +
                    '<i class="' + (o.type === "walk-in" ? "icon-store" : "icon-truck") + '"></i>' +
                    esc(typeLabel(o)) +
                '</span>';

            const payPill =
                '<span class="pay-pill ' + esc(o.paymentMode) + '">' +
                    '<i class="' + (o.paymentMode === "cash" ? "icon-banknote" : "icon-smartphone") + '"></i>' +
                    (o.paymentMode === "cash" ? "Cash" : "Cashless") +
                '</span>' +
                (o.paymentMode === "cashless" && o.paymentMethod
                    ? '<span class="cell-sub">' + esc(o.paymentMethod) + '</span>'
                    : '');

            // total weight and price together; click for each type of laundry
            const weightPrice =
                '<button type="button" class="detail-btn" data-kind="detail" data-id="' + esc(o.id) + '" ' +
                    'aria-haspopup="true" aria-expanded="false" title="See the weight and price of each type" ' +
                    'aria-label="Weight and price details for order ' + esc(o.id) + '">' +
                    '<span>' +
                        '<span class="total-text">' + esc(money(o.total)) + '</span>' +
                        '<span class="cell-sub">' + esc(formatKg(o.kg)) + '</span>' +
                    '</span>' +
                    '<i class="icon-chevron-down"></i>' +
                '</button>';

            return (
                '<tr>' +

                    '<td class="cell-order" data-label="Order">' +
                        '<div>' +
                            '<span class="order-no">#' + esc(o.id) + '</span>' +
                            '<span class="cell-sub">' + esc(formatDate(o.date)) + ' \u00b7 ' + esc(formatTime(o.date)) + '</span>' +
                        '</div>' +
                    '</td>' +

                    '<td data-label="Customer">' +
                        '<div>' +
                            '<span class="cust-name">' + esc(o.customer.name) + '</span>' +
                            '<span class="cell-sub">' + esc(o.customer.contact) + '</span>' +
                        '</div>' +
                    '</td>' +

                    '<td data-label="Address">' + address + '</td>' +

                    '<td data-label="Order type"><div>' + typePill + '</div></td>' +

                    '<td data-label="Weight and price">' + weightPrice + '</td>' +

                    '<td data-label="Payment"><div>' + payPill + '</div></td>' +

                    '<td class="col-menu" data-label="Handled by">' +
                        '<button type="button" class="icon-btn menu-btn" data-kind="who" data-id="' + esc(o.id) + '" aria-haspopup="true" aria-expanded="false" aria-label="Show who accepted and processed order ' + esc(o.id) + '" title="Accepted by and processed by">' +
                            '<i class="icon-ellipsis-vertical"></i>' +
                        '</button>' +
                    '</td>' +

                '</tr>'
            );

        }).join("");

        emptyState.hidden = list.length !== 0;

        resultCount.textContent =
            "Showing " + list.length + " of " + orders.length + " order" + (orders.length === 1 ? "" : "s");

        clearFilters.hidden = !filtersActive();

        renderSummary(list);
    }


    /* =====================================================
       TOOLBAR + FILTER EVENTS
    ====================================================== */

    searchInput.addEventListener("input", function () {
        searchClear.hidden = searchInput.value === "";
        render();
    });

    searchClear.addEventListener("click", function () {
        searchInput.value = "";
        searchClear.hidden = true;
        searchInput.focus();
        render();
    });

    [sortSelect, periodFilter, typeFilter, payFilter].forEach(function (select) {
        select.addEventListener("change", render);
    });

    clearFilters.addEventListener("click", function () {
        searchInput.value = "";
        searchClear.hidden = true;
        periodFilter.value = "all";
        typeFilter.value = "all";
        payFilter.value = "all";
        render();
    });

    refreshButton.addEventListener("click", async function () {
        refreshButton.classList.add("loading");
        refreshButton.disabled = true;

        await loadReportsFromDatabase();

        refreshButton.classList.remove("loading");
        refreshButton.disabled = false;
        showToast("Reports refreshed");
    });

    // orders now live in MongoDB: reload when the tab is opened again
    document.addEventListener("visibilitychange", function () {
        if (!document.hidden) loadReportsFromDatabase();
    });


    /* =====================================================
       FLOATING MENU  (one shared menu, two kinds)
       "detail": the weight and price of each type of laundry
       "who":    accepted by and processed by
       Fixed positioning so the table never clips it, and it
       flips above the button near the bottom of the screen.
    ====================================================== */

    let openButton = null;

    function personLine(icon, label, person) {
        return '<div class="menu-line">' +
                   '<span class="menu-icon"><i class="' + icon + '"></i></span>' +
                   '<div>' +
                       '<span>' + esc(label) + '</span>' +
                       (person && person.name
                           ? '<strong>' + esc(person.name) + '</strong><small>' + esc(roleLabel(person.role)) + '</small>'
                           : '<strong class="muted">Not recorded</strong>') +
                   '</div>' +
               '</div>';
    }

    // only the types the client brought are listed
    function detailHtml(order) {
        const lines = order.items.map(function (item) {
            return '<div class="rm-line">' +
                       '<span>' + esc(itemLabel(item.key)) + '</span>' +
                       '<em>' + (item.kg != null ? esc(formatKg(item.kg)) : '\u2014') + '</em>' +
                       '<strong>' + (item.price != null ? esc(money(item.price)) : '\u2014') + '</strong>' +
                   '</div>';
        }).join("");

        // the client's 10th transaction: the first 5 kg were free
        const discountLine = order.discount > 0
            ? '<div class="rm-line">' +
                  '<span>Free wash (first 5 kg)</span>' +
                  '<em></em>' +
                  '<strong>\u2212' + esc(money(order.discount)) + '</strong>' +
              '</div>'
            : '';

        return '<div class="rm-title">Weight and price</div>' + lines + discountLine +
               '<div class="rm-line rm-total">' +
                   '<span>Total</span>' +
                   '<em>' + esc(formatKg(order.kg)) + '</em>' +
                   '<strong>' + esc(money(order.total)) + '</strong>' +
               '</div>';
    }

    function closeRowMenu() {
        rowMenu.hidden = true;

        if (openButton) {
            openButton.setAttribute("aria-expanded", "false");
            openButton = null;
        }
    }

    function placeRowMenu(button) {
        const rect = button.getBoundingClientRect();
        const width = rowMenu.offsetWidth || 290;
        const height = rowMenu.offsetHeight || 170;
        const margin = 12;

        let left = rect.right - width;
        left = Math.max(margin, Math.min(left, window.innerWidth - width - margin));

        let top = rect.bottom + 8;
        if (top + height > window.innerHeight - margin) {
            top = Math.max(margin, rect.top - height - 8);      // flip above
        }

        rowMenu.style.left = left + "px";
        rowMenu.style.top = top + "px";
    }

    function openRowMenu(button, order, kind) {
        menuOrder.textContent = "Order #" + order.id;
        menuDate.textContent = formatDate(order.date);

        menuBody.innerHTML = kind === "detail"
            ? detailHtml(order)
            : personLine("icon-user-check", "Accepted by", order.acceptedBy) +
              personLine("icon-badge-check", "Processed by", order.processedBy);

        rowMenu.hidden = false;
        placeRowMenu(button);

        openButton = button;
        button.setAttribute("aria-expanded", "true");
    }

    ordersBody.addEventListener("click", function (event) {
        const button = event.target.closest("[data-kind]");
        if (!button) return;

        // clicking the open button again closes it
        if (openButton === button) {
            closeRowMenu();
            return;
        }

        closeRowMenu();

        const order = orders.find(function (o) { return o.id === button.dataset.id; });
        if (order) openRowMenu(button, order, button.dataset.kind);
    });

    // click anywhere else, scroll, resize, or Escape closes it
    document.addEventListener("click", function (event) {
        if (rowMenu.hidden) return;

        const path = event.composedPath ? event.composedPath() : [];
        const insideMenu = path.indexOf(rowMenu) !== -1;
        const onButton = path.some(function (node) {
            return node && node.classList && (node.classList.contains("menu-btn") || node.classList.contains("detail-btn"));
        });

        if (!insideMenu && !onButton) closeRowMenu();
    });

    window.addEventListener("scroll", closeRowMenu, true);
    window.addEventListener("resize", closeRowMenu);

    document.addEventListener("keydown", function (event) {
        if (event.key === "Escape") closeRowMenu();
    });


    /* =====================================================
       START
    ====================================================== */

    restoreFilters();
    loadReportsFromDatabase();

});
