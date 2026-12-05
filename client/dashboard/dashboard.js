/* =========================================================
   RHAJJ LAUNDRY SHOP
   CLIENT: DASHBOARD PAGE
   Header, navigation and data come from ../shared/client-base.js
   (window.rhajjClient). This file only fills in this page.
========================================================= */

document.addEventListener("DOMContentLoaded", function () {

    const client = window.rhajjClient;
    const me = client.me;
    const esc = client.esc;

    const byId = function (id) { return document.getElementById(id); };

    const consentBackdrop = byId("consentBackdrop");

    // the consent card is shown once per browser tab
    let orders = [];
    const CONSENT_SEEN_KEY = "rhajj.client.consentSeen";

    async function loadDashboardOrders() {
        try {
            const sessionText = sessionStorage.getItem("rhajj.session");
            const session = sessionText ? JSON.parse(sessionText) : null;

            if (!session || !session.id || session.role !== "client") {
                throw new Error("No logged-in client account was found.");
            }

            const response = await fetch("/orders");
            if (!response.ok) throw new Error("Could not load orders.");

            const databaseOrders = await response.json();
            if (!Array.isArray(databaseOrders)) {
                throw new Error("Orders API did not return an array.");
            }

            orders = databaseOrders
                .filter(function (order) {
                    return String(order.customerId) === String(session.id);
                })
                .map(function (order) {
                    return {
                        mongoId: order._id,
                        id: order.orderNumber,
                        status: order.status,
                        type: order.type,
                        customerId: order.customerId,
                        customer: order.customer,
                        address: order.address || "",
                        lat: order.latitude ?? null,
                        lng: order.longitude ?? null,
                        createdAt: order.createdAt,
                        updatedAt: order.updatedAt,
                        pickupAt: order.pickupAt || null,
                        returnMode: order.returnMode || "pick-up",
                        items: order.items || [],
                        kg: order.kg ?? null,
                        price: order.price ?? null,
                        payment: order.payment || null
                    };
                });

        } catch (error) {
            console.error("CLIENT DASHBOARD ORDERS ERROR:", error);
            orders = [];
            client.showToast("Could not load orders: " + error.message, true);
        }

        // loyalty stamps are counted from these MongoDB orders
        client.setServerOrders(orders);
        render();
    }

    /* =====================================================
       WHAT EACH ORDER STATUS MEANS TO THE CLIENT
    ====================================================== */

    const STEP_NAMES = ["Requested", "Accepted", "Ready", "Paid"];

    function statusInfo(order) {
        if (order.status === "request") {
            return { step: 0, tag: "wait", text: "Waiting for the shop" };
        }

        if (order.status === "ready") {
            return {
                step: 2,
                tag: "ok",
                text: order.returnMode === "delivery" ? "Ready for delivery" : "Ready for pick-up"
            };
        }

        return { step: 1, tag: "info", text: "In process" };
    }

    function modeText(order) {
        return order.returnMode === "delivery" ? "Delivery" : "Pick-up at the shop";
    }


    /* =====================================================
       RENDER
    ====================================================== */

    function renderTop() {
        byId("greeting").textContent = "Hi, " + me.firstName;

        const status = client.shopStatus(client.loadShop().hours);
        const pill = byId("shopStatus");

        pill.classList.toggle("open", status.open);
        pill.classList.toggle("closed", !status.open);
        byId("shopStatusText").textContent = status.text;
    }

    function renderNumbers(orders) {
        const active = orders.filter(function (o) {
            return o.status === "request" || o.status === "processing" || o.status === "ready";
        });

        const card = client.loyalty();

        byId("kpiActive").textContent = active.length;
        byId("kpiReady").textContent = orders.filter(function (o) { return o.status === "ready"; }).length;
        byId("kpiStamps").textContent = card.progress + " / " + client.STAMPS_PER_CARD;
        byId("kpiStampsLabel").textContent = card.progress === client.STAMPS_PER_CARD
            ? "Free wash on your next transaction"
            : "Stamps on your card";
        byId("kpiDone").textContent = orders.filter(function (o) {return o.status === "paid";}).length;
    }

    function renderLatest(orders) {
        const body = byId("latestBody");

        const open = orders.filter(function (o) { return o.status === "request" || o.status === "processing" || o.status === "ready"; }).sort(function (a, b) {
            return new Date(b.createdAt || 0) - new Date(a.createdAt || 0);
        });

        if (!open.length) {
            body.innerHTML =
                '<div class="latest-empty">' +
                    '<strong>No order in progress</strong>' +
                    '<span>Place an order and you can follow it here.</span>' +
                '</div>';
            return;
        }

        const order = open[0];
        const info = statusInfo(order);

        const steps = STEP_NAMES.map(function (name, index) {
            const cls = index < info.step ? "done" : (index === info.step ? "current" : "");
            return '<li class="' + cls + '">' + esc(name) + '</li>';
        }).join("");

        body.innerHTML =
            '<div class="latest-head">' +
                '<span class="latest-no">' + esc(order.id) + '</span>' +
                '<span class="tag ' + info.tag + '">' + esc(info.text) + '</span>' +
            '</div>' +
            '<p class="latest-meta">' +
                (order.pickupAt ? 'Pick-up requested ' + esc(client.formatDateTime(order.pickupAt)) + '<br>' : '') +
                'When done: ' + esc(modeText(order)) +
            '</p>' +
            '<ol class="track">' + steps + '</ol>';
    }

    function renderLocation() {
        const tag = byId("locationTag");
        const note = byId("locationNote");
        const button = byId("locationButton");
        const buttonText = byId("locationButtonText");

        byId("locationAddress").textContent = me.address || "No address on file";

        if (client.hasPin(me)) {
            const who = me.locationSource === "client" ? "you" : (me.locationSource === "admin" ? "the shop admin" : "shop staff");

            tag.className = "tag ok";
            tag.innerHTML = '<i class="icon-circle-check"></i><span></span>';
            tag.querySelector("span").textContent = "Pinned by " + who;
            note.textContent = "To move your pin, ask the shop.";
            button.setAttribute("href", "../location/location.html");
            buttonText.textContent = "View my pin";
        } else if (me.gpsStatus === "declined") {
            tag.className = "tag bad";
            tag.innerHTML = '<i class="icon-map-pin-off"></i><span></span>';
            tag.querySelector("span").textContent = "You chose not to share GPS";
            note.textContent = "We use your address to find you. You can change your mind at any time.";
            button.setAttribute("href", "../location/location.html#allow");
            buttonText.textContent = "Share my location";
        } else {
            tag.className = "tag wait";
            tag.innerHTML = '<i class="icon-clock"></i><span></span>';
            tag.querySelector("span").textContent = "GPS pin pending";
            note.textContent = "Add a pin so our rider can find your door faster.";
            button.setAttribute("href", "../location/location.html#allow");
            buttonText.textContent = "Set my pin";
        }
    }

    // Render from state: the data lives in storage, so just read it again.
    function render() {
    renderTop();
    renderNumbers(orders);
    renderLatest(orders);
    renderLocation();
    }


    /* =====================================================
       FIRST-VISIT CONSENT
       Asked once per browser tab, only while the client has no pin
       and has not answered. "Allow location" opens the My location page,
       which shows the browser's own permission prompt and the confirm map.
    ====================================================== */

    function maybeAskConsent() {
        if (client.hasPin(me) || me.gpsStatus !== "pending") return;

        try {
            if (sessionStorage.getItem(CONSENT_SEEN_KEY)) return;
            sessionStorage.setItem(CONSENT_SEEN_KEY, "1");
        } catch (error) {
            // blocked storage: ask again next time
        }

        client.openBackdrop(consentBackdrop);
    }

    document.addEventListener("click", function (event) {
        const button = event.target.closest("[data-action]");
        if (!button || button.dataset.action !== "decline") return;

        client.setGpsStatus("declined");
        client.closeBackdrop(consentBackdrop);
        renderLocation();
        client.showToast("Got it. The shop will use your address");
    });


    /* =====================================================
       START
    ====================================================== */

    // another tab (for example the shop accepting an order) changed the data
    window.addEventListener("storage", function (event) {
    if (event.key === client.KEYS.shop) {
        renderTop();
    }
    });

    // wait until the client profile is loaded from MongoDB, so the
    // greeting, the pin and the consent card use the real account
    client.ready.then(function () {
        loadDashboardOrders();
        maybeAskConsent();
    });

});
