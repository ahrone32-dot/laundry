/* =========================================================
   RHAJJ LAUNDRY SHOP
   LOGISTICS DASHBOARD
   Counts come from the orders shared with staff and admin.
   (header + sidebar behavior lives in ../../admin/dashboard.js)
========================================================= */

document.addEventListener("DOMContentLoaded", function () {

    const byId = function (id) { return document.getElementById(id); };

    const kpiPickups = byId("kpiPickups");
    const kpiPickupsNote = byId("kpiPickupsNote");
    const kpiReady = byId("kpiReady");
    const kpiDelivered = byId("kpiDelivered");
    const kpiCollected = byId("kpiCollected");

    const pickupList = byId("pickupList");
    const deliveryList = byId("deliveryList");
    const pickupCount = byId("pickupCount");
    const deliveryCount = byId("deliveryCount");

    const API = "";
    const REFRESH_MS = 30000;
    const ME = window.rhajjLogistics.profile;

    const LIST_LIMIT = 4;


    /* =====================================================
       DATA
       Orders come from MongoDB (GET /orders). They are turned into the
       shape the rest of this file uses: id, customer, address ...
    ====================================================== */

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
            const response = await fetch(API + "/users");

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

    async function loadOrdersFromDatabase() {
        try {
            const myName = String(await resolveMyName()).trim().toLowerCase();

            const response = await fetch(API + "/orders");
            if (!response.ok) throw new Error("Could not load orders.");

            const databaseOrders = await response.json();
            if (!Array.isArray(databaseOrders)) throw new Error("Orders API did not return an array.");

            orders = databaseOrders.map(function (o) {
                return {
                    id: o.orderNumber,
                    status: o.status,
                    type: o.type,
                    returnMode: o.returnMode || "pick-up",
                    customer: o.customer || { name: "", contact: "" },
                    address: o.address || "",
                    createdAt: o.createdAt,
                    pickupAt: o.pickupAt || null,
                    price: o.price,
                    processedBy: o.processedBy || null,
                    pickedUpBy: o.pickedUpBy || null,
                    // only deliveries made by the person who is logged in count as "mine"
                    deliveredBy: o.deliveredBy &&
                        String(o.deliveredBy.name || "").trim().toLowerCase() === myName
                        ? o.deliveredBy
                        : null
                };
            });

            render();

        } catch (error) {
            console.error("LOGISTICS DASHBOARD ERROR:", error);
        }
    }

    function isToday(iso) {
        const d = new Date(iso);
        const now = new Date();

        return d.getFullYear() === now.getFullYear() &&
            d.getMonth() === now.getMonth() &&
            d.getDate() === now.getDate();
    }

    function formatMoney(amount) {
        return "\u20B1" + Number(amount).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
    }

    function formatTime(iso) {
        return new Date(iso).toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" });
    }

    function formatDay(iso) {
        const d = new Date(iso);
        return d.toLocaleDateString("en-US", { month: "short", day: "numeric" }) + " \u00b7 " + formatTime(iso);
    }

    function byTime(getTime) {
        return function (a, b) { return new Date(getTime(a)) - new Date(getTime(b)); };
    }


    /* =====================================================
       LISTS
    ====================================================== */

    // one row: name, address, and a time tag. Text is set with textContent.
    function fillList(listEl, items, emptyText) {
        listEl.innerHTML = "";

        if (items.length === 0) {
            const empty = document.createElement("li");
            empty.className = "task-empty";
            empty.textContent = emptyText;
            listEl.appendChild(empty);
            return;
        }

        items.slice(0, LIST_LIMIT).forEach(function (item) {
            const li = document.createElement("li");
            li.className = "task-item";
            li.innerHTML = '<div><strong></strong><span></span></div><em></em>';

            li.querySelector("strong").textContent = item.title;
            li.querySelector("span").textContent = item.detail;
            li.querySelector("em").textContent = item.tag;

            listEl.appendChild(li);
        });
    }


    /* =====================================================
       RENDER
    ====================================================== */

    function render() {
        // pick-ups still to collect, earliest requested time first
        const pending = orders.filter(function (o) {
            return o.status === "processing" && o.type === "pick-up" && !o.pickedUpBy;
        }).sort(byTime(function (o) { return o.pickupAt || o.createdAt; }));

        // deliveries waiting, oldest first
        const deliveries = orders.filter(function (o) {
            return o.status === "ready" && o.returnMode === "delivery";
        }).sort(byTime(function (o) { return o.processedBy ? o.processedBy.at : o.createdAt; }));

        // delivered today by this logistics person
        const deliveredToday = orders.filter(function (o) {
            return o.status === "paid" && o.deliveredBy && isToday(o.deliveredBy.at);
        });

        const collected = deliveredToday.reduce(function (sum, o) { return sum + (Number(o.price) || 0); }, 0);

        kpiPickups.textContent = pending.length;
        kpiPickupsNote.textContent = pending.length
            ? "Next: " + formatDay(pending[0].pickupAt || pending[0].createdAt)
            : "All collected";
        kpiReady.textContent = deliveries.length;
        kpiDelivered.textContent = deliveredToday.length;
        kpiCollected.textContent = formatMoney(collected);

        pickupCount.textContent = pending.length;
        deliveryCount.textContent = deliveries.length;

        fillList(pickupList, pending.map(function (o) {
            return {
                title: o.id + " \u00b7 " + o.customer.name,
                detail: o.address,
                tag: formatDay(o.pickupAt || o.createdAt)
            };
        }), "No pick-ups waiting.");

        fillList(deliveryList, deliveries.map(function (o) {
            return {
                title: o.id + " \u00b7 " + o.customer.name,
                detail: o.address,
                tag: o.price != null ? formatMoney(o.price) : "\u2014"
            };
        }), "No deliveries waiting.");
    }

    // new orders: when the bell notices them, when the tab is opened again, and regularly
    document.addEventListener("rhajj-orders-changed", loadOrdersFromDatabase);

    document.addEventListener("visibilitychange", function () {
        if (!document.hidden) loadOrdersFromDatabase();
    });

    setInterval(function () {
        if (!document.hidden) loadOrdersFromDatabase();
    }, REFRESH_MS);

    loadOrdersFromDatabase();

});
