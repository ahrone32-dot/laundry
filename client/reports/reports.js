/* =========================================================
   RHAJJ LAUNDRY SHOP
   CLIENT: REPORTS PAGE
   The client's own finished and paid orders: order number, address,
   order type, weight and price (with the breakdown), payment, and who
   handled the order. It uses the same paid orders as the admin and
   staff Reports page, but only this client's.
   Header, navigation and data come from ../shared/client-base.js.
========================================================= */

document.addEventListener("DOMContentLoaded", function () {

    const client = window.rhajjClient;
    const esc = client.esc;

    const byId = function (id) { return document.getElementById(id); };

    const ordersBody = byId("ordersBody");
    const emptyState = byId("emptyState");
    const resultCount = byId("resultCount");

    const searchInput = byId("searchInput");
    const searchClear = byId("searchClear");
    const sortSelect = byId("sortSelect");
    const periodFilter = byId("periodFilter");
    const payFilter = byId("payFilter");
    const clearFilters = byId("clearFilters");
    const refreshButton = byId("refreshButton");
    const refreshIcon = byId("refreshIcon");

    const sumOrders = byId("sumOrders");
    const sumTotal = byId("sumTotal");
    const sumWeight = byId("sumWeight");
    const sumCash = byId("sumCash");
    const sumCashless = byId("sumCashless");

    const rowMenu = byId("rowMenu");

    // The reports are this client's own paid orders in MongoDB.
    let orders = [];

    async function loadReportsFromDatabase() {
        try {
            const sessionText = sessionStorage.getItem("rhajj.session");
            const session = sessionText ? JSON.parse(sessionText) : null;

            if (!session || !session.id || session.role !== "client") {
                throw new Error("No logged-in client account was found.");
            }

            const response = await fetch("/orders");
            if (!response.ok) throw new Error("Could not load orders.");

            const databaseOrders = await response.json();
            if (!Array.isArray(databaseOrders)) throw new Error("Orders API did not return an array.");

            orders = databaseOrders
                .filter(function (order) {
                    return String(order.customerId) === String(session.id) &&
                        order.status === "paid" &&
                        order.payment;
                })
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
            console.error("CLIENT REPORTS ERROR:", error);
            client.showToast("Could not load reports: " + error.message, true);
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

        return "rhajj.reportFilters.v1.client." + who;
    })();

    function saveFilters() {
        try {
            localStorage.setItem(FILTERS_KEY, JSON.stringify({
                search: searchInput.value,
                sort: sortSelect.value,
                period: periodFilter.value,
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
            setSelect(payFilter, filters.payment, "all");
        } catch (error) {
            // damaged saved filters: start with the defaults
        }
    }

    let openButton = null;


    /* =====================================================
       LABELS
    ====================================================== */

    function typeLabel(order) {
        return order.type === "walk-in" ? "Walk-in" : "Pick-up";
    }

    function roleLabel(role) {
        if (role === "admin") return "Administrator";
        if (role === "logistics") return "Logistics";
        return "Staff";
    }

    function paymentText(order) {
        return order.paymentMode === "cash"
            ? "Cash"
            : "Cashless" + (order.paymentMethod ? " (" + order.paymentMethod + ")" : "");
    }


    /* =====================================================
       FILTER AND SORT
    ====================================================== */

    function inPeriod(iso, period) {
        if (period === "all") return true;

        const date = new Date(iso);
        const now = new Date();
        const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate());

        if (period === "today") return date >= startOfToday;

        if (period === "week") {
            // weeks start on Monday
            const monday = new Date(startOfToday);
            monday.setDate(monday.getDate() - ((startOfToday.getDay() + 6) % 7));
            return date >= monday;
        }

        if (period === "month") {
            return date.getFullYear() === now.getFullYear() && date.getMonth() === now.getMonth();
        }

        if (period === "last-month") {
            const last = new Date(now.getFullYear(), now.getMonth() - 1, 1);
            return date.getFullYear() === last.getFullYear() && date.getMonth() === last.getMonth();
        }

        return true;
    }

    function filtersActive() {
        return searchInput.value.trim() !== "" || periodFilter.value !== "all" || payFilter.value !== "all";
    }

    function getVisibleOrders() {
        const query = searchInput.value.trim().toLowerCase();

        const list = orders.filter(function (o) {
            if (!inPeriod(o.date, periodFilter.value)) return false;
            if (payFilter.value !== "all" && o.paymentMode !== payFilter.value) return false;
            if (!query) return true;

            const haystack = [
                o.id,
                o.address,
                typeLabel(o),
                paymentText(o),
                o.items.map(function (i) { return client.itemLabel(i.key); }).join(" ")
            ].join(" ").toLowerCase();

            return haystack.indexOf(query) !== -1;
        });

        const sorters = {
            "newest":     function (a, b) { return new Date(b.date) - new Date(a.date); },
            "oldest":     function (a, b) { return new Date(a.date) - new Date(b.date); },
            "total-desc": function (a, b) { return b.total - a.total; },
            "total-asc":  function (a, b) { return a.total - b.total; }
        };

        return list.sort(sorters[sortSelect.value] || sorters.newest);
    }


    /* =====================================================
       RENDER
    ====================================================== */

    function renderSummary(list) {
        let total = 0, kg = 0, cash = 0, cashless = 0;

        list.forEach(function (o) {
            total += o.total;
            kg += o.kg;
            if (o.paymentMode === "cash") cash += 1;
            else cashless += 1;
        });

        sumOrders.textContent = list.length;
        sumTotal.textContent = client.money(total);
        sumWeight.textContent = (Math.round(kg * 10) / 10) + " kg";
        sumCash.textContent = cash;
        sumCashless.textContent = cashless;
    }

    function render() {
        saveFilters();
        closeRowMenu();

        const list = getVisibleOrders();

        ordersBody.innerHTML = list.map(function (o) {

            const typePill =
                '<span class="mode-pill">' +
                    '<i class="' + (o.type === "walk-in" ? "icon-store" : "icon-truck") + '"></i>' +
                    esc(typeLabel(o)) +
                '</span>';

            const payPill =
                '<span class="pay-pill ' + esc(o.paymentMode) + '">' +
                    '<i class="' + (o.paymentMode === "cash" ? "icon-banknote" : "icon-smartphone") + '"></i>' +
                    (o.paymentMode === "cash" ? "Cash" : "Cashless") +
                '</span>' +
                (o.paymentMode === "cashless" && o.paymentMethod
                    ? '<span class="sub">' + esc(o.paymentMethod) + '</span>'
                    : '');

            // total price and weight together; tap for each type of laundry
            const weightPrice =
                '<button type="button" class="detail-btn" data-kind="detail" data-id="' + esc(o.id) + '" ' +
                    'aria-haspopup="true" aria-expanded="false" title="See the weight and price of each type" ' +
                    'aria-label="Weight and price details for order ' + esc(o.id) + '">' +
                    '<span>' +
                        '<span class="total-text">' + esc(client.money(o.total)) + '</span>' +
                        '<span class="cell-sub">' + esc(client.formatKg(o.kg)) + '</span>' +
                    '</span>' +
                    '<i class="icon-chevron-down"></i>' +
                '</button>';

            return (
                '<tr>' +
                    '<td>' +
                        '<span class="strong">' + esc(o.id) + '</span>' +
                        (o.sample ? '<span class="sample-tag">Sample</span>' : '') +
                        '<span class="sub">' + esc(client.formatDate(o.date)) + ' \u00b7 ' + esc(client.formatTime(o.date)) + '</span>' +
                    '</td>' +
                    '<td>' +
                        '<span class="strong">' + esc(o.customer.name) + '</span>' +
                        '<span class="sub">' + esc(o.customer.contact) + '</span>' +
                    '</td>' +
                    '<td><span class="addr-text">' + esc(o.address || "No address on file") + '</span></td>' +
                    '<td>' + typePill + '</td>' +
                    '<td>' + weightPrice + '</td>' +
                    '<td>' + payPill + '</td>' +
                    '<td class="right">' +
                        '<button type="button" class="icon-btn" data-kind="who" data-id="' + esc(o.id) + '" ' +
                            'aria-haspopup="true" aria-expanded="false" ' +
                            'aria-label="Show who handled order ' + esc(o.id) + '" title="Who handled this order">' +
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
        searchClear.hidden = searchInput.value === "";

        renderSummary(list);
    }


    /* =====================================================
       TOOLBAR EVENTS
    ====================================================== */

    searchInput.addEventListener("input", render);

    searchClear.addEventListener("click", function () {
        searchInput.value = "";
        render();
        searchInput.focus();
    });

    [sortSelect, periodFilter, payFilter].forEach(function (select) {
        select.addEventListener("change", render);
    });

    clearFilters.addEventListener("click", function () {
        searchInput.value = "";
        periodFilter.value = "all";
        payFilter.value = "all";
        render();
    });

    refreshButton.addEventListener("click", async function () {
        refreshIcon.classList.add("spin");

        await loadReportsFromDatabase();

        refreshIcon.classList.remove("spin");
        client.showToast("Reports refreshed");
    });

    // reload when the tab is opened again, and when the bell sees an order change
    document.addEventListener("visibilitychange", function () {
        if (!document.hidden) loadReportsFromDatabase();
    });

    document.addEventListener("rhajj-orders-changed", loadReportsFromDatabase);


    /* =====================================================
       FLOATING MENU
       One menu, moved next to the button that opened it.
       "detail" shows each type of laundry. "who" shows who handled the order.
    ====================================================== */

    function personLine(icon, label, person) {
        return '<div class="fm-row">' +
                   '<i class="' + icon + '"></i>' +
                   '<div>' +
                       esc(label) +
                       (person && person.name
                           ? '<small>' + esc(person.name) + ' \u00b7 ' + esc(roleLabel(person.role)) + '</small>'
                           : '<small class="fm-muted">Not recorded</small>') +
                   '</div>' +
               '</div>';
    }

    // only the types of laundry the client brought are listed
    function detailHtml(order) {
        const lines = order.items.map(function (item) {
            return '<div class="fm-line">' +
                       '<span>' + esc(client.itemLabel(item.key)) + '</span>' +
                       '<em>' + (item.kg != null ? esc(client.formatKg(item.kg)) : '\u2014') + '</em>' +
                       '<strong>' + (item.price != null ? esc(client.money(item.price)) : '\u2014') + '</strong>' +
                   '</div>';
        }).join("");

        // the client's 10th transaction: the first 5 kg were free
        const discountLine = order.discount > 0
            ? '<div class="fm-line">' +
                  '<span>Free wash (first 5 kg)</span>' +
                  '<em></em>' +
                  '<strong>\u2212' + esc(client.money(order.discount)) + '</strong>' +
              '</div>'
            : '';

        return '<div class="fm-title">Weight and price</div>' + lines + discountLine +
               '<div class="fm-total"><span>Total \u00b7 ' + esc(client.formatKg(order.kg)) + '</span>' +
               '<span>' + esc(client.money(order.total)) + '</span></div>';
    }

    // delivery orders also show the logistics person who picked up or delivered
    function whoHtml(order) {
        let html = '<div class="fm-title">Handled by</div>' +
            personLine("icon-user-check", "Accepted by", order.acceptedBy) +
            personLine("icon-badge-check", "Processed by", order.processedBy);

        if (order.pickedUpBy) html += personLine("icon-package-check", "Picked up by", order.pickedUpBy);
        if (order.deliveredBy) html += personLine("icon-truck", "Delivered by", order.deliveredBy);

        return html;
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
        const width = rowMenu.offsetWidth || 260;
        const height = rowMenu.offsetHeight || 170;
        const margin = 12;

        let left = rect.right - width;
        left = Math.max(margin, Math.min(left, window.innerWidth - width - margin));

        let top = rect.bottom + 8;
        if (top + height > window.innerHeight - margin) {
            top = Math.max(margin, rect.top - height - 8);      // flip above the button
        }

        rowMenu.style.left = left + "px";
        rowMenu.style.top = top + "px";
    }

    ordersBody.addEventListener("click", function (event) {
        const button = event.target.closest("[data-kind]");
        if (!button) return;

        // tapping the open button again closes it
        if (openButton === button) {
            closeRowMenu();
            return;
        }

        closeRowMenu();

        const order = orders.find(function (o) { return o.id === button.dataset.id; });
        if (!order) return;

        rowMenu.innerHTML = button.dataset.kind === "detail" ? detailHtml(order) : whoHtml(order);
        rowMenu.hidden = false;
        placeRowMenu(button);

        openButton = button;
        button.setAttribute("aria-expanded", "true");
    });

    // a tap anywhere else, a scroll, a resize or Esc closes it
    document.addEventListener("click", function (event) {
        if (rowMenu.hidden) return;

        const path = event.composedPath ? event.composedPath() : [];
        const insideMenu = path.indexOf(rowMenu) !== -1;
        const onButton = path.some(function (node) {
            return node && node.dataset && node.dataset.kind;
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
