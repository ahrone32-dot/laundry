/* =========================================================
   RHAJJ LAUNDRY SHOP
   ORDER REQUESTS PAGE
   1. Pick-up requests  ->  2. Laundry orders  ->  3. Ready  ->  paid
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

    // the three tables
    const tables = {
        req: {
            body: byId("reqBody"), empty: byId("reqEmpty"), emptyTitle: byId("reqEmptyTitle"),
            emptyText: byId("reqEmptyText"), meta: byId("reqMeta"), count: byId("reqCount"),
            noun: "request",
            none: ["No pick-up requests", "New requests from clients appear here."]
        },
        ord: {
            body: byId("ordBody"), empty: byId("ordEmpty"), emptyTitle: byId("ordEmptyTitle"),
            emptyText: byId("ordEmptyText"), meta: byId("ordMeta"), count: byId("ordCount"),
            noun: "order",
            none: ["No laundry orders", "Accepted requests and walk-in orders appear here."]
        },
        rdy: {
            body: byId("rdyBody"), empty: byId("rdyEmpty"), emptyTitle: byId("rdyEmptyTitle"),
            emptyText: byId("rdyEmptyText"), meta: byId("rdyMeta"), count: byId("rdyCount"),
            noun: "order",
            none: ["Nothing ready yet", "Finished laundry appears here until it is paid."]
        }
    };

    const rowMenu = byId("rowMenu");

    // walk-in: choose a client
    const pickBackdrop = byId("pickBackdrop");
    const pickClose = byId("pickClose");
    const pickCancel = byId("pickCancel");
    const pickSearch = byId("pickSearch");
    const pickBody = byId("pickBody");
    const pickEmpty = byId("pickEmpty");

    // walk-in details / update order (same card)
    const orderBackdrop = byId("orderBackdrop");
    const orderIcon = byId("orderIcon");
    const orderTitle = byId("orderTitle");
    const orderSubtitle = byId("orderSubtitle");
    const orderClose = byId("orderClose");
    const orderCancel = byId("orderCancel");
    const orderBack = byId("orderBack");
    const orderSubmit = byId("orderSubmit");
    const orderForm = byId("orderForm");
    const orderHint = byId("orderHint");
    const orderTotal = byId("orderTotal");
    const handoverPickup = byId("handoverPickup");
    const handoverDelivery = byId("handoverDelivery");

    // record payment
    const payBackdrop = byId("payBackdrop");
    const payClose = byId("payClose");
    const payCancel = byId("payCancel");
    const paySubtitle = byId("paySubtitle");
    const payAmount = byId("payAmount");
    const payForm = byId("payForm");
    const payCash = byId("payCash");
    const payCashless = byId("payCashless");
    const methodField = byId("methodField");
    const methodGcash = byId("methodGcash");
    const methodBank = byId("methodBank");

    const toast = byId("toast");


    /* =====================================================
       SETTINGS
    ====================================================== */

    const ORDERS_KEY = "rhajj.orders.v1";    // all orders (shared with Reports and Rewards later)
    const CLIENTS_KEY = "rhajj.clients.v1";  // written by the Client accounts page
    const SHOP_KEY = "rhajj.shop.v1";        // written by the Services and Pricing page

    // Who is using this page (the staff copy). The name comes from the details
    // saved in Settings, and is recorded as "Accepted by" and "Processed by".
    // Later it comes from the logged-in session.
    const CURRENT_ROLE = "staff";
    const CURRENT_USER_NAME = window.rhajjStaffProfile.read().name;

    const MAX_KG = 200;
    const MAX_PRICE = 100000;

    // Types of laundry. Staff fill in only the types the client brought.
    // "rate" finds the matching row on the Services and Pricing price list.
    const CATEGORIES = [
        { key: "clothes",   label: "Assorted clothes",  rate: /cloth|assorted/i },
        { key: "linens",    label: "Linens and towels", rate: /linen|towel/i },
        { key: "comforter", label: "Comforter",         rate: /comforter|blanket/i }
    ];

    // the weight and price inputs of each type (ids: clothesKg, clothesPrice, ...)
    const catInputs = CATEGORIES.map(function (cat) {
        return {
            cat: cat,
            kgId: cat.key + "Kg",
            priceId: cat.key + "Price",
            kg: byId(cat.key + "Kg"),
            price: byId(cat.key + "Price")
        };
    });


    /* =====================================================
       CLIENTS
       The client list comes from the Client accounts page.
       The fallback below is made-up sample data, used only
       until that page has saved its list.
    ====================================================== */

    const FALLBACK_CLIENTS = [
        { id: "CLT-001", firstName: "Elena",    lastName: "Cabanilla", contact: "0917 402 3381", address: "12 Rizal St., Brgy. Anonang, Caoayan, Ilocos Sur",        lat: 17.5521, lng: 120.3862, archived: false },
        { id: "CLT-002", firstName: "Roberto",  lastName: "Quilab",    contact: "0928 115 6672", address: "45 Mabini St., Brgy. Nansuagao, Caoayan, Ilocos Sur",     lat: null,    lng: null,     archived: false },
        { id: "CLT-003", firstName: "Grace",    lastName: "Ancheta",   contact: "0905 887 2204", address: "7 Quezon Ave., Brgy. Poblacion, Caoayan, Ilocos Sur",     lat: 17.5503, lng: 120.3845, archived: false },
        { id: "CLT-005", firstName: "Teresita", lastName: "Domingo",   contact: "0919 663 4408", address: "88 Burgos St., Brgy. Anonang, Caoayan, Ilocos Sur",       lat: 17.5534, lng: 120.3827, archived: false },
        { id: "CLT-006", firstName: "Francis",  lastName: "Abad",      contact: "0916 220 7745", address: "21 Del Pilar St., Brgy. Poblacion, Caoayan, Ilocos Sur",  lat: null,    lng: null,     archived: false },
        { id: "CLT-008", firstName: "Bryan",    lastName: "Valdez",    contact: "0926 774 5016", address: "33 Luna St., Brgy. Villamar, Caoayan, Ilocos Sur",        lat: null,    lng: null,     archived: false }
    ];

    // INTEGRATION POINT: clients. Replace with an API call later.
    function loadAllClients() {
        try {
            const parsed = JSON.parse(localStorage.getItem(CLIENTS_KEY));
            if (Array.isArray(parsed)) return parsed;
        } catch (error) {
            // blocked or damaged storage: use the sample list
        }
        return FALLBACK_CLIENTS;
    }

    function findClient(id) {
        return loadAllClients().find(function (c) { return c.id === id; }) || null;
    }

    function hasPin(record) {
        return record && record.lat != null && record.lng != null;
    }


    /* =====================================================
       ORDERS

       Order = {
         id "RJ-1043", status "request" | "processing" | "ready" | "paid",
         type "pick-up" (online request) | "walk-in",
         customerId, customer { name, contact }, address, lat, lng,
         createdAt, pickupAt (requests only),
         returnMode "pick-up" | "delivery",
         kg, price (total pesos)  -> null until staff fill them in,
         acceptedBy, processedBy { role, name, at },
         pickedUpBy, deliveredBy { role: "logistics", name, at }  (set by the logistics pages),
         payment { mode "cash" | "cashless", method, at, recordedBy }
       }
       The address and pin are copied into the order, so later changes
       to the client account never alter an old record.
    ====================================================== */

    function minutesAgo(n) {
        return new Date(Date.now() - n * 60000).toISOString();
    }

    function daysFromNow(days, hour, minute) {
        const d = new Date();
        d.setDate(d.getDate() + days);
        d.setHours(hour, minute, 0, 0);
        return d.toISOString();
    }

    function person(role, name, minutes) {
        return { role: role, name: name, at: minutesAgo(minutes) };
    }

    function makeOrder(spec) {
        const client = findClient(spec.client);
        if (!client) return null;

        return {
            id: spec.id,
            status: spec.status,
            type: spec.type,
            customerId: client.id,
            customer: { name: client.firstName + " " + client.lastName, contact: client.contact },
            address: client.address || "",
            lat: client.lat != null ? client.lat : null,
            lng: client.lng != null ? client.lng : null,
            createdAt: spec.createdAt,
            pickupAt: spec.pickupAt || null,
            returnMode: spec.returnMode,
            items: spec.items || [],
            kg: totalsOf(spec.items || []).kg,
            price: totalsOf(spec.items || []).price,
            acceptedBy: spec.acceptedBy || null,
            processedBy: spec.processedBy || null,
            pickedUpBy: spec.pickedUpBy || null,
            deliveredBy: null,
            payment: null
        };
    }

    // Sample orders (made up). Used only until the first change is saved.
    function seedOrders() {
        return [
            makeOrder({ id: "RJ-1045", client: "CLT-008", status: "request", type: "pick-up", createdAt: minutesAgo(12),  pickupAt: daysFromNow(1, 9, 0),   returnMode: "delivery" }),
            makeOrder({ id: "RJ-1044", client: "CLT-006", status: "request", type: "pick-up", createdAt: minutesAgo(48),  pickupAt: daysFromNow(1, 13, 30), returnMode: "delivery" }),
            makeOrder({ id: "RJ-1043", client: "CLT-002", status: "request", type: "pick-up", createdAt: minutesAgo(180), pickupAt: daysFromNow(2, 8, 0),   returnMode: "pick-up" }),

            makeOrder({ id: "RJ-1041", client: "CLT-001", status: "processing", type: "pick-up", createdAt: minutesAgo(600), pickupAt: daysFromNow(0, 8, 0), returnMode: "delivery", acceptedBy: person("staff", "Mark Villanueva", 540) }),
            makeOrder({ id: "RJ-1040", client: "CLT-005", status: "processing", type: "pick-up", createdAt: minutesAgo(900), pickupAt: daysFromNow(0, 7, 30), returnMode: "pick-up", items: [{ key: "clothes", kg: 4.5, price: 270 }, { key: "linens", kg: 2, price: 120 }], acceptedBy: person("admin", "Admin Name", 840), pickedUpBy: person("logistics", "Rico Manzano", 700) }),
            makeOrder({ id: "RJ-1039", client: "CLT-003", status: "processing", type: "walk-in", createdAt: minutesAgo(60), returnMode: "pick-up", acceptedBy: person("staff", "Liza Bautista", 60) }),

            makeOrder({ id: "RJ-1038", client: "CLT-001", status: "ready", type: "pick-up", createdAt: minutesAgo(2000), pickupAt: daysFromNow(-1, 9, 0), returnMode: "delivery", items: [{ key: "clothes", kg: 4, price: 240 }], acceptedBy: person("staff", "Mark Villanueva", 1900), processedBy: person("staff", "Liza Bautista", 120), pickedUpBy: person("logistics", "Rico Manzano", 1700) }),
            makeOrder({ id: "RJ-1037", client: "CLT-005", status: "ready", type: "walk-in", createdAt: minutesAgo(1500), returnMode: "pick-up", items: [{ key: "clothes", kg: 2.2, price: 132 }, { key: "comforter", kg: 1, price: 60 }], acceptedBy: person("admin", "Admin Name", 1500), processedBy: person("admin", "Admin Name", 200) })
        ].filter(Boolean);
    }

    // INTEGRATION POINT: orders. Replace both functions with API calls later.
    function loadOrders() {
        try {
            const parsed = JSON.parse(localStorage.getItem(ORDERS_KEY));
            if (Array.isArray(parsed)) return parsed;
        } catch (error) {
            // blocked or damaged storage: use the sample orders
        }
        return seedOrders();
    }

    function saveOrders() {
        try {
            localStorage.setItem(ORDERS_KEY, JSON.stringify(orders));
        } catch (error) {
            // storage full or blocked: the page still works for this visit
        }
    }

    let orders = loadOrders();

    function nextOrderId() {
        const highest = orders.reduce(function (max, o) {
            return Math.max(max, parseInt(String(o.id).replace("RJ-", ""), 10) || 0);
        }, 0);

        return "RJ-" + String(highest + 1).padStart(4, "0");
    }

    function findOrder(id) {
        return orders.find(function (o) { return o.id === id; }) || null;
    }

    function actorNow() {
        return { role: CURRENT_ROLE, name: CURRENT_USER_NAME, at: new Date().toISOString() };
    }

    // INTEGRATION POINT: price per kg from the Services and Pricing page.
    // Returns { clothes: 60, ... } for the types that have a per-kg price.
    // A type with no matching row uses the first per-kg price on the list.
    function getRates() {
        const result = {};

        try {
            const shop = JSON.parse(localStorage.getItem(SHOP_KEY));
            const services = shop && Array.isArray(shop.services) ? shop.services : [];
            const service = services.find(function (s) { return s.available !== false; }) || services[0];
            const rows = service && Array.isArray(service.prices) ? service.prices.filter(function (p) {
                return /kg/i.test(String(p.unit || "") + " " + String(p.label || "")) && Number(p.price) > 0;
            }) : [];

            CATEGORIES.forEach(function (cat) {
                const row = rows.find(function (p) { return cat.rate.test(String(p.label || "")); }) || rows[0];
                if (row) result[cat.key] = Number(row.price);
            });
        } catch (error) {
            // no price list yet: staff type the prices
        }

        return result;
    }

    function round2(n) {
        return Math.round(n * 100) / 100;
    }

    // What the client brought: [{ key, kg, price }], only the types that were filled in.
    // Orders saved before this change have only a total, shown as "Laundry".
    function itemsOf(order) {
        if (Array.isArray(order.items)) return order.items;
        if (order.kg != null || order.price != null) return [{ key: "general", kg: order.kg, price: order.price }];
        return [];
    }

    function totalsOf(items) {
        let kg = null;
        let price = null;

        items.forEach(function (item) {
            if (item.kg != null) kg = (kg || 0) + item.kg;
            if (item.price != null) price = (price || 0) + item.price;
        });

        return { kg: kg == null ? null : round2(kg), price: price == null ? null : round2(price) };
    }

    function itemLabel(key) {
        const cat = CATEGORIES.find(function (c) { return c.key === key; });
        return cat ? cat.label : "Laundry";
    }

    // Done needs at least one type, and a weight and price for every type that was added
    function isComplete(order) {
        const items = itemsOf(order);
        return items.length > 0 && items.every(function (i) { return i.kg != null && i.price != null; });
    }

    function setItems(order, items) {
        const total = totalsOf(items);
        order.items = items;
        order.kg = total.kg;
        order.price = total.price;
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

    function formatKg(kg) {
        return Number(kg).toLocaleString("en-US", { maximumFractionDigits: 2 }) + " kg";
    }

    function formatMoney(amount) {
        return "\u20B1" + Number(amount).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
    }

    function roleLabel(role) {
        return role === "admin" ? "Administrator" : "Staff";
    }

    function modeLabel(mode) {
        return mode === "delivery" ? "Delivery" : "Pick-up";
    }

    function mapsLink(lat, lng) {
        return "https://www.google.com/maps/search/?api=1&query=" + lat + "," + lng;
    }

    function addressLink(address) {
        return "https://www.google.com/maps/search/?api=1&query=" + encodeURIComponent(address);
    }

    // The client's current pin if they have one, otherwise the pin copied into the order
    function pinFor(order) {
        const client = findClient(order.customerId);

        if (hasPin(client)) return { lat: client.lat, lng: client.lng };
        if (hasPin(order)) return { lat: order.lat, lng: order.lng };
        return null;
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


    /* =====================================================
       SEARCH
    ====================================================== */

    function matches(order, query) {
        if (!query) return true;

        const haystack = [
            order.id,
            order.customer.name,
            order.customer.contact,
            order.address,
            modeLabel(order.returnMode),
            order.type === "walk-in" ? "walk-in" : "pick-up request",
            order.acceptedBy ? order.acceptedBy.name : "",
            order.processedBy ? order.processedBy.name : ""
        ].join(" ").toLowerCase();

        return haystack.indexOf(query) !== -1;
    }


    /* =====================================================
       ROW PIECES
    ====================================================== */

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

    function modePill(mode) {
        return '<span class="mode-pill ' + (mode === "delivery" ? "delivery" : "pickup") + '">' +
                   '<i class="' + (mode === "delivery" ? "icon-truck" : "icon-store") + '"></i>' +
                   esc(modeLabel(mode)) +
               '</span>';
    }

    function menuButton(kind, order) {
        return '<div class="cell-menu">' +
                   '<button type="button" class="icon-btn" data-action="menu" data-kind="' + kind + '" data-id="' + esc(order.id) + '" ' +
                       'aria-haspopup="true" aria-expanded="false" aria-label="More details for ' + esc(order.id) + '" title="More details">' +
                       '<i class="icon-ellipsis-vertical"></i>' +
                   '</button>' +
               '</div>';
    }

    function requestRow(order) {
        return '<tr>' +
                   '<td data-label="Order no."><span class="order-no">' + esc(order.id) + '</span></td>' +
                   '<td data-label="Client"><span class="cell-main">' + esc(order.customer.name) + '</span></td>' +
                   '<td data-label="Contact"><span class="phone">' + esc(order.customer.contact) + '</span></td>' +
                   '<td data-label="Location">' + locationCell(order) + '</td>' +
                   '<td data-label="Pick-up requested">' +
                       '<span class="cell-main">' + esc(formatDateTime(order.pickupAt)) + '</span>' +
                       '<span class="cell-sub">Sent ' + esc(formatDateTime(order.createdAt)) + '</span>' +
                   '</td>' +
                   '<td class="col-actions" data-label="Action">' +
                       '<div class="row-actions">' +
                           '<button type="button" class="btn btn-primary btn-sm" data-action="accept" data-id="' + esc(order.id) + '">' +
                               '<i class="icon-check"></i><span>Accept order</span>' +
                           '</button>' +
                       '</div>' +
                   '</td>' +
               '</tr>';
    }

    function laundryRow(order) {
        const isWalkIn = order.type === "walk-in";
        const filled = isComplete(order);

        return '<tr>' +
                   '<td data-label="Order no."><span class="order-no">' + esc(order.id) + '</span></td>' +
                   '<td data-label="Client">' +
                       '<span class="client-name">' +
                           '<i class="src-dot ' + (isWalkIn ? "walkin" : "online") + '" aria-hidden="true"></i>' +
                           '<span class="sr-only">' + (isWalkIn ? "Walk-in: " : "Pick-up request: ") + '</span>' +
                           esc(order.customer.name) +
                       '</span>' +
                   '</td>' +
                   '<td data-label="Pick-up or delivery">' + modePill(order.returnMode) + '</td>' +
                   '<td data-label="Weight">' + (order.kg != null ? esc(formatKg(order.kg)) : '<span class="blank">\u2014</span>') + '</td>' +
                   '<td data-label="Price">' + (order.price != null ? esc(formatMoney(order.price)) : '<span class="blank">\u2014</span>') + '</td>' +
                   '<td class="col-actions" data-label="Actions">' +
                       '<div class="row-actions">' +
                           '<button type="button" class="btn btn-ghost btn-sm" data-action="update" data-id="' + esc(order.id) + '">' +
                               '<i class="icon-pencil"></i><span>Update</span>' +
                           '</button>' +
                           '<button type="button" class="btn btn-primary btn-sm' + (filled ? '' : ' is-locked') + '" data-action="done" data-id="' + esc(order.id) + '"' +
                               (filled ? '' : ' aria-disabled="true" title="Add the weight and price first"') + '>' +
                               '<i class="icon-check"></i><span>Done</span>' +
                           '</button>' +
                       '</div>' +
                   '</td>' +
                   '<td class="col-menu cell-menu-td" data-label="More">' + menuButton("ord", order) + '</td>' +
               '</tr>';
    }

    function readyRow(order) {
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
                   '<td data-label="Pick-up or delivery">' + modePill(order.returnMode) + '</td>' +
                   '<td class="col-actions" data-label="Payment">' +
                       '<div class="row-actions">' +
                           '<button type="button" class="btn btn-primary btn-sm" data-action="pay" data-id="' + esc(order.id) + '">' +
                               '<i class="icon-banknote"></i><span>Pay</span>' +
                           '</button>' +
                       '</div>' +
                   '</td>' +
                   '<td class="col-menu cell-menu-td" data-label="More">' + menuButton("rdy", order) + '</td>' +
               '</tr>';
    }


    /* =====================================================
       RENDER
    ====================================================== */

    function paint(table, pool, list, rowHtml) {
        table.body.innerHTML = list.map(rowHtml).join("");
        table.count.textContent = pool.length;

        table.empty.hidden = list.length !== 0;

        if (list.length === 0) {
            if (pool.length === 0) {
                table.emptyTitle.textContent = table.none[0];
                table.emptyText.textContent = table.none[1];
            } else {
                table.emptyTitle.textContent = "No " + table.noun + "s found";
                table.emptyText.textContent = "Try a different search.";
            }
        }

        table.meta.textContent =
            "Showing " + list.length + " of " + pool.length + " " + table.noun + (pool.length === 1 ? "" : "s");
    }

    function byOldestFirst(a, b) {
        return new Date(a.createdAt) - new Date(b.createdAt);
    }

    function byNewestFirst(a, b) {
        return new Date(b.createdAt) - new Date(a.createdAt);
    }

    function render() {
        const query = searchInput.value.trim().toLowerCase();

        function section(status, sorter) {
            const pool = orders.filter(function (o) { return o.status === status; }).sort(sorter);
            const list = pool.filter(function (o) { return matches(o, query); });
            return { pool: pool, list: list };
        }

        const requests = section("request", byOldestFirst);       // oldest request first
        const laundry = section("processing", byNewestFirst);
        const ready = section("ready", byOldestFirst);            // waiting longest first

        paint(tables.req, requests.pool, requests.list, requestRow);
        paint(tables.ord, laundry.pool, laundry.list, laundryRow);
        paint(tables.rdy, ready.pool, ready.list, readyRow);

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

    refreshButton.addEventListener("click", function () {
        refreshButton.classList.add("loading");
        refreshButton.disabled = true;

        // Later: fetch the latest orders from your server here.
        setTimeout(function () {
            orders = loadOrders();
            render();
            refreshButton.classList.remove("loading");
            refreshButton.disabled = false;
            showToast("Orders refreshed");
        }, 700);
    });

    // another tab (or page) changed the orders
    window.addEventListener("storage", function (event) {
        if (event.key !== ORDERS_KEY) return;
        orders = loadOrders();
        render();
    });


    /* =====================================================
       FLOATING DETAILS MENU  (3-dot button)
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

    // the weight and price of each type of laundry the client brought
    function weightsHtml(order) {
        const items = itemsOf(order);

        const lines = items.map(function (item) {
            return '<div class="rm-line">' +
                       '<span>' + esc(item.key === "general" ? "Laundry" : itemLabel(item.key)) + '</span>' +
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

        if (kind === "ord") {
            return menuItem("icon-map-pin", "Address", order.address, "") +
                   menuItem("icon-phone", "Contact", order.customer.contact, "") +
                   actorItem("icon-user-check", "Accepted by", order.acceptedBy);
        }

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

        let left = Math.min(Math.max(8, rect.right - width), window.innerWidth - width - 8);
        let top = rect.bottom + 8;

        if (top + height > window.innerHeight - 8) top = rect.top - height - 8;
        if (top < 8) top = 8;

        rowMenu.style.left = Math.max(8, left) + "px";
        rowMenu.style.top = top + "px";
    }

    window.addEventListener("scroll", closeMenu, true);
    window.addEventListener("resize", closeMenu);


    /* =====================================================
       MODAL HELPERS
    ====================================================== */

    const backdrops = [pickBackdrop, orderBackdrop, payBackdrop];

    function syncScrollLock() {
        const anyOpen = backdrops.some(function (b) { return !b.hidden; });
        document.body.style.overflow = anyOpen ? "hidden" : "";
    }

    function openBackdrop(backdrop) {
        backdrop.hidden = false;
        syncScrollLock();
    }

    function closeBackdrop(backdrop) {
        backdrop.hidden = true;
        syncScrollLock();
    }

    backdrops.forEach(function (backdrop) {
        backdrop.addEventListener("mousedown", function (event) {
            if (event.target === backdrop) closeBackdrop(backdrop);
        });
    });

    document.addEventListener("keydown", function (event) {
        if (event.key !== "Escape") return;

        if (!rowMenu.hidden) closeMenu();
        else if (!payBackdrop.hidden) closeBackdrop(payBackdrop);
        else if (!orderBackdrop.hidden) closeBackdrop(orderBackdrop);
        else if (!pickBackdrop.hidden) closeBackdrop(pickBackdrop);
    });


    /* =====================================================
       ACCEPT ORDER  (request -> laundry orders)
    ====================================================== */

    function acceptOrder(order) {
        order.status = "processing";
        order.acceptedBy = actorNow();

        saveOrders();
        render();
        showToast(order.id + " accepted and moved to Laundry orders");
    }


    /* =====================================================
       DONE  (laundry orders -> ready)
    ====================================================== */

    function finishOrder(order) {
        if (!isComplete(order)) {
            showToast("Add the weight and price with Update first", true);
            return;
        }

        if (!window.confirm("Mark " + order.id + " as done?\n\nIt will move to Ready for pick-up or delivery.")) return;

        order.status = "ready";
        order.processedBy = actorNow();

        saveOrders();
        render();
        showToast(order.id + " is ready for " + (order.returnMode === "delivery" ? "delivery" : "pick-up"));
    }


    /* =====================================================
       WALK-IN: CHOOSE A CLIENT
    ====================================================== */

    function renderPicker() {
        const query = pickSearch.value.trim().toLowerCase();

        const list = loadAllClients().filter(function (c) {
            if (c.archived) return false;
            if (!query) return true;

            return [c.firstName + " " + c.lastName, c.id, c.contact, c.address]
                .join(" ").toLowerCase().indexOf(query) !== -1;
        });

        pickBody.innerHTML = list.map(function (c) {
            return '<tr data-action="pick" data-id="' + esc(c.id) + '">' +
                       '<td data-label="Name">' +
                           '<button type="button" class="pick-btn">' + esc(c.firstName + " " + c.lastName) + '<small>' + esc(c.id) + '</small></button>' +
                       '</td>' +
                       '<td data-label="Contact"><span class="phone">' + esc(c.contact) + '</span></td>' +
                       '<td data-label="Location"><span class="addr-text">' + esc(c.address) + '</span></td>' +
                   '</tr>';
        }).join("");

        pickEmpty.hidden = list.length !== 0;
    }

    function openPicker() {
        pickSearch.value = "";
        renderPicker();
        openBackdrop(pickBackdrop);
        pickSearch.focus();
    }

    pickSearch.addEventListener("input", renderPicker);
    pickClose.addEventListener("click", function () { closeBackdrop(pickBackdrop); });
    pickCancel.addEventListener("click", function () { closeBackdrop(pickBackdrop); });


    /* =====================================================
       WALK-IN DETAILS / UPDATE ORDER  (same card)
       Weight and price are entered per type of laundry.
       Every row is optional: fill in only what the client brought.
    ====================================================== */

    let formMode = "update";      // "update" or "walkin"
    let formOrderId = null;       // the order being updated
    let formClient = null;        // the client for a new walk-in
    let rates = {};               // price per kg for each type, if the price list has one
    const touched = {};           // true once staff type a price for that type themselves

    function setFieldError(inputId, message) {
        byId(inputId).closest(".field").classList.add("invalid");
        byId(inputId + "Error").textContent = message;
    }

    function clearFieldError(inputId) {
        byId(inputId).closest(".field").classList.remove("invalid");
        byId(inputId + "Error").textContent = "";
    }

    function clearFieldErrors() {
        catInputs.forEach(function (row) {
            clearFieldError(row.kgId);
            clearFieldError(row.priceId);
        });
    }

    // blank is fine; otherwise a number above 0 and under the limit
    function readAmount(text, max) {
        const t = text.trim();
        if (t === "") return { value: null };

        const n = Number(t);
        if (!Number.isFinite(n) || n <= 0 || n > max) return { error: true };

        return { value: round2(n) };
    }

    // Read every row. Rows left empty are skipped.
    function readRows() {
        const items = [];
        const errors = [];

        catInputs.forEach(function (row) {
            const kg = readAmount(row.kg.value, MAX_KG);
            const price = readAmount(row.price.value, MAX_PRICE);

            if (kg.error) errors.push({ id: row.kgId, message: "Enter a weight above 0, up to " + MAX_KG + " kg." });
            if (price.error) errors.push({ id: row.priceId, message: "Enter an amount above 0 pesos." });

            if (!kg.error && !price.error && (kg.value != null || price.value != null)) {
                items.push({ key: row.cat.key, kg: kg.value, price: price.value });
            }
        });

        return { items: items, errors: errors };
    }

    function updateTotal() {
        const total = totalsOf(readRows().items);

        orderTotal.textContent = total.kg == null && total.price == null
            ? "Nothing entered yet"
            : (total.kg != null ? formatKg(total.kg) : "\u2014") + " \u00b7 " +
              (total.price != null ? formatMoney(total.price) : "\u2014");
    }

    // an order saved before types existed only has a total: show it under Assorted clothes
    function formItemsFor(order) {
        if (Array.isArray(order.items)) return order.items;
        if (order.kg != null || order.price != null) return [{ key: "clothes", kg: order.kg, price: order.price }];
        return [];
    }

    function openOrderForm(mode, order, client) {
        formMode = mode;
        formOrderId = order ? order.id : null;
        formClient = client || null;

        orderForm.reset();
        clearFieldErrors();

        rates = getRates();
        orderHint.textContent = Object.keys(rates).length
            ? "The price fills in from the weight using the price list. You can change it."
            : "Fill in only the types the client brought. You can add the rest later.";

        const items = mode === "update" ? formItemsFor(order) : [];

        catInputs.forEach(function (row) {
            const item = items.find(function (i) { return i.key === row.cat.key; });

            row.kg.value = item && item.kg != null ? String(item.kg) : "";
            row.price.value = item && item.price != null ? String(item.price) : "";
            touched[row.cat.key] = !!item && item.price != null;
        });

        if (mode === "update") {
            orderIcon.className = "icon-pencil";
            orderTitle.textContent = "Update order";
            orderSubtitle.textContent = order.id + " \u00b7 " + order.customer.name;
            orderSubmit.textContent = "Save changes";
            orderBack.hidden = true;

            handoverDelivery.checked = order.returnMode === "delivery";
            handoverPickup.checked = order.returnMode !== "delivery";
        } else {
            orderIcon.className = "icon-user-plus";
            orderTitle.textContent = "Walk-in order";
            orderSubtitle.textContent = client.firstName + " " + client.lastName + " \u00b7 " + client.contact;
            orderSubmit.textContent = "Add walk-in order";
            orderBack.hidden = false;

            handoverPickup.checked = true;
            handoverDelivery.checked = false;
        }

        updateTotal();
        openBackdrop(orderBackdrop);
        catInputs[0].kg.focus();
    }

    catInputs.forEach(function (row) {
        // the price follows the weight until staff type their own price
        row.kg.addEventListener("input", function () {
            clearFieldError(row.kgId);

            if (!touched[row.cat.key] && rates[row.cat.key]) {
                const kg = Number(row.kg.value.trim());
                row.price.value = kg > 0 && Number.isFinite(kg) ? round2(kg * rates[row.cat.key]).toFixed(2) : "";
            }

            updateTotal();
        });

        row.price.addEventListener("input", function () {
            clearFieldError(row.priceId);
            touched[row.cat.key] = row.price.value.trim() !== "";
            updateTotal();
        });
    });

    orderForm.addEventListener("submit", function (event) {
        event.preventDefault();
        clearFieldErrors();

        const result = readRows();

        if (result.errors.length) {
            result.errors.forEach(function (e) { setFieldError(e.id, e.message); });
            byId(result.errors[0].id).focus();
            return;
        }

        const returnMode = handoverDelivery.checked ? "delivery" : "pick-up";

        if (formMode === "update") {
            const order = findOrder(formOrderId);
            if (!order) return;

            setItems(order, result.items);
            order.returnMode = returnMode;

            showToast("Order " + order.id + " updated");
        } else {
            const order = {
                id: nextOrderId(),
                status: "processing",
                type: "walk-in",
                customerId: formClient.id,
                customer: { name: formClient.firstName + " " + formClient.lastName, contact: formClient.contact },
                address: formClient.address || "",
                lat: formClient.lat != null ? formClient.lat : null,
                lng: formClient.lng != null ? formClient.lng : null,
                createdAt: new Date().toISOString(),
                pickupAt: null,
                returnMode: returnMode,
                items: [],
                kg: null,
                price: null,
                acceptedBy: actorNow(),
                processedBy: null,
                pickedUpBy: null,
                deliveredBy: null,
                payment: null
            };

            setItems(order, result.items);
            orders.push(order);
            showToast("Walk-in order " + order.id + " added");
        }

        saveOrders();
        closeBackdrop(orderBackdrop);
        render();
    });

    orderClose.addEventListener("click", function () { closeBackdrop(orderBackdrop); });
    orderCancel.addEventListener("click", function () { closeBackdrop(orderBackdrop); });

    orderBack.addEventListener("click", function () {
        closeBackdrop(orderBackdrop);
        openPicker();
    });


    /* =====================================================
       RECORD PAYMENT  (ready -> paid)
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
        payAmount.textContent = formatMoney(order.price);

        openBackdrop(payBackdrop);
    }

    payForm.addEventListener("submit", function (event) {
        event.preventDefault();

        const order = findOrder(payOrderId);
        if (!order) return;

        const cashless = payCashless.checked;

        order.payment = {
            mode: cashless ? "cashless" : "cash",
            method: cashless ? (methodBank.checked ? "Bank transfer" : "GCash") : null,
            at: new Date().toISOString(),
            recordedBy: actorNow()
        };
        order.status = "paid";

        saveOrders();
        closeBackdrop(payBackdrop);
        render();

        showToast("Payment recorded for " + order.id + (cashless ? " (" + order.payment.method + ")" : " (cash)"));
    });

    payClose.addEventListener("click", function () { closeBackdrop(payBackdrop); });
    payCancel.addEventListener("click", function () { closeBackdrop(payBackdrop); });


    /* =====================================================
       BUTTON CLICKS  (one listener for every data-action)
    ====================================================== */

    document.addEventListener("click", function (event) {
        const target = event.target;
        const button = target.closest("[data-action]");

        // a click outside the floating menu closes it
        if (!target.closest("#rowMenu") && !(button && button.dataset.action === "menu")) {
            closeMenu();
        }

        if (!button) return;

        const action = button.dataset.action;

        if (action === "walkin") {
            openPicker();
            return;
        }

        if (action === "pick") {
            const client = findClient(button.dataset.id);
            if (!client) return;

            closeBackdrop(pickBackdrop);
            openOrderForm("walkin", null, client);
            return;
        }

        const order = findOrder(button.dataset.id);
        if (!order) return;

        if (action === "accept") acceptOrder(order);
        if (action === "update") openOrderForm("update", order, null);
        if (action === "done") finishOrder(order);
        if (action === "pay") openPayment(order);

        if (action === "menu") {
            if (menuOpener === button) {
                closeMenu();
            } else {
                openMenu(button, button.dataset.kind, order);
            }
        }
    });


    /* =====================================================
       START
    ====================================================== */

    // Save the sample orders once, so the logistics pages can see them too.
    try {
        if (localStorage.getItem(ORDERS_KEY) === null) saveOrders();
    } catch (error) {
        // storage blocked: the page still works for this visit
    }

    render();

});
