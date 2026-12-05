/* =========================================================
   RHAJJ LAUNDRY SHOP
   ADMIN DASHBOARD NUMBERS
   Every number on this page is counted from MongoDB:
     orders  -> GET /orders
     clients -> GET /users
   (sidebar, header, bell and profile live in dashboard.js)
========================================================= */

document.addEventListener("DOMContentLoaded", function () {

    const API = "";
    const REFRESH_MS = 30000;

    const byId = function (id) { return document.getElementById(id); };

    const els = {
        revenue: byId("kpiRevenue"),
        active: byId("kpiActive"),
        pending: byId("kpiPending"),
        pickup: byId("kpiPickup"),
        delivery: byId("kpiDelivery"),
        clients: byId("kpiClients"),
        service: byId("serviceCount")
    };

    function isToday(iso) {
        const d = new Date(iso);
        const now = new Date();

        return d.getFullYear() === now.getFullYear() &&
            d.getMonth() === now.getMonth() &&
            d.getDate() === now.getDate();
    }

    function money(amount) {
        return "\u20B1" + Number(amount).toLocaleString("en-US", { minimumFractionDigits: 0, maximumFractionDigits: 2 });
    }

    function setText(el, text) {
        if (el) el.textContent = text;
    }

    function showNumbers(orders, users) {
        // money received today = payments recorded today
        const revenue = orders
            .filter(function (o) {
                return o.status === "paid" && o.payment && isToday(o.payment.at || o.updatedAt);
            })
            .reduce(function (sum, o) { return sum + (Number(o.price) || 0); }, 0);

        const active = orders.filter(function (o) {
            return o.status === "request" || o.status === "processing" || o.status === "ready";
        }).length;

        // the same two rules the logistics page uses
        const pickups = orders.filter(function (o) {
            return o.status === "processing" && o.type === "pick-up" && !o.pickedUpBy;
        }).length;

        const deliveries = orders.filter(function (o) {
            return o.status === "ready" && o.returnMode === "delivery";
        }).length;

        const clients = users.filter(function (u) {
            return u.role === "client" && !u.archived;
        }).length;

        setText(els.revenue, money(revenue));
        setText(els.active, active);
        setText(els.pending, pickups + deliveries);
        setText(els.pickup, pickups);
        setText(els.delivery, deliveries);
        setText(els.clients, clients);
        setText(els.service, orders.length);
    }

    function showUnavailable() {
        Object.keys(els).forEach(function (key) { setText(els[key], "\u2014"); });
    }

    async function load() {
        try {
            const responses = await Promise.all([
                fetch(API + "/orders"),
                fetch(API + "/users")
            ]);

            if (!responses[0].ok || !responses[1].ok) throw new Error("The server did not answer.");

            const orders = await responses[0].json();
            const users = await responses[1].json();

            if (!Array.isArray(orders) || !Array.isArray(users)) {
                throw new Error("The server did not return a list.");
            }

            showNumbers(orders, users);

        } catch (error) {
            console.error("ADMIN DASHBOARD ERROR:", error);
            showUnavailable();
        }
    }

    load();

    setInterval(function () {
        if (!document.hidden) load();
    }, REFRESH_MS);

    document.addEventListener("visibilitychange", function () {
        if (!document.hidden) load();
    });

    // the bell saw a new or changed order
    document.addEventListener("rhajj-orders-changed", load);

});
