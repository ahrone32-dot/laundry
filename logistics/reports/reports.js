/* =========================================================
   RHAJJ LAUNDRY SHOP
   LOGISTICS REPORTS  (deliveries made by the logged-in logistics person)
   (header + sidebar behavior lives in ../../admin/dashboard.js)
========================================================= */

document.addEventListener("DOMContentLoaded", function () {

    /* =====================================================
       ELEMENTS
    ====================================================== */

    const byId = function (id) { return document.getElementById(id); };

    const searchInput = byId("searchInput");
    const searchClear = byId("searchClear");
    const sortSelect = byId("sortSelect");
    const refreshButton = byId("refreshButton");

    const periodFilter = byId("periodFilter");
    const payFilter = byId("payFilter");
    const clearFilters = byId("clearFilters");

    const ordersBody = byId("ordersBody");
    const emptyState = byId("emptyState");
    const resultCount = byId("resultCount");

    const sumOrders = byId("sumOrders");
    const sumSales = byId("sumSales");
    const sumWeight = byId("sumWeight");
    const sumCash = byId("sumCash");
    const sumCashless = byId("sumCashless");

    const rowMenu = byId("rowMenu");
    const menuOrder = byId("menuOrder");
    const menuDate = byId("menuDate");
    const menuBody = byId("menuBody");

    const toast = byId("toast");

    const ME = window.rhajjLogistics.profile;


    /* =====================================================
       DATA
       Deliveries made by this logistics person: the paid orders
       saved by the logistics Pick up and delivery page, plus the
       sample deliveries below (made up) so the page is never empty.
       Later, load them from your database/API (same shape).

         id, date (when it was delivered and paid), customer, address,
         items [{ key, kg, price }], kg and total (sums of the items),
         paymentMode "cash" | "cashless", paymentMethod
    ====================================================== */

    const ITEM_LABELS = {
        clothes: "Assorted clothes",
        linens: "Linens and towels",
        comforter: "Comforter",
        general: "Laundry"          // old orders that only have a total
    };

    // The reports are the orders this logistics person delivered, from MongoDB.
    let orders = [];

    // who is logged in: the real account first, then the login session
    async function resolveMyName() {
        if (window.rhajjAccount && window.rhajjAccount.name) return window.rhajjAccount.name;

        let session = null;

        try {
            session = JSON.parse(sessionStorage.getItem("rhajj.session"));
        } catch (error) {
            session = null;
        }

        if (session && (session.name || session.fullname)) return session.name || session.fullname;

        if (session && session.id) {
            const response = await fetch("/users");

            if (response.ok) {
                const users = await response.json();
                const user = Array.isArray(users)
                    ? users.find(function (u) { return String(u._id) === String(session.id); })
                    : null;

                if (user) return user.fullname || user.username || "";
            }
        }

        return ME.name || "";
    }

    async function loadReportsFromDatabase() {
        try {
            const myName = String(await resolveMyName()).trim().toLowerCase();

            const response = await fetch("/orders");
            if (!response.ok) throw new Error("Could not load deliveries");

            const databaseOrders = await response.json();
            if (!Array.isArray(databaseOrders)) throw new Error("Orders API did not return an array");

            orders = databaseOrders
                .filter(function (order) {
                    return order.status === "paid" &&
                        order.payment &&
                        order.deliveredBy &&
                        String(order.deliveredBy.name || "").trim().toLowerCase() === myName;
                })
                .map(function (order) {
                    return {
                        mongoId: order._id,
                        id: order.orderNumber,
                        date: order.deliveredBy.at || order.payment.at || order.updatedAt || order.createdAt,
                        customer: order.customer || { name: "", contact: "" },
                        address: order.address || "",
                        items: Array.isArray(order.items) ? order.items : [],
                        kg: order.kg ?? 0,
                        total: order.price ?? 0,
                        discount: order.discount ?? 0,
                        paymentMode: order.payment.mode,
                        paymentMethod: order.payment.method || null
                    };
                });

            render();

        } catch (error) {
            console.error("LOGISTICS REPORTS ERROR:", error);
            showToast("Could not load deliveries: " + error.message);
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

        return "rhajj.reportFilters.v1.logistics." + who;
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
        return new Date(iso).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });
    }

    function formatTime(iso) {
        return new Date(iso).toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" });
    }

    function formatKg(kg) {
        return (Math.round(Number(kg) * 100) / 100) + " kg";
    }

    function paymentLabel(order) {
        if (order.paymentMode === "cash") return "Cash";
        return "Cashless" + (order.paymentMethod ? " (" + order.paymentMethod + ")" : "");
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

        if (period === "today") return date >= startOfToday;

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
            payFilter.value !== "all";
    }

    function getVisibleOrders() {
        const query = searchInput.value.trim().toLowerCase();

        const list = orders.filter(function (o) {
            if (!inPeriod(o.date, periodFilter.value)) return false;
            if (payFilter.value !== "all" && o.paymentMode !== payFilter.value) return false;

            if (!query) return true;

            const haystack = [
                o.id,
                o.customer.name,
                o.customer.contact,
                o.address,
                paymentLabel(o),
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
                '<button type="button" class="detail-btn" data-id="' + esc(o.id) + '" ' +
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
                        '<div><span class="order-no">#' + esc(o.id) + '</span></div>' +
                    '</td>' +

                    '<td data-label="Customer">' +
                        '<div>' +
                            '<span class="cust-name">' + esc(o.customer.name) + '</span>' +
                            '<span class="cell-sub">' + esc(o.customer.contact) + '</span>' +
                        '</div>' +
                    '</td>' +

                    '<td data-label="Address"><span class="addr-text">' + esc(o.address) + '</span></td>' +

                    '<td data-label="Weight and price">' + weightPrice + '</td>' +

                    '<td data-label="Payment"><div>' + payPill + '</div></td>' +

                    '<td data-label="Delivered">' +
                        '<div>' +
                            '<span class="cust-name">' + esc(formatDate(o.date)) + '</span>' +
                            '<span class="cell-sub">' + esc(formatTime(o.date)) + '</span>' +
                        '</div>' +
                    '</td>' +

                '</tr>'
            );

        }).join("");

        emptyState.hidden = list.length !== 0;

        resultCount.textContent =
            "Showing " + list.length + " of " + orders.length + " deliver" + (orders.length === 1 ? "y" : "ies");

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

    [sortSelect, periodFilter, payFilter].forEach(function (select) {
        select.addEventListener("change", render);
    });

    clearFilters.addEventListener("click", function () {
        searchInput.value = "";
        searchClear.hidden = true;
        periodFilter.value = "all";
        payFilter.value = "all";
        render();
    });

    refreshButton.addEventListener("click", async function () {
        refreshButton.classList.add("loading");
        refreshButton.disabled = true;

        await loadReportsFromDatabase();

        refreshButton.classList.remove("loading");
        refreshButton.disabled = false;
        showToast("Deliveries refreshed");
    });

    // orders now live in MongoDB: reload when the tab is opened again
    document.addEventListener("visibilitychange", function () {
        if (!document.hidden) loadReportsFromDatabase();
    });


    /* =====================================================
       FLOATING MENU: weight and price of each type of laundry
       Fixed positioning so the table never clips it, and it
       flips above the button near the bottom of the screen.
    ====================================================== */

    let openButton = null;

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

    function openRowMenu(button, order) {
        menuOrder.textContent = "Order #" + order.id;
        menuDate.textContent = formatDate(order.date);
        menuBody.innerHTML = detailHtml(order);

        rowMenu.hidden = false;
        placeRowMenu(button);

        openButton = button;
        button.setAttribute("aria-expanded", "true");
    }

    ordersBody.addEventListener("click", function (event) {
        const button = event.target.closest(".detail-btn");
        if (!button) return;

        // clicking the open button again closes it
        if (openButton === button) {
            closeRowMenu();
            return;
        }

        closeRowMenu();

        const order = orders.find(function (o) { return o.id === button.dataset.id; });
        if (order) openRowMenu(button, order);
    });

    // click anywhere else, scroll, resize, or Escape closes it
    document.addEventListener("click", function (event) {
        if (rowMenu.hidden) return;

        const path = event.composedPath ? event.composedPath() : [];
        const insideMenu = path.indexOf(rowMenu) !== -1;
        const onButton = path.some(function (node) {
            return node && node.classList && node.classList.contains("detail-btn");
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
