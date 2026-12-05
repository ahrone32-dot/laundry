/* =========================================================
   RHAJJ LAUNDRY SHOP
   LOGISTICS: PICK UP AND DELIVERY
   1. Pick-up requests: accepted online orders to collect from the client.
      "Picked up" moves the order to the last line, so pending ones stay on top.
   2. Ready for delivery: finished laundry that is set to be delivered.
      "Pay" records the payment collected and marks it delivered.
   Header + sidebar behavior lives in dashboard.js.
========================================================= */

document.addEventListener("DOMContentLoaded", function () {

    /* =====================================================
       ELEMENTS
    ====================================================== */

    const byId = function (id) { return document.getElementById(id); };

    const searchInput = byId("searchInput");
    const searchClear = byId("searchClear");
    const refreshButton = byId("refreshButton");

    const tables = {
        pk: {
            body: byId("pkBody"), empty: byId("pkEmpty"), emptyTitle: byId("pkEmptyTitle"),
            emptyText: byId("pkEmptyText"), meta: byId("pkMeta"), count: byId("pkCount"),
            plural: "pick-ups",
            none: ["No pick-ups to collect", "Requests that staff accept appear here."]
        },
        dv: {
            body: byId("dvBody"), empty: byId("dvEmpty"), emptyTitle: byId("dvEmptyTitle"),
            emptyText: byId("dvEmptyText"), meta: byId("dvMeta"), count: byId("dvCount"),
            plural: "deliveries",
            none: ["Nothing to deliver yet", "Finished laundry that is set for delivery appears here."]
        }
    };

    const rowMenu = byId("rowMenu");

    const payBackdrop = byId("payBackdrop");
    const payClose = byId("payClose");
    const payCancel = byId("payCancel");
    const paySubtitle = byId("paySubtitle");
    const payAmount = byId("payAmount");
    const payForm = byId("payForm");
    const payCash = byId("payCash");
    const payCashless = byId("payCashless");
    const methodField = byId("methodField");
    const methodBank = byId("methodBank");

    const toast = byId("toast");


    /* =====================================================
       SETTINGS
    ====================================================== */

    const ORDERS_KEY = "rhajj.orders.v1";    // written by the Order Requests page
    const CLIENTS_KEY = "rhajj.clients.v1";  // written by the Client accounts page

    // The logged-in logistics person (see ../shared/logistics-profile.js)
    // The logged-in logistics person: the name shown in the header menu
    // The name comes from the real account (window.rhajjAccount, loaded from MongoDB by
    // the shared dashboard.js), then from the login session. The header text is
    // only the last fallback, because the page HTML still holds a sample name.
    const ME = {
        role: "logistics",
        get name() {
            let sessionName = "";

            try {
                const text = sessionStorage.getItem("rhajj.session");
                const session = text ? JSON.parse(text) : null;
                sessionName = session ? (session.name || session.fullname || "") : "";
            } catch (error) {
                sessionName = "";
            }

            return (window.rhajjAccount && window.rhajjAccount.name) ||
                sessionName ||
                document.querySelector(".profile-head strong").textContent.trim();
        }
    };

    // the types of laundry (same names as the Order Requests page)
    const ITEM_LABELS = {
        clothes: "Assorted clothes",
        linens: "Linens and towels",
        comforter: "Comforter",
        general: "Laundry"          // old orders that only have a total
    };


    /* =====================================================
       DATA
       The orders are shared with the staff and admin pages.
       Order fields used here:
         status "processing" | "ready" | "paid", type "pick-up" | "walk-in",
         returnMode "pick-up" | "delivery", items [{ key, kg, price }],
         kg, price (totals), address, lat, lng, pickupAt, customer,
         acceptedBy, processedBy, pickedUpBy, deliveredBy, payment
    ====================================================== */

    // INTEGRATION POINT: orders. Replace both functions with API calls later.
    let orders = [];

    async function loadOrdersFromDatabase() {
    try {

        const response = await fetch(
            "/orders"
        );

        if (!response.ok) {
            throw new Error(
                "Could not load orders"
            );
        }

        const databaseOrders =
            await response.json();

        if (!Array.isArray(databaseOrders)) {
            throw new Error(
                "Orders API did not return an array"
            );
        }

        orders = databaseOrders.map(function (order) {

            return {
                mongoId: order._id,

                id: order.orderNumber,

                status: order.status,

                type: order.type,

                customerId:
                    order.customerId,

                customer:
                    order.customer,

                address:
                    order.address || "",

                lat:
                    order.latitude ?? null,

                lng:
                    order.longitude ?? null,

                pickupAt:
                    order.pickupAt || null,

                createdAt:
                    order.createdAt,

                returnMode:
                    order.returnMode || "pick-up",

                items:
                    order.items || [],

                kg:
                    order.kg ?? null,

                price:
                    order.price ?? null,

                acceptedBy:
                    order.acceptedBy || null,

                processedBy:
                    order.processedBy || null,

                pickedUpBy:
                    order.pickedUpBy || null,

                deliveredBy:
                    order.deliveredBy || null,

                payment:
                    order.payment || null
            };
        });

        console.log(
            "LOGISTICS ORDERS:",
            orders
        );

        render();

    } catch (error) {

        console.error(
            "Could not load logistics orders:",
            error
        );

        showToast(
            "Could not load orders: " +
            error.message,
            true
        );
    }
}

    function findOrder(id) {
    return orders.find(function (order) {
        return order.id === id;
    }) || null;
}

    function actorNow() {
        return { role: ME.role, name: ME.name, at: new Date().toISOString() };
    }

    function findClient() {
    return null;
}

    function hasPin(record) {
        return record && record.lat != null && record.lng != null;
    }

    // The client's current pin if they have one, otherwise the pin copied into the order
    function pinFor(order) {
        const client = findClient(order.customerId);

        if (hasPin(client)) return { lat: client.lat, lng: client.lng };
        if (hasPin(order)) return { lat: order.lat, lng: order.lng };
        return null;
    }

    // What the client brought: [{ key, kg, price }], only the types that were filled in
    function itemsOf(order) {
        if (Array.isArray(order.items)) return order.items;
        if (order.kg != null || order.price != null) return [{ key: "general", kg: order.kg, price: order.price }];
        return [];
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

    function formatDateTime(iso) {
        const d = new Date(iso);
        return d.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" }) +
            " \u00b7 " + d.toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" });
    }

    function formatTime(iso) {
        return new Date(iso).toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" });
    }

    function formatKg(kg) {
        return Number(kg).toLocaleString("en-US", { maximumFractionDigits: 2 }) + " kg";
    }

    function formatMoney(amount) {
        return "\u20B1" + Number(amount).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
    }

    function roleLabel(role) {
        return role === "admin" ? "Administrator" : role === "logistics" ? "Logistics" : "Staff";
    }

    function mapsLink(lat, lng) {
        return "https://www.google.com/maps/search/?api=1&query=" + lat + "," + lng;
    }

    function addressLink(address) {
        return "https://www.google.com/maps/search/?api=1&query=" + encodeURIComponent(address);
    }

    let toastTimer = null;

    function showToast(message, isError) {
        toast.innerHTML = '<i class="' + (isError ? "icon-circle-alert" : "icon-circle-check") + '"></i><span></span>';
        toast.querySelector("span").textContent = message;
        toast.classList.toggle("error", !!isError);
        toast.hidden = false;

        clearTimeout(toastTimer);
        toastTimer = setTimeout(function () {
            toast.hidden = true;
        }, 2800);
    }

    function matches(order, query) {
        if (!query) return true;

        const haystack = [
            order.id,
            order.customer.name,
            order.customer.contact,
            order.address,
            order.acceptedBy ? order.acceptedBy.name : "",
            order.processedBy ? order.processedBy.name : ""
        ].join(" ").toLowerCase();

        return haystack.indexOf(query) !== -1;
    }


    /* =====================================================
       ROW PIECES
    ====================================================== */

    // address and a link to the client's GPS pin
    function locationCell(order) {
        const pin = pinFor(order);
        const href = pin ? mapsLink(pin.lat, pin.lng) : addressLink(order.address);

        return '<div class="loc-cell">' +
                   '<span class="addr">' + esc(order.address) + '</span>' +
                   '<a class="pin-link' + (pin ? '' : ' no-pin') + '" href="' + esc(href) + '" target="_blank" rel="noopener noreferrer" ' +
                      'title="' + (pin ? 'Open the GPS pin in Maps' : 'No GPS pin yet. Search the address in Maps') + '">' +
                       '<i class="icon-map-pin"></i><span>' + (pin ? 'View pin' : 'No GPS pin yet') + '</span>' +
                   '</a>' +
               '</div>';
    }

    function pickupRow(order) {
        const done = !!order.pickedUpBy;
        const when = order.pickupAt || order.createdAt;

        const action = done
            ? '<span class="done-tag"><i class="icon-circle-check"></i>Picked up <small>' + esc(formatTime(order.pickedUpBy.at)) + '</small></span>'
            : '<button type="button" class="btn btn-primary btn-sm" data-action="pickup" data-id="' + esc(order.id) + '">' +
                  '<i class="icon-check"></i><span>Picked up</span>' +
              '</button>';

        return '<tr' + (done ? ' class="is-done"' : '') + '>' +
                   '<td data-label="Order no."><span class="order-no">' + esc(order.id) + '</span></td>' +
                   '<td data-label="Client"><span class="cell-main">' + esc(order.customer.name) + '</span></td>' +
                   '<td data-label="Contact"><span class="phone">' + esc(order.customer.contact) + '</span></td>' +
                   '<td data-label="Location">' + locationCell(order) + '</td>' +
                   '<td data-label="Pick-up requested"><span class="cell-main">' + esc(formatDateTime(when)) + '</span></td>' +
                   '<td class="col-actions" data-label="Action"><div class="row-actions">' + action + '</div></td>' +
               '</tr>';
    }

    function deliveryRow(order) {
        return '<tr>' +
                   '<td data-label="Order no."><span class="order-no">' + esc(order.id) + '</span></td>' +
                   '<td data-label="Client">' +
                       '<span class="client-name">' +
                           '<i class="src-dot ' + (order.type === "walk-in" ? "walkin" : "online") + '" aria-hidden="true"></i>' +
                           '<span class="sr-only">' + (order.type === "walk-in" ? "Walk-in: " : "Pick-up request: ") + '</span>' +
                           esc(order.customer.name) +
                       '</span>' +
                   '</td>' +
                   '<td data-label="Contact"><span class="phone">' + esc(order.customer.contact) + '</span></td>' +
                   '<td data-label="Address">' + locationCell(order) + '</td>' +
                   '<td data-label="Weight and price">' +
                       '<button type="button" class="detail-btn" data-action="menu" data-kind="wt" data-id="' + esc(order.id) + '" ' +
                           'aria-haspopup="true" aria-expanded="false" title="See the weight and price of each type" ' +
                           'aria-label="Weight and price details for ' + esc(order.id) + '">' +
                           '<span>' +
                               '<span class="cell-main">' + (order.price != null ? esc(formatMoney(order.price)) : '\u2014') + '</span>' +
                               '<span class="cell-sub">' + (order.kg != null ? esc(formatKg(order.kg)) : '\u2014') + '</span>' +
                           '</span>' +
                           '<i class="icon-chevron-down"></i>' +
                       '</button>' +
                   '</td>' +
                   '<td data-label="Pick-up or delivery">' +
                       '<span class="mode-pill delivery"><i class="icon-truck"></i>Delivery</span>' +
                   '</td>' +
                   '<td class="col-actions" data-label="Payment">' +
                       '<div class="row-actions">' +
                           '<button type="button" class="btn btn-primary btn-sm" data-action="pay" data-id="' + esc(order.id) + '">' +
                               '<i class="icon-banknote"></i><span>Pay</span>' +
                           '</button>' +
                       '</div>' +
                   '</td>' +
                   '<td class="col-menu cell-menu-td" data-label="More">' +
                       '<div class="cell-menu">' +
                           '<button type="button" class="icon-btn" data-action="menu" data-kind="who" data-id="' + esc(order.id) + '" ' +
                               'aria-haspopup="true" aria-expanded="false" aria-label="More details for ' + esc(order.id) + '" title="More details">' +
                               '<i class="icon-ellipsis-vertical"></i>' +
                           '</button>' +
                       '</div>' +
                   '</td>' +
               '</tr>';
    }


    /* =====================================================
       RENDER
    ====================================================== */

    function paint(table, pool, list, rowHtml, countValue) {
        table.body.innerHTML = list.map(rowHtml).join("");
        table.count.textContent = countValue;

        table.empty.hidden = list.length !== 0;

        if (list.length === 0) {
            if (pool.length === 0) {
                table.emptyTitle.textContent = table.none[0];
                table.emptyText.textContent = table.none[1];
            } else {
                table.emptyTitle.textContent = "No " + table.plural + " found";
                table.emptyText.textContent = "Try a different search.";
            }
        }

        table.meta.textContent = "Showing " + list.length + " of " + pool.length + " " + table.plural;
    }

    function byTime(getTime) {
        return function (a, b) { return new Date(getTime(a)) - new Date(getTime(b)); };
    }

    function render() {

    const query =
        searchInput.value.trim().toLowerCase();

    const pickups =
        orders.filter(function (o) {
            return (
                o.status === "processing" &&
                o.type === "pick-up"
            );
        });

    const pending =
        pickups
            .filter(function (o) {
                return !o.pickedUpBy;
            })
            .sort(
                byTime(function (o) {
                    return o.pickupAt ||
                           o.createdAt;
                })
            );

    const collected =
        pickups
            .filter(function (o) {
                return o.pickedUpBy;
            })
            .sort(
                byTime(function (o) {
                    return o.pickedUpBy.at;
                })
            );

    const pickupPool =
        pending.concat(collected);

    const deliveryPool =
        orders
            .filter(function (o) {
                return (
                    o.status === "ready" &&
                    o.returnMode === "delivery"
                );
            })
            .sort(
                byTime(function (o) {
                    return o.processedBy
                        ? o.processedBy.at
                        : o.createdAt;
                })
            );

    paint(
        tables.pk,
        pickupPool,
        pickupPool.filter(function (o) {
            return matches(o, query);
        }),
        pickupRow,
        pending.length
    );

    paint(
        tables.dv,
        deliveryPool,
        deliveryPool.filter(function (o) {
            return matches(o, query);
        }),
        deliveryRow,
        deliveryPool.length
    );

    closeMenu();
}


    /* =====================================================
       SEARCH / REFRESH EVENTS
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

    refreshButton.addEventListener(
    "click",
    async function () {

        refreshButton.classList.add("loading");
        refreshButton.disabled = true;

        try {
            await loadOrdersFromDatabase();

            showToast(
                "Orders refreshed"
            );

        } catch (error) {
            console.error(error);

            showToast(
                "Could not refresh orders",
                true
            );

        } finally {
            refreshButton.classList.remove("loading");
            refreshButton.disabled = false;
        }
    }
);

    /* =====================================================
       FLOATING DETAILS MENU
       "wt":  the weight and price of each type of laundry
       "who": accepted by and processed by
    ====================================================== */

    let menuOpener = null;

    function menuItem(icon, label, value, sub) {
        return '<div class="rm-item">' +
                   '<i class="' + icon + '"></i>' +
                   '<div>' +
                       '<span>' + esc(label) + '</span>' +
                       '<strong>' + esc(value) + '</strong>' +
                       (sub ? '<em>' + esc(sub) + '</em>' : '') +
                   '</div>' +
               '</div>';
    }

    function actorItem(icon, label, actor) {
        if (!actor) return menuItem(icon, label, "Not recorded", "");
        return menuItem(icon, label, actor.name, roleLabel(actor.role) + " \u00b7 " + formatDateTime(actor.at));
    }

    // only the types the client brought are listed
    function weightsHtml(order) {
        const lines = itemsOf(order).map(function (item) {
            return '<div class="rm-line">' +
                       '<span>' + esc(ITEM_LABELS[item.key] || ITEM_LABELS.general) + '</span>' +
                       '<em>' + (item.kg != null ? esc(formatKg(item.kg)) : '\u2014') + '</em>' +
                       '<strong>' + (item.price != null ? esc(formatMoney(item.price)) : '\u2014') + '</strong>' +
                   '</div>';
        }).join("");

        return '<div class="rm-title">Weight and price</div>' + lines +
               '<div class="rm-line rm-total">' +
                   '<span>Total</span>' +
                   '<em>' + (order.kg != null ? esc(formatKg(order.kg)) : '\u2014') + '</em>' +
                   '<strong>' + (order.price != null ? esc(formatMoney(order.price)) : '\u2014') + '</strong>' +
               '</div>';
    }

    function menuHtml(kind, order) {
        if (kind === "wt") return weightsHtml(order);

        return actorItem("icon-user-check", "Accepted by", order.acceptedBy) +
               actorItem("icon-badge-check", "Processed by", order.processedBy);
    }

    function closeMenu() {
        rowMenu.hidden = true;

        if (menuOpener) {
            menuOpener.setAttribute("aria-expanded", "false");
            menuOpener = null;
        }
    }

    function openMenu(button, kind, order) {
        closeMenu();

        rowMenu.innerHTML = menuHtml(kind, order);
        rowMenu.hidden = false;

        menuOpener = button;
        button.setAttribute("aria-expanded", "true");

        // line the menu up under the button, or above it near the bottom of the screen
        const rect = button.getBoundingClientRect();
        const width = rowMenu.offsetWidth;
        const height = rowMenu.offsetHeight;

        const left = Math.min(Math.max(8, rect.right - width), window.innerWidth - width - 8);
        let top = rect.bottom + 8;

        if (top + height > window.innerHeight - 8) top = rect.top - height - 8;
        if (top < 8) top = 8;

        rowMenu.style.left = Math.max(8, left) + "px";
        rowMenu.style.top = top + "px";
    }

    window.addEventListener("scroll", closeMenu, true);
    window.addEventListener("resize", closeMenu);


    /* =====================================================
       PICKED UP  (the order moves to the last line)
    ====================================================== */

    async function markPickedUp(order) {

    if (!order || !order.mongoId) {
        showToast(
            "Could not identify this order",
            true
        );
        return;
    }

    const pickedUpBy = actorNow();

    try {

        const response = await fetch(
            "/orders/" +
            order.mongoId,
            {
                method: "PATCH",

                headers: {
                    "Content-Type":
                        "application/json"
                },

                body: JSON.stringify({
                    pickedUpBy: pickedUpBy
                })
            }
        );

        const updated =
            await response.json();

        if (!response.ok) {
            throw new Error(
                updated.message ||
                "Could not mark order as picked up"
            );
        }

        await loadOrdersFromDatabase();

        showToast(
            order.id +
            " marked as picked up"
        );

    } catch (error) {

        console.error(
            "PICKUP ERROR:",
            error
        );

        showToast(
            "Could not mark order as picked up: " +
            error.message,
            true
        );
    }
}


    /* =====================================================
       PAY  (payment collected at delivery, marks it delivered)
    ====================================================== */

    let payOrderId = null;

    function syncMethodField() {
        methodField.hidden = !payCashless.checked;
    }

    payCash.addEventListener("change", syncMethodField);
    payCashless.addEventListener("change", syncMethodField);

    function openPayment(order) {
        payOrderId = order.id;

        payForm.reset();
        syncMethodField();

        paySubtitle.textContent = order.id + " \u00b7 " + order.customer.name;
        payAmount.textContent = order.price != null ? formatMoney(order.price) : "\u2014";

        payBackdrop.hidden = false;
        document.body.style.overflow = "hidden";
    }

    function closePayment() {
        payBackdrop.hidden = true;
        document.body.style.overflow = "";
    }

    payForm.addEventListener("submit", async function (event) {
    event.preventDefault();

    const order = orders.find(function (order) {
    return order.id === payOrderId;
    }) || null;

    if (!order || !order.mongoId) {
        showToast(
            "Could not identify this order",
            true
        );
        return;
    }

    const cashless =
        payCashless.checked;

    const actor =
        actorNow();

    const payment = {
        mode:
            cashless
                ? "cashless"
                : "cash",

        method:
            cashless
                ? (
                    methodBank.checked
                        ? "Bank transfer"
                        : "GCash"
                )
                : null,

        at:
            actor.at,

        recordedBy:
            actor
    };

    try {

        const response = await fetch(
            "/orders/" +
            order.mongoId,
            {
                method: "PATCH",

                headers: {
                    "Content-Type":
                        "application/json"
                },

                body: JSON.stringify({
                    payment: payment,
                    deliveredBy: actor,
                    status: "paid"
                })
            }
        );

        const updated =
            await response.json();

        if (!response.ok) {
            throw new Error(
                updated.message ||
                "Could not record payment"
            );
        }

        closePayment();

        await loadOrdersFromDatabase();

        showToast(
            order.id +
            " delivered. Payment recorded" +
            (
                cashless
                    ? " (" + payment.method + ")"
                    : " (cash)"
            )
        );

    } catch (error) {

        console.error(
            "LOGISTICS PAYMENT ERROR:",
            error
        );

        showToast(
            "Could not record payment: " +
            error.message,
            true
        );
    }
});

    payClose.addEventListener("click", closePayment);
    payCancel.addEventListener("click", closePayment);

    payBackdrop.addEventListener("mousedown", function (event) {
        if (event.target === payBackdrop) closePayment();
    });

    document.addEventListener("keydown", function (event) {
        if (event.key !== "Escape") return;

        if (!rowMenu.hidden) closeMenu();
        else if (!payBackdrop.hidden) closePayment();
    });


    /* =====================================================
       BUTTON CLICKS  (one listener for every data-action)
    ====================================================== */

    document.addEventListener("click", async function (event) {
    const target = event.target;

    const button =
        target.closest("[data-action]");

    if (
        !target.closest("#rowMenu") &&
        !(
            button &&
            button.dataset.action === "menu"
        )
    ) {
        closeMenu();
    }

    if (!button) return;

    const order =
        findOrder(button.dataset.id);

    if (!order) return;

    const action =
        button.dataset.action;

    if (action === "pickup") {
    await markPickedUp(order);
    }

    if (action === "pay") {
        openPayment(order);
    }

    if (action === "menu") {
        if (menuOpener === button) {
            closeMenu();
        } else {
            openMenu(
                button,
                button.dataset.kind,
                order
            );
        }
    }
});

/* =====================================================
   START
===================================================== */

loadOrdersFromDatabase();

// the notification check saw a new or changed order, and a refresh every 30 seconds
document.addEventListener("rhajj-orders-changed", function () {
    loadOrdersFromDatabase();
});

setInterval(function () {
    if (!document.hidden) loadOrdersFromDatabase();
}, 30000);

});