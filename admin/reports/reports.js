/* =========================================================
   RHAJJ LAUNDRY SHOP
   REPORTS PAGE  (order history)
   (header + sidebar behavior lives in dashboard.js,
    which must be loaded before this file)
========================================================= */

document.addEventListener("DOMContentLoaded", function () {

    /* elements */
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

    const REPORT_FILTERS_KEY = "rhajj.admin.reportFilters";

    const ORDERS_KEY = "rhajj.orders.v1";   // written by the Order Requests page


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

    function daysAgo(days, hour, minute) {
        const d = new Date();
        d.setDate(d.getDate() - days);
        d.setHours(hour, minute, 0, 0);
        return d.toISOString();
    }

    // sample client accounts (same people as the Client accounts page)
    const CLIENTS = {
        "CLT-001": { name: "Elena Cabanilla",  contact: "0917 402 3381", address: "12 Rizal St., Brgy. Anonang, Caoayan, Ilocos Sur" },
        "CLT-002": { name: "Roberto Quilab",   contact: "0928 115 6672", address: "45 Mabini St., Brgy. Nansuagao, Caoayan, Ilocos Sur" },
        "CLT-003": { name: "Grace Ancheta",    contact: "0905 887 2204", address: "7 Quezon Ave., Brgy. Poblacion, Caoayan, Ilocos Sur" },
        "CLT-004": { name: "Danilo Corpuz",    contact: "0933 540 1197", address: "Purok 3, Brgy. Villamar, Caoayan, Ilocos Sur" },
        "CLT-005": { name: "Teresita Domingo", contact: "0919 663 4408", address: "88 Burgos St., Brgy. Anonang, Caoayan, Ilocos Sur" },
        "CLT-006": { name: "Francis Abad",     contact: "0916 220 7745", address: "21 Del Pilar St., Brgy. Poblacion, Caoayan, Ilocos Sur" },
        "CLT-007": { name: "Marites Gaerlan",  contact: "0947 318 9920", address: "Purok 1, Brgy. Nansuagao, Caoayan, Ilocos Sur" },
        "CLT-008": { name: "Bryan Valdez",     contact: "0926 774 5016", address: "33 Luna St., Brgy. Villamar, Caoayan, Ilocos Sur" }
    };

    function staff(name) {
        return { role: "staff", name: name };
    }

    function admin() {
        return { role: "admin", name: "Admin Name" };
    }

    // items: [[type, kg, price], ...]
    function order(id, when, clientId, type, items, paymentMode, paymentMethod, acceptedBy, processedBy) {
        const client = CLIENTS[clientId];

        const list = items.map(function (i) {
            return { key: i[0], kg: i[1], price: i[2] };
        });

        return {
            id: id,
            date: when,
            customerId: clientId,
            customer: { name: client.name, contact: client.contact },
            address: client.address,
            type: type,
            items: list,
            kg: list.reduce(function (sum, i) { return sum + i.kg; }, 0),
            total: list.reduce(function (sum, i) { return sum + i.price; }, 0),
            paymentMode: paymentMode,
            paymentMethod: paymentMethod,
            acceptedBy: acceptedBy,
            processedBy: processedBy
        };
    }

    function sampleOrders() {
        return [
            order("RJ-1018", daysAgo(0, 14, 10),  "CLT-008", "walk-in", [["clothes", 3, 150]],                                          "cash",     null,            staff("Liza Bautista"),     staff("Liza Bautista")),
            order("RJ-1017", daysAgo(0, 10, 30),  "CLT-001", "pick-up", [["clothes", 4, 200], ["linens", 1.5, 75]],                    "cashless", "GCash",         admin(),                    staff("Maria Santos")),
            order("RJ-1016", daysAgo(1, 16, 45),  "CLT-002", "pick-up", [["clothes", 6, 300]],                                         "cash",     null,            staff("Ana Reyes"),         staff("Ana Reyes")),
            order("RJ-1015", daysAgo(1, 9, 20),   "CLT-004", "walk-in", [["clothes", 2.5, 125], ["comforter", 1.5, 75]],               "cash",     null,            staff("John Dela Cruz"),    admin()),
            order("RJ-1014", daysAgo(2, 15, 5),   "CLT-003", "pick-up", [["clothes", 5, 250], ["linens", 2, 100], ["comforter", 1, 50]], "cashless", "Bank transfer", staff("Maria Santos"),      staff("Maria Santos")),
            order("RJ-1013", daysAgo(3, 11, 40),  "CLT-005", "pick-up", [["clothes", 6.5, 325]],                                       "cash",     null,            admin(),                    staff("Patrick Tolentino")),
            order("RJ-1012", daysAgo(4, 13, 15),  "CLT-007", "walk-in", [["linens", 4.5, 225]],                                        "cashless", "GCash",         staff("Liza Bautista"),     staff("Liza Bautista")),
            order("RJ-1011", daysAgo(5, 10, 0),   "CLT-006", "pick-up", [["clothes", 3.5, 175]],                                       "cash",     null,            staff("Mark Villanueva"),   staff("Mark Villanueva")),
            order("RJ-1010", daysAgo(6, 17, 30),  "CLT-008", "pick-up", [["clothes", 5, 250], ["comforter", 2, 100]],                  "cashless", "GCash",         staff("Ana Reyes"),         admin()),
            order("RJ-1009", daysAgo(8, 12, 25),  "CLT-005", "walk-in", [["clothes", 3, 150], ["linens", 2, 100]],                     "cash",     null,            staff("Maria Santos"),      staff("Maria Santos")),
            order("RJ-1008", daysAgo(10, 9, 50),  "CLT-001", "pick-up", [["clothes", 7.5, 375]],                                       "cashless", "Bank transfer", admin(),                    staff("John Dela Cruz")),
            order("RJ-1007", daysAgo(12, 14, 35), "CLT-002", "pick-up", [["clothes", 6, 300], ["linens", 1.5, 75], ["comforter", 1.5, 75]], "cash", null,          staff("Patrick Tolentino"), staff("Patrick Tolentino")),
            order("RJ-1006", daysAgo(15, 11, 5),  "CLT-003", "walk-in", [["comforter", 2.5, 125]],                                      "cash",     null,            staff("Mark Villanueva"),   staff("Mark Villanueva")),
            order("RJ-1005", daysAgo(18, 16, 15), "CLT-005", "pick-up", [["clothes", 6, 300]],                                         "cashless", "GCash",         staff("Liza Bautista"),     admin()),
            order("RJ-1004", daysAgo(22, 10, 45), "CLT-003", "pick-up", [["clothes", 4.5, 225], ["linens", 1, 50]],                    "cash",     null,            staff("Ana Reyes"),         staff("Ana Reyes")),
            order("RJ-1003", daysAgo(27, 13, 0),  "CLT-006", "walk-in", [["clothes", 4.5, 225]],                                       "cash",     null,            staff("John Dela Cruz"),    staff("John Dela Cruz")),
            order("RJ-1002", daysAgo(33, 9, 30),  "CLT-001", "pick-up", [["clothes", 5, 250]],                                         "cash",     null,            admin(),                    staff("Maria Santos")),
            order("RJ-1001", daysAgo(40, 15, 20), "CLT-006", "pick-up", [["clothes", 3, 150]],                                         "cashless", "GCash",         staff("Patrick Tolentino"), staff("Patrick Tolentino"))
        ];
    }

    // INTEGRATION POINT: paid orders from the Order Requests page.
    // Replace with an API call later.
    function loadPaidOrders() {
        try {
            const saved = JSON.parse(localStorage.getItem(ORDERS_KEY));
            if (!Array.isArray(saved)) return [];

            return saved.filter(function (o) {
                return o.status === "paid" && o.payment;
            }).map(function (o) {
                // an old order that only has a total shows as "Laundry"
                const items = Array.isArray(o.items)
                    ? o.items
                    : (o.kg != null || o.price != null ? [{ key: "general", kg: o.kg, price: o.price }] : []);

                return {
                    id: o.id,
                    date: o.payment.at,
                    customerId: o.customerId,
                    customer: o.customer,
                    address: o.address,
                    type: o.type,
                    items: items,
                    kg: o.kg || 0,
                    total: o.price || 0,
                    paymentMode: o.payment.mode,
                    paymentMethod: o.payment.method || null,
                    acceptedBy: o.acceptedBy || null,
                    processedBy: o.processedBy || null
                };
            });
        } catch (error) {
            return [];
        }
    }

    function loadOrders() {
        const paid = loadPaidOrders();
        const paidIds = paid.map(function (o) { return o.id; });

        const samples = sampleOrders().filter(function (o) {
            return paidIds.indexOf(o.id) === -1;
        });

        return paid.concat(samples);
    }

    let orders = [];

    async function loadReportsFromDatabase() {
    try {
        const response = await fetch(
            "/orders"
        );

        if (!response.ok) {
            throw new Error(
                "Could not load paid orders"
            );
        }

        const databaseOrders =
            await response.json();

        if (!Array.isArray(databaseOrders)) {
            throw new Error(
                "Orders API did not return an array"
            );
        }

        orders = databaseOrders
            .filter(function (order) {
                return (
                    order.status === "paid" &&
                    order.payment
                );
            })
            .map(function (order) {
                const items =
                    Array.isArray(order.items)
                        ? order.items
                        : [];

                return {
                    mongoId: order._id,

                    id: order.orderNumber,

                    date:
                        order.payment.at ||
                        order.updatedAt ||
                        order.createdAt,

                    customerId:
                        order.customerId,

                    customer:
                        order.customer || {
                            name: "",
                            contact: ""
                        },

                    address:
                        order.address || "",

                    type:
                        order.type,

                    items: items,

                    kg:
                        order.kg ?? 0,

                    total:
                        order.price ?? 0,

                    paymentMode:
                        order.payment.mode,

                    paymentMethod:
                        order.payment.method || null,

                    acceptedBy:
                        order.acceptedBy || null,

                    processedBy:
                        order.processedBy || null,

                    pickedUpBy:
                        order.pickedUpBy || null,

                    deliveredBy:
                        order.deliveredBy || null
                };
            });

        render();

    } catch (error) {
        console.error(
            "REPORTS ERROR:",
            error
        );

        showToast(
            "Could not load reports: " +
            error.message
        );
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

    function saveReportFilters() {
    try {
        sessionStorage.setItem(
            REPORT_FILTERS_KEY,
            JSON.stringify({
                search: searchInput.value,
                sort: sortSelect.value,
                period: periodFilter.value,
                type: typeFilter.value,
                payment: payFilter.value
            })
        );
    } catch (error) {
        console.error(
            "Could not save report filters:",
            error
        );
    }
}

function restoreReportFilters() {
    try {
        const saved =
            sessionStorage.getItem(
                REPORT_FILTERS_KEY
            );

        if (!saved) return;

        const filters =
            JSON.parse(saved);

        searchInput.value =
            filters.search || "";

        sortSelect.value =
            filters.sort || "newest";

        periodFilter.value =
            filters.period || "all";

        typeFilter.value =
            filters.type || "all";

        payFilter.value =
            filters.payment || "all";

        searchClear.hidden =
            searchInput.value === "";

    } catch (error) {
        console.error(
            "Could not restore report filters:",
            error
        );
    }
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
    searchClear.hidden =
        searchInput.value === "";

    saveReportFilters();
    render();
    });

    searchClear.addEventListener("click", function () {
    searchInput.value = "";
    searchClear.hidden = true;
    searchInput.focus();

    saveReportFilters();
    render();
    });

    [
    sortSelect,
    periodFilter,
    typeFilter,
    payFilter
].forEach(function (select) {

    select.addEventListener(
        "change",
        function () {
            saveReportFilters();
            render();
        }
    );
});

    clearFilters.addEventListener("click", function () {
    searchInput.value = "";
    searchClear.hidden = true;

    sortSelect.value = "newest";
    periodFilter.value = "all";
    typeFilter.value = "all";
    payFilter.value = "all";

    saveReportFilters();
    render();
    });

    refreshButton.addEventListener(
    "click",
    async function () {

        refreshButton.classList.add("loading");
        refreshButton.disabled = true;

        try {
            await loadReportsFromDatabase();

            showToast(
                "Reports refreshed"
            );

        } catch (error) {
            console.error(
                "REPORT REFRESH ERROR:",
                error
            );

            showToast(
                "Could not refresh reports"
            );

        } finally {
            refreshButton.classList.remove("loading");
            refreshButton.disabled = false;
        }
    }
);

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

        return '<div class="rm-title">Weight and price</div>' + lines +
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
    : personLine(
        "icon-user-check",
        "Accepted by",
        order.acceptedBy
    ) +
    personLine(
        "icon-badge-check",
        "Processed by",
        order.processedBy
    ) +
    personLine(
        "icon-truck",
        "Delivered by",
        order.deliveredBy
    );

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
    if (event.key === "Escape") {
        closeRowMenu();
    }
});

/* =====================================================
   START
===================================================== */

restoreReportFilters();
loadReportsFromDatabase();

});
