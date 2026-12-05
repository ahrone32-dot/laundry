/* =========================================================
   RHAJJ LAUNDRY SHOP
   CLIENT PAGES: SHARED BASE
   Loaded after ../../admin/dashboard.js and before each page's own js.

   It gives every client page the same things:
     - who the logged-in client is, and the header profile menu
     - the sidebar (computer) and floating bottom navigation (phone)
     - reading and saving clients, orders and the shop data
     - the "Place an order" card (used by two pages)
     - the toast, modal closing, and small format helpers

   Pages use it through window.rhajjClient.
========================================================= */

(function () {
    "use strict";

    /* =====================================================
       SETTINGS
    ====================================================== */

    const CLIENTS_KEY = "rhajj.clients.v1";   // Client accounts page
    const ORDERS_KEY = "rhajj.orders.v1";     // Order Requests page
    const SHOP_KEY = "rhajj.shop.v1";         // Services and Pricing page

    // Preview only: which sample client is "logged in". Later this comes
    // from the login session. Add ?client=CLT-006 to any client page to try
    // another sample client (it is remembered for this browser tab).
    const PREVIEW_KEY = "rhajj.client.preview";
    const DEFAULT_CLIENT_ID = "CLT-002";

    const STAMPS_PER_CARD = 9;
    const TRANSACTIONS_PER_REWARD = STAMPS_PER_CARD + 1;

    // New order numbers start above the sample orders (the highest sample is RJ-1045)
    const FIRST_ORDER_NUMBER = 1045;

    const ITEM_LABELS = {
        clothes: "Assorted clothes",
        linens: "Linens and towels",
        comforter: "Comforter",
        general: "Laundry"          // old orders that only have a total
    };

    // The navigation, in one place. Both the sidebar and the phone bar are built from it.
    const NAV = [
        { key: "dashboard", label: "Dashboard",        icon: "icon-layout-dashboard", href: "../dashboard/dashboard.html" },
        { key: "services",  label: "Laundry services", icon: "icon-washing-machine",  href: "../services/services.html" },
        { key: "orders",    label: "Orders",           icon: "icon-clipboard-list",   href: "../orders/orders.html" },
        { key: "loyalty",   label: "Loyalty stamps",   icon: "icon-gift",             href: "../loyaltyCard/loyalty.html" },
        { key: "reports",   label: "Reports",          icon: "icon-chart-column",     href: "../reports/reports.html" },
        { key: "settings",  label: "Settings",         icon: "icon-settings",         href: "../settings/settings.html" }
    ];


    /* =====================================================
       SMALL HELPERS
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

    function formatDateTime(iso) {
        const date = new Date(iso);
        if (isNaN(date.getTime())) return "-";
        return formatDate(iso) + ", " + formatTime(iso);
    }

    function formatKg(kg) {
        return (Math.round(Number(kg) * 100) / 100) + " kg";
    }

    function itemLabel(key) {
        return ITEM_LABELS[key] || ITEM_LABELS.general;
    }

    // only pictures we created ourselves (data URLs)
    function isSafeImage(src) {
        return typeof src === "string" && /^data:image\/(jpeg|png|webp);base64,/.test(src);
    }

    function readJson(key) {
        try {
            return JSON.parse(localStorage.getItem(key));
        } catch (error) {
            return null;
        }
    }

    function writeJson(key, value) {
        try {
            localStorage.setItem(key, JSON.stringify(value));
            return true;
        } catch (error) {
            return false;       // storage full or blocked
        }
    }

    function daysAgo(days, hour, minute) {
        const d = new Date();
        d.setDate(d.getDate() - days);
        d.setHours(hour, minute, 0, 0);
        return d.toISOString();
    }


    /* =====================================================
       CLIENTS
       The list is the one the Client accounts page saves.
       The fallback is made-up sample data, used only until that
       page has saved its list. INTEGRATION POINT: replace with
       GET /api/me (the server reads the client from the session).
    ====================================================== */

    const FALLBACK_CLIENTS = [
        { id: "CLT-001", firstName: "Elena",    lastName: "Cabanilla", username: "ecabanilla", contact: "0917 402 3381", email: "elena.c@gmail.com",   address: "12 Rizal St., Brgy. Anonang, Caoayan, Ilocos Sur",        lat: 17.5521, lng: 120.3862, locationSource: "client", locationUpdatedAt: "2026-08-15T10:12:00", locationAccuracy: 18,   gpsStatus: null,       openingStamps: 4, dateAdded: "2026-08-14T09:00:00", archived: false, dateArchived: null },
        { id: "CLT-002", firstName: "Roberto",  lastName: "Quilab",    username: "rquilab",    contact: "0928 115 6672", email: "",                    address: "45 Mabini St., Brgy. Nansuagao, Caoayan, Ilocos Sur",     lat: null,    lng: null,     locationSource: null,     locationUpdatedAt: null,                  locationAccuracy: null, gpsStatus: "pending",  openingStamps: 0, dateAdded: "2026-08-30T10:30:00", archived: false, dateArchived: null },
        { id: "CLT-003", firstName: "Grace",    lastName: "Ancheta",   username: "gancheta",   contact: "0905 887 2204", email: "grace.a@yahoo.com",   address: "7 Quezon Ave., Brgy. Poblacion, Caoayan, Ilocos Sur",     lat: 17.5503, lng: 120.3845, locationSource: "admin",  locationUpdatedAt: "2026-09-05T08:15:00", locationAccuracy: null, gpsStatus: null,       openingStamps: 9, dateAdded: "2026-09-05T08:15:00", archived: false, dateArchived: null },
        { id: "CLT-004", firstName: "Danilo",   lastName: "Corpuz",    username: "dcorpuz",    contact: "0933 540 1197", email: "",                    address: "Purok 3, Brgy. Villamar, Caoayan, Ilocos Sur",            lat: null,    lng: null,     locationSource: null,     locationUpdatedAt: null,                  locationAccuracy: null, gpsStatus: "declined", openingStamps: 2, dateAdded: "2026-09-18T13:45:00", archived: true,  dateArchived: "2026-10-28T16:00:00" },
        { id: "CLT-005", firstName: "Teresita", lastName: "Domingo",   username: "tdomingo",   contact: "0919 663 4408", email: "tess.d@gmail.com",    address: "88 Burgos St., Brgy. Anonang, Caoayan, Ilocos Sur",       lat: 17.5534, lng: 120.3827, locationSource: "client", locationUpdatedAt: "2026-10-02T09:30:00", locationAccuracy: 25,   gpsStatus: null,       openingStamps: 7, dateAdded: "2026-10-01T11:20:00", archived: false, dateArchived: null },
        { id: "CLT-006", firstName: "Francis",  lastName: "Abad",      username: "fabad",      contact: "0916 220 7745", email: "",                    address: "21 Del Pilar St., Brgy. Poblacion, Caoayan, Ilocos Sur",  lat: null,    lng: null,     locationSource: null,     locationUpdatedAt: null,                  locationAccuracy: null, gpsStatus: "pending",  openingStamps: 0, dateAdded: "2026-10-12T15:05:00", archived: false, dateArchived: null },
        { id: "CLT-007", firstName: "Marites",  lastName: "Gaerlan",   username: "mgaerlan",   contact: "0947 318 9920", email: "marites.g@gmail.com", address: "Purok 1, Brgy. Nansuagao, Caoayan, Ilocos Sur",           lat: 17.5451, lng: 120.3808, locationSource: "staff",  locationUpdatedAt: "2026-10-24T11:00:00", locationAccuracy: null, gpsStatus: null,       openingStamps: 5, dateAdded: "2026-10-23T09:40:00", archived: true,  dateArchived: "2026-11-03T10:20:00" },
        { id: "CLT-008", firstName: "Bryan",    lastName: "Valdez",    username: "bvaldez",    contact: "0926 774 5016", email: "",                    address: "33 Luna St., Brgy. Villamar, Caoayan, Ilocos Sur",        lat: null,    lng: null,     locationSource: null,     locationUpdatedAt: null,                  locationAccuracy: null, gpsStatus: "declined", openingStamps: 1, dateAdded: "2026-11-04T14:10:00", archived: false, dateArchived: null }
    ];

    function loadClients() {
        const saved = readJson(CLIENTS_KEY);
        return Array.isArray(saved) && saved.length ? saved : FALLBACK_CLIENTS;
    }

    const accounts = loadClients();

    function pickClient() {
        let wanted = null;

        try {
            wanted = new URLSearchParams(window.location.search).get("client");
            if (wanted) sessionStorage.setItem(PREVIEW_KEY, wanted);
            else wanted = sessionStorage.getItem(PREVIEW_KEY);
        } catch (error) {
            // blocked storage: use the default sample client
        }

        wanted = wanted || DEFAULT_CLIENT_ID;

        return accounts.find(function (a) { return a.id === wanted && !a.archived; })
            || accounts.find(function (a) { return !a.archived; })
            || accounts[0];
    }

    let me = pickClient();

    async function loadLoggedInClient() {
    try {
        const sessionText =
            sessionStorage.getItem("rhajj.session");

        const session =
            sessionText
                ? JSON.parse(sessionText)
                : null;

        if (
            !session ||
            !session.id ||
            session.role !== "client"
        ) {
            throw new Error(
                "No logged-in client session was found."
            );
        }

        const response = await fetch(
            "/users"
        );

        if (!response.ok) {
            throw new Error(
                "Could not load the client account."
            );
        }

        const users =
            await response.json();

        const user =
            users.find(function (item) {
                return (
                    String(item._id) ===
                    String(session.id)
                );
            });

        if (!user) {
            throw new Error(
                "The logged-in client account was not found."
            );
        }

        if (user.archived) {
            // archived while logged in: back to the login page
            try {
                sessionStorage.removeItem("rhajj.session");
                sessionStorage.removeItem("rhajj.client.preview");
            } catch (storageError) { /* ignore */ }

            window.location.replace("/login/login.html?archived=1");

            throw new Error(
                "This client account is archived."
            );
        }

        const nameParts =
            String(user.fullname || "")
                .trim()
                .split(" ");

        const mongoClientNumber =
            users
                .filter(function (item) {
                    return item.role === "client";
                })
                .findIndex(function (item) {
                    return (
                        String(item._id) ===
                        String(user._id)
                    );
                }) + 1;

        const realClient = {

    mongoId:
        user._id,

    id:
        "CLT-" +
        String(
            mongoClientNumber > 0
                ? mongoClientNumber
                : 1
        ).padStart(3, "0"),

    firstName:
        nameParts[0] || "",

    lastName:
        nameParts.slice(1).join(" "),

    username:
        user.username || "",

    contact:
        user.contact || "",

    email:
        user.email || "",

    address:
        user.address || "",

    lat:
        user.latitude ?? null,

    lng:
        user.longitude ?? null,

    locationSource:
        user.locationSource || null,

    locationUpdatedAt:
        user.locationUpdatedAt || null,

    locationAccuracy:
        user.locationAccuracy || null,

    gpsStatus:
        user.latitude != null &&
        user.longitude != null
            ? null
            : (
                user.gpsStatus ||
                "pending"
            ),

    openingStamps:
        user.openingStamps || 0,

    dateAdded:
        user.createdAt ||
        new Date().toISOString(),

    archived:
        Boolean(user.archived),

    dateArchived:
        user.dateArchived || null
};


/*
 * Update the existing object instead of
 * replacing it.
 */
Object.keys(me).forEach(
    function (key) {
        delete me[key];
    }
);

Object.assign(
    me,
    realClient
);

        window.rhajjClient.me = me;
        window.rhajjClient.clientId = me.id;

        fillHeader();

        document.dispatchEvent(
            new CustomEvent(
                "rhajj-client-loaded",
                {
                    detail: me
                }
            )
        );

        return true;

    } catch (error) {
        console.error(
            "CLIENT PROFILE ERROR:",
            error
        );

        showToast(
            "Could not load profile: " +
            error.message,
            true
        );

        return false;
    }
}

    function saveClients() {
        return writeJson(CLIENTS_KEY, accounts);
    }

    function hasPin(record) {
        return record.lat != null && record.lng != null;
    }

    function fullName(record) {
        return (record.firstName + " " + record.lastName).trim();
    }

    // The client chose not to share GPS (same rule as the Client accounts page:
    // a client who already has a pin cannot be marked as declined).
    function setGpsStatus(status) {
        if (hasPin(me)) return false;
        if (status !== "declined" && status !== "pending") return false;

        me.gpsStatus = status;
        saveClients();

        // also save it in MongoDB (PATCH /users/:id on the server)
        if (me.mongoId) {
            fetch("/users/" + encodeURIComponent(me.mongoId), {
                method: "PATCH",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ gpsStatus: status })
            }).catch(function (error) {
                console.warn("Could not save GPS choice to the database:", error);
            });
        }

        return true;
    }


    /* =====================================================
       ORDERS
       Every change reloads the whole list first, changes one order,
       and saves, so a change made by staff in the meantime is never lost.
       INTEGRATION POINT: replace with /api/me/orders calls.
    ====================================================== */

    function loadOrders() {
        const saved = readJson(ORDERS_KEY);
        return Array.isArray(saved) ? saved : [];
    }

    function saveOrders(list) {
        return writeJson(ORDERS_KEY, list);
    }

    // Orders loaded from MongoDB by a page. While this is null, the old
    // localStorage orders are used (preview mode only).
    let serverOrders = null;

    function setServerOrders(list) {
        serverOrders = Array.isArray(list) ? list : [];
    }

    function myOrders() {
        if (serverOrders !== null) return serverOrders;
        return loadOrders().filter(function (o) { return o.customerId === me.id; });
    }

    function nextOrderId(list) {
        let highest = FIRST_ORDER_NUMBER;

        list.forEach(function (o) {
            const n = parseInt(String(o.id).replace(/\D/g, ""), 10);
            if (Number.isFinite(n) && n > highest) highest = n;
        });

        return "RJ-" + (highest + 1);
    }

    function addOrder(order) {
        const list = loadOrders();
        order.id = nextOrderId(list);
        list.push(order);
        return saveOrders(list) ? order : null;
    }

    // change one order by number; returns false if it is missing, already paid, or not saved
    function updateOrder(id, change) {
        const list = loadOrders();
        const order = list.find(function (o) { return o.id === id && o.customerId === me.id; });

        if (!order || order.status === "paid" || order.status === "declined" || order.status === "cancelled") return false;

        change(order);
        return saveOrders(list);
    }


    /* =====================================================
       SHOP (services, prices, hours, rules)
       Same shape the Services and Pricing page saves.
       INTEGRATION POINT: replace with a public GET /api/shop.
    ====================================================== */

    const DAY_NAMES = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];

    function defaultHours() {
        return DAY_NAMES.map(function (day) {
            return { day: day, open: true, from: "07:00", to: "18:00" };
        });
    }

    // Sample shop, used only until the admin has saved the Services and Pricing page
    function defaultShop() {
        const now = new Date().toISOString();

        return {
            version: 1,
            updatedAt: now,
            hours: defaultHours(),
            services: [{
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
            }],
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
        const saved = readJson(SHOP_KEY);

        if (saved && Array.isArray(saved.services) && Array.isArray(saved.rules)) {
            saved.services = saved.services.filter(function (s) { return s.id !== "dry-clean"; });

            if (!Array.isArray(saved.hours) || saved.hours.length !== 7) saved.hours = defaultHours();

            if (saved.services.length) return saved;
        }

        return defaultShop();
    }

    /* ---------- operating hours ---------- */

    function minutesOf(hhmm) {
        const parts = String(hhmm).split(":");
        return Number(parts[0]) * 60 + Number(parts[1]);
    }

    // "07:00" becomes "7:00 AM"
    function timeLabel(hhmm) {
        const total = minutesOf(hhmm);
        if (!Number.isFinite(total)) return "";

        const h = Math.floor(total / 60);
        const m = total % 60;

        return (h % 12 === 0 ? 12 : h % 12) + ":" + (m < 10 ? "0" : "") + m + " " + (h < 12 ? "AM" : "PM");
    }

    function hoursLabel(day) {
        return day.open ? timeLabel(day.from) + " to " + timeLabel(day.to) : "Closed";
    }

    // Monday to Friday with the same hours become one line, and so on
    function groupHours(hours) {
        const groups = [];

        hours.forEach(function (d, index) {
            const label = hoursLabel(d);
            const last = groups[groups.length - 1];

            if (last && last.label === label) {
                last.end = index;
            } else {
                groups.push({ start: index, end: index, label: label, closed: !d.open });
            }
        });

        return groups.map(function (g) {
            const first = hours[g.start].day;
            const lastDay = hours[g.end].day;
            const days = g.start === g.end ? first : (g.end - g.start === 1 ? first + " and " + lastDay : first + " to " + lastDay);

            return { days: days, label: g.label, closed: g.closed };
        });
    }

    function dayOf(hours, date) {
        return hours[(date.getDay() + 6) % 7];
    }

    function shopStatus(hours, now) {
        const at = now || new Date();
        const day = dayOf(hours, at);
        const minutes = at.getHours() * 60 + at.getMinutes();

        if (day.open && minutes >= minutesOf(day.from) && minutes < minutesOf(day.to)) {
            return { open: true, text: "Open now \u00b7 until " + timeLabel(day.to) };
        }

        if (day.open && minutes < minutesOf(day.from)) {
            return { open: false, text: "Closed now \u00b7 opens at " + timeLabel(day.from) };
        }

        return { open: false, text: "Closed now" };
    }

    // empty text means the pick-up time is fine
    function checkPickupTime(date, hours, now) {
        const at = now || new Date();

        if (!(date instanceof Date) || isNaN(date.getTime())) return "Choose a pick-up date and time.";
        if (date.getTime() < at.getTime()) return "Choose a time that has not passed yet.";

        const day = dayOf(hours, date);
        if (!day.open) return "We are closed on " + day.day + "s. Please choose another day.";

        const minutes = date.getHours() * 60 + date.getMinutes();
        if (minutes < minutesOf(day.from) || minutes > minutesOf(day.to)) {
            return "On " + day.day + "s we are open " + hoursLabel(day) + ". Choose a time within those hours.";
        }

        return "";
    }

    // the first sensible pick-up time: about an hour from now, inside opening hours
    function suggestPickup(hours, now) {
        const start = new Date((now || new Date()).getTime() + 60 * 60 * 1000);
        start.setMinutes(Math.ceil(start.getMinutes() / 15) * 15, 0, 0);

        for (let i = 0; i < 8; i++) {
            const candidate = new Date(start.getTime());
            candidate.setDate(candidate.getDate() + i);

            const day = dayOf(hours, candidate);
            if (!day.open) continue;

            const minutes = candidate.getHours() * 60 + candidate.getMinutes();
            const from = minutesOf(day.from);
            const to = minutesOf(day.to);

            if (i > 0 || minutes < from) {
                candidate.setHours(Math.floor(from / 60), from % 60, 0, 0);
                return candidate;
            }

            if (minutes <= to) return candidate;
        }

        return start;
    }

    // value for <input type="datetime-local"> in the device's own time
    function toLocalInput(date) {
        const pad = function (n) { return (n < 10 ? "0" : "") + n; };

        return date.getFullYear() + "-" + pad(date.getMonth() + 1) + "-" + pad(date.getDate()) +
            "T" + pad(date.getHours()) + ":" + pad(date.getMinutes());
    }


    /* =====================================================
       PAID ORDERS (reports and loyalty stamps)
       The client's real paid orders, plus a few made-up sample ones
       for the sample clients so the pages are not empty.
       A real paid order replaces a sample with the same number.
       The sample list is the same one the admin Reports page uses.
    ====================================================== */

    function staffPerson(name) { return { role: "staff", name: name }; }
    const ADMIN_PERSON = { role: "admin", name: "Admin Name" };

    // [orderId, daysAgo, hour, minute, clientId, type, items [[type, kg, price]], payment mode, method, acceptedBy, processedBy]
    const SAMPLE_PAID = [
        ["RJ-1018", 0, 14, 10, "CLT-008", "walk-in", [["clothes", 3, 150]],                                          "cash",     null,            staffPerson("Liza Bautista"),     staffPerson("Liza Bautista")],
        ["RJ-1017", 0, 10, 30, "CLT-001", "pick-up", [["clothes", 4, 200], ["linens", 1.5, 75]],                     "cashless", "GCash",         ADMIN_PERSON,                     staffPerson("Maria Santos")],
        ["RJ-1016", 1, 16, 45, "CLT-002", "pick-up", [["clothes", 6, 300]],                                          "cash",     null,            staffPerson("Ana Reyes"),         staffPerson("Ana Reyes")],
        ["RJ-1014", 2, 15, 5,  "CLT-003", "pick-up", [["clothes", 5, 250], ["linens", 2, 100], ["comforter", 1, 50]], "cashless", "Bank transfer", staffPerson("Maria Santos"),      staffPerson("Maria Santos")],
        ["RJ-1013", 3, 11, 40, "CLT-005", "pick-up", [["clothes", 6.5, 325]],                                        "cash",     null,            ADMIN_PERSON,                     staffPerson("Patrick Tolentino")],
        ["RJ-1011", 5, 10, 0,  "CLT-006", "pick-up", [["clothes", 3.5, 175]],                                        "cash",     null,            staffPerson("Mark Villanueva"),   staffPerson("Mark Villanueva")],
        ["RJ-1010", 6, 17, 30, "CLT-008", "pick-up", [["clothes", 5, 250], ["comforter", 2, 100]],                   "cashless", "GCash",         staffPerson("Ana Reyes"),         ADMIN_PERSON],
        ["RJ-1009", 8, 12, 25, "CLT-005", "walk-in", [["clothes", 3, 150], ["linens", 2, 100]],                      "cash",     null,            staffPerson("Maria Santos"),      staffPerson("Maria Santos")],
        ["RJ-1008", 10, 9, 50, "CLT-001", "pick-up", [["clothes", 7.5, 375]],                                        "cashless", "Bank transfer", ADMIN_PERSON,                     staffPerson("John Dela Cruz")],
        ["RJ-1007", 12, 14, 35, "CLT-002", "pick-up", [["clothes", 6, 300], ["linens", 1.5, 75], ["comforter", 1.5, 75]], "cash", null,          staffPerson("Patrick Tolentino"), staffPerson("Patrick Tolentino")],
        ["RJ-1006", 15, 11, 5, "CLT-003", "walk-in", [["comforter", 2.5, 125]],                                      "cash",     null,            staffPerson("Mark Villanueva"),   staffPerson("Mark Villanueva")],
        ["RJ-1005", 18, 16, 15, "CLT-005", "pick-up", [["clothes", 6, 300]],                                         "cashless", "GCash",         staffPerson("Liza Bautista"),     ADMIN_PERSON],
        ["RJ-1004", 22, 10, 45, "CLT-003", "pick-up", [["clothes", 4.5, 225], ["linens", 1, 50]],                    "cash",     null,            staffPerson("Ana Reyes"),         staffPerson("Ana Reyes")],
        ["RJ-1003", 27, 13, 0,  "CLT-006", "walk-in", [["clothes", 4.5, 225]],                                       "cash",     null,            staffPerson("John Dela Cruz"),    staffPerson("John Dela Cruz")],
        ["RJ-1002", 33, 9, 30,  "CLT-001", "pick-up", [["clothes", 5, 250]],                                         "cash",     null,            ADMIN_PERSON,                     staffPerson("Maria Santos")],
        ["RJ-1001", 40, 15, 20, "CLT-006", "pick-up", [["clothes", 3, 150]],                                         "cashless", "GCash",         staffPerson("Patrick Tolentino"), staffPerson("Patrick Tolentino")]
    ];

    function sumOf(items, field) {
        return items.reduce(function (sum, i) { return sum + (Number(i[field]) || 0); }, 0);
    }

    function samplePaidOrders() {
        return SAMPLE_PAID.filter(function (s) { return s[4] === me.id; }).map(function (s) {
            const items = s[6].map(function (i) { return { key: i[0], kg: i[1], price: i[2] }; });

            return {
                id: s[0],
                date: daysAgo(s[1], s[2], s[3]),
                customerId: me.id,
                customer: { name: fullName(me), contact: me.contact },
                address: me.address,
                type: s[5],
                returnMode: null,
                items: items,
                kg: sumOf(items, "kg"),
                total: sumOf(items, "price"),
                paymentMode: s[7],
                paymentMethod: s[8],
                acceptedBy: s[9],
                processedBy: s[10],
                pickedUpBy: null,
                deliveredBy: null,
                sample: true
            };
        });
    }

    function realPaidOrders() {
        return myOrders().filter(function (o) {
            return o.status === "paid";
        }).map(function (o) {
            const pay = o.payment || {};
            // an old order that only has a total shows as "Laundry"
            const items = Array.isArray(o.items)
                ? o.items
                : (o.kg != null || o.price != null ? [{ key: "general", kg: o.kg, price: o.price }] : []);

            return {
                id: o.id,
                date: pay.at || o.updatedAt || o.createdAt,
                customerId: o.customerId,
                customer: o.customer || { name: fullName(me), contact: me.contact },
                address: o.address,
                type: o.type,
                returnMode: o.returnMode || null,
                items: items,
                kg: o.kg || 0,
                total: o.price || 0,
                paymentMode: pay.mode || null,
                paymentMethod: pay.method || null,
                acceptedBy: o.acceptedBy || null,
                processedBy: o.processedBy || null,
                pickedUpBy: o.pickedUpBy || null,
                deliveredBy: o.deliveredBy || null,
                sample: false
            };
        });
    }

    // newest first
    function paidOrders() {
        const real = realPaidOrders();
        const realIds = real.map(function (o) { return o.id; });

        // real MongoDB account: never mix in the made-up sample orders
        const samples = serverOrders !== null ? [] : samplePaidOrders().filter(function (o) {
            return realIds.indexOf(o.id) === -1;
        });

        return real.concat(samples).sort(function (a, b) {
            return new Date(b.date) - new Date(a.date);
        });
    }


    /* =====================================================
       LOYALTY
       Same rule as the admin Rewards page: paper-card stamps first, then
       paid orders in date order. Every 10th transaction is the free-wash
       claim and earns no stamp.
    ====================================================== */

    function cleanStamps(value) {
        const n = parseInt(value, 10);
        if (!Number.isFinite(n) || n < 0) return 0;
        return Math.min(n, STAMPS_PER_CARD);
    }

    function loyalty() {
        const orders = paidOrders().sort(function (a, b) {
            return new Date(a.date) - new Date(b.date);
        });

        const paperCount = cleanStamps(me.openingStamps);

        // paper stamps were earned before the first system order
        let paperTime = new Date(me.dateAdded).getTime();
        if (!Number.isFinite(paperTime)) paperTime = Date.now();
        if (orders.length) paperTime = Math.min(paperTime, new Date(orders[0].date).getTime());
        const paperDate = new Date(paperTime).toISOString();

        const entries = [];
        for (let i = 0; i < paperCount; i++) entries.push({ orderId: null, date: paperDate });
        orders.forEach(function (o) { entries.push({ orderId: o.id, date: o.date }); });

        const transactions = entries.map(function (entry, index) {
            return {
                orderId: entry.orderId,
                date: entry.date,
                type: (index + 1) % TRANSACTIONS_PER_REWARD === 0 ? "free-wash" : "stamp"
            };
        });

        const stamps = transactions.filter(function (t) { return t.type === "stamp"; });
        const claims = transactions.filter(function (t) { return t.type === "free-wash"; });

        return {
            transactions: transactions,
            totalTransactions: transactions.length,
            stamps: stamps,
            totalStamps: stamps.length,
            paperStamps: stamps.filter(function (s) { return s.orderId == null; }).length,
            claims: claims,
            completed: claims.length,
            progress: Math.max(0, Math.min(STAMPS_PER_CARD, stamps.length - claims.length * STAMPS_PER_CARD))
        };
    }


    /* =====================================================
       TOAST AND MODALS
    ====================================================== */

    let toastTimer = null;

    function showToast(message, isError) {
        let toast = document.getElementById("toast");

        if (!toast) {
            toast = document.createElement("div");
            toast.id = "toast";
            toast.className = "toast";
            toast.setAttribute("role", "status");
            document.body.appendChild(toast);
        }

        toast.className = "toast" + (isError ? " error" : "");
        toast.innerHTML = '<i class="' + (isError ? "icon-circle-alert" : "icon-circle-check") + '"></i><span></span>';
        toast.querySelector("span").textContent = message;
        toast.hidden = false;

        clearTimeout(toastTimer);
        toastTimer = setTimeout(function () { toast.hidden = true; }, 3000);
    }

    function openBackdrop(backdrop) {
        backdrop.hidden = false;
        document.body.classList.add("modal-open");
    }

    function closeBackdrop(backdrop) {
        backdrop.hidden = true;

        const stillOpen = document.querySelectorAll(".backdrop:not([hidden])").length > 0;
        if (!stillOpen) document.body.classList.remove("modal-open");
    }

    // a click on the dark area, or Esc, closes the top modal
    document.addEventListener("mousedown", function (event) {
        if (event.target && event.target.classList && event.target.classList.contains("backdrop")) {
            closeBackdrop(event.target);
        }
    });

    document.addEventListener("keydown", function (event) {
        if (event.key !== "Escape") return;

        const open = document.querySelectorAll(".backdrop:not([hidden])");
        if (open.length) closeBackdrop(open[open.length - 1]);
    });


    /* =====================================================
       PLACE AN ORDER CARD
       Used by the Laundry services page and the Orders page.
       It makes a pick-up request. The shop accepts it from the
       Order Requests page, and staff fill in weight and price later.
    ====================================================== */

    let orderModal = null;      // the elements, built the first time they are needed
    let orderCallback = null;

    function buildOrderModal() {
        const backdrop = document.createElement("div");
        backdrop.className = "backdrop";
        backdrop.hidden = true;

        backdrop.innerHTML =
            '<form class="modal" id="orderForm" role="dialog" aria-modal="true" aria-labelledby="orderTitle" novalidate>' +
                '<header class="modal-head">' +
                    '<div class="card-icon"><i class="icon-shopping-bag"></i></div>' +
                    '<div><h3 id="orderTitle">Place an order</h3><p>Check the details, then confirm.</p></div>' +
                    '<button type="button" class="icon-btn" data-order="close" aria-label="Close"><i class="icon-x"></i></button>' +
                '</header>' +
                '<div class="modal-body">' +
                    '<div>' +
                        '<strong id="orderService" class="label"></strong>' +
                        '<span class="field-hint" id="orderTurnaround"></span>' +
                        '<ul class="price-lines" id="orderPrices"></ul>' +
                    '</div>' +
                    '<div class="summary-rows">' +
                        '<div class="summary-row"><i class="icon-map-pin"></i><div><span id="orderAddress"></span><span class="muted" id="orderPin"></span></div></div>' +
                        '<div class="summary-row"><i class="icon-phone"></i><div><span id="orderContact"></span></div></div>' +
                    '</div>' +
                    '<div class="field" id="orderTimeField">' +
                        '<label for="orderTime">Pick-up date and time</label>' +
                        '<input type="datetime-local" id="orderTime" required>' +
                        '<span class="field-hint" id="orderHours"></span>' +
                        '<span class="field-error" id="orderTimeError" role="alert"></span>' +
                    '</div>' +
                    '<div class="field">' +
                        '<span class="label" id="orderModeLabel">When it is done</span>' +
                        '<div class="choices" role="radiogroup" aria-labelledby="orderModeLabel">' +
                            '<label class="choice"><input type="radio" name="orderMode" value="pick-up" checked><span><i class="icon-store"></i>I will pick it up at the shop</span></label>' +
                            '<label class="choice"><input type="radio" name="orderMode" value="delivery"><span><i class="icon-truck"></i>Deliver it to my address</span></label>' +
                        '</div>' +
                    '</div>' +
                    '<p class="field-hint" style="margin-top:14px">The shop weighs your laundry and fills in the weight and price. You will see them on the Orders page.</p>' +
                '</div>' +
                '<footer class="modal-foot">' +
                    '<button type="button" class="btn btn-ghost" data-order="close">Cancel</button>' +
                    '<button type="submit" class="btn btn-primary"><i class="icon-check"></i><span>Confirm order</span></button>' +
                '</footer>' +
            '</form>';

        document.body.appendChild(backdrop);

        const els = {
            backdrop: backdrop,
            form: backdrop.querySelector("#orderForm"),
            service: backdrop.querySelector("#orderService"),
            turnaround: backdrop.querySelector("#orderTurnaround"),
            prices: backdrop.querySelector("#orderPrices"),
            address: backdrop.querySelector("#orderAddress"),
            pin: backdrop.querySelector("#orderPin"),
            contact: backdrop.querySelector("#orderContact"),
            time: backdrop.querySelector("#orderTime"),
            timeField: backdrop.querySelector("#orderTimeField"),
            timeError: backdrop.querySelector("#orderTimeError"),
            hours: backdrop.querySelector("#orderHours")
        };

        backdrop.addEventListener("click", function (event) {
            const target = event.target.closest ? event.target.closest("[data-order]") : null;
            if (target && target.dataset.order === "close") closeBackdrop(backdrop);
        });

        els.time.addEventListener("input", function () { setTimeError(els, ""); });
        els.form.addEventListener("submit", async function (event) {
        event.preventDefault();

        // ignore extra clicks while one order is already being sent
        if (els.sending) return;
        els.sending = true;

        const sendButton = els.form.querySelector('button[type="submit"]');
        if (sendButton) sendButton.disabled = true;

        try {
            await submitOrder(els);
        } finally {
            els.sending = false;
            if (sendButton) sendButton.disabled = false;
        }
        });

        return els;
    }

    function setTimeError(els, message) {
        els.timeError.textContent = message;
        els.timeField.classList.toggle("invalid", Boolean(message));
    }

    function chosenMode(els) {
        const checked = els.form.querySelector('input[name="orderMode"]:checked');
        return checked && checked.value === "delivery" ? "delivery" : "pick-up";
    }

    async function submitOrder(els) {
    const shop = loadShop();

    const service = shop.services.find(function (s) {
        return s.available !== false;
    });

    if (!service) {
        closeBackdrop(els.backdrop);

        showToast(
            "Ordering is not available right now.",
            true
        );

        return;
    }

    const when = new Date(els.time.value);

    const problem = checkPickupTime(
        when,
        shop.hours
    );

    if (problem) {
        setTimeError(els, problem);
        els.time.focus();
        return;
    }

    try {
        /*
         * Read the real logged-in account.
         * login.js saves the MongoDB user ID in rhajj.session.
         */
        const sessionText =
            sessionStorage.getItem("rhajj.session");

        const session =
            sessionText
                ? JSON.parse(sessionText)
                : null;

        if (
            !session ||
            !session.id ||
            session.role !== "client"
        ) {
            throw new Error(
                "No logged-in client account was found."
            );
        }

        /*
         * Load the real client document from MongoDB.
         */
        const usersResponse = await fetch(
            "/users"
        );

        if (!usersResponse.ok) {
            throw new Error(
                "Could not load the client account."
            );
        }

        const users = await usersResponse.json();

        const currentUser = users.find(function (user) {
            return (
                String(user._id) ===
                String(session.id)
            );
        });

        if (!currentUser) {
            throw new Error(
                "The logged-in client was not found."
            );
        }

        if (currentUser.archived) {
            throw new Error(
                "This client account is archived."
            );
        }

        /*
         * Get existing orders before generating the next number.
         */
        const ordersResponse = await fetch(
            "/orders"
        );

        if (!ordersResponse.ok) {
            throw new Error(
                "Could not load existing orders."
            );
        }

        const existingOrders =
            await ordersResponse.json();

        let highest = 0;

        existingOrders.forEach(function (order) {
            const number = parseInt(
                String(order.orderNumber || "")
                    .replace(/\D/g, ""),
                10
            );

            if (
                Number.isFinite(number) &&
                number > highest
            ) {
                highest = number;
            }
        });

        const orderNumber =
            "RJ-" +
            String(highest + 1).padStart(4, "0");

        const name =
            String(currentUser.fullname || "")
                .trim();

        const response = await fetch(
            "/orders",
            {
                method: "POST",

                headers: {
                    "Content-Type":
                        "application/json"
                },

                body: JSON.stringify({
                    orderNumber: orderNumber,

                    status: "request",

                    type: "pick-up",

                    customerId:
                        currentUser._id,

                    customer: {
                        name: name,
                        contact:
                            currentUser.contact || ""
                    },

                    address:
                        currentUser.address || "",

                    latitude:
                        currentUser.latitude ?? null,

                    longitude:
                        currentUser.longitude ?? null,

                    pickupAt:
                        when.toISOString(),

                    returnMode:
                        chosenMode(els),

                    items: [],

                    kg: null,

                    price: null,

                    acceptedBy: null,

                    processedBy: null,

                    payment: null
                })
            }
        );

        const savedOrder =
            await response.json();

        if (!response.ok) {
            throw new Error(
                savedOrder.message ||
                "The order could not be saved."
            );
        }

        closeBackdrop(els.backdrop);

        showToast(
            "Order " +
            savedOrder.orderNumber +
            " sent. The shop will confirm it soon."
        );

        if (
            typeof orderCallback === "function"
        ) {
            orderCallback(savedOrder);
        }

    } catch (error) {
        console.error(
            "CLIENT ORDER ERROR:",
            error
        );

        showToast(
            "Could not send order: " +
            error.message,
            true
        );
    }
}

    function openOrderModal(onPlaced) {
        const shop = loadShop();
        const service = shop.services.find(function (s) { return s.available !== false; });

        if (!service) {
            showToast("Ordering is not available right now.", true);
            return;
        }

        if (!orderModal) orderModal = buildOrderModal();
        const els = orderModal;
        orderCallback = onPlaced;

        els.service.textContent = service.name;
        els.turnaround.textContent = service.turnaround ? "Ready in " + service.turnaround : "";

        els.prices.innerHTML = service.prices.map(function (p) {
            return '<li><span class="pl-label">' + esc(p.label) + '</span>' +
                   '<span class="pl-price">' + esc(money(p.price)) + '</span>' +
                   '<span class="pl-unit">' + esc(p.unit) + '</span></li>';
        }).join("");

        els.address.textContent = me.address || "No address on file";
        els.pin.textContent = hasPin(me)
            ? "GPS pin saved"
            : "No GPS pin yet. You can add one from the dashboard.";
        els.contact.textContent = me.contact || "-";

        const suggested = suggestPickup(shop.hours);
        els.time.min = toLocalInput(new Date());
        els.time.value = toLocalInput(suggested);

        const today = dayOf(shop.hours, new Date());
        els.hours.textContent = "Today we are open " + hoursLabel(today).toLowerCase() + ".";
        setTimeError(els, "");

        const pickUp = els.form.querySelector('input[name="orderMode"][value="pick-up"]');
        if (pickUp) pickUp.checked = true;

        openBackdrop(els.backdrop);
        els.time.focus();
    }


    /* =====================================================
       HEADER AND NAVIGATION
    ====================================================== */

   function fillHeader() {

    const set = function (id, text) {
        const elements =
            document.querySelectorAll(
                "#" + id
            );

        elements.forEach(function (element) {
            element.textContent = text;
        });
    };

    document
        .querySelectorAll(".profile-avatar")
        .forEach(function (avatar) {

            avatar.textContent =
                (me.firstName || "C")
                    .charAt(0)
                    .toUpperCase();
        });

    set(
        "profileName",
        fullName(me)
    );

    set(
        "profileEmail",
        me.email || "No email added"
    );

    set(
        "profileContact",
        me.contact || "-"
    );

    set(
        "profileClientId",
        me.id || "-"
    );

    let lastLoginText =
        "Today";

    try {

        const sessionText =
            sessionStorage.getItem(
                "rhajj.session"
            );

        const session =
            sessionText
                ? JSON.parse(sessionText)
                : null;

        if (session && session.at) {
            lastLoginText =
                formatDateTime(
                    session.at
                );
        }

    } catch (error) {

        console.error(
            "Could not read login time:",
            error
        );
    }

    set("profileLastLogin", lastLoginText);
    set("lastLogin", lastLoginText);
}

    function navLink(item, activeKey, withText) {
        const active = item.key === activeKey;

        return '<a href="' + esc(item.href) + '"' +
                   (withText ? ' class="nav-item' + (active ? " active" : "") + '"' : (active ? ' class="active"' : "")) +
                   (active ? ' aria-current="page"' : "") +
                   (withText ? "" : ' aria-label="' + esc(item.label) + '" title="' + esc(item.label) + '"') + '>' +
                   (withText
                       ? '<span class="nav-icon"><i class="' + item.icon + '"></i></span><span class="nav-text">' + esc(item.label) + '</span>'
                       : '<i class="' + item.icon + '"></i>') +
               '</a>';
    }

    function renderNav() {
        const activeKey = document.body && document.body.dataset ? document.body.dataset.page : "";

        const sidebar = document.getElementById("sidebarNav");
        if (sidebar) {
            sidebar.innerHTML = '<div class="nav-label">Menu</div>' +
                NAV.map(function (item) { return navLink(item, activeKey, true); }).join("");
        }

        const bottom = document.getElementById("bottomNav");
        if (bottom) {
            bottom.innerHTML = NAV.map(function (item) { return navLink(item, activeKey, false); }).join("");
        }
    }

    document.addEventListener(
    "click",
    function (event) {

        const profileArea =
            event.target.closest(
                ".profile-button, " +
                ".profile-trigger, " +
                ".user-menu, " +
                "#profileButton"
            );

        if (!profileArea) return;

        fillHeader();
    }
);


    /* =====================================================
       WHAT PAGES CAN USE
    ====================================================== */

    window.rhajjClient = {
        me: me,
        clientId: me.id,
        accounts: accounts,
        saveClients: saveClients,
        hasPin: hasPin,
        fullName: fullName,
        setGpsStatus: setGpsStatus,

        loadOrders: loadOrders,
        setServerOrders: setServerOrders,
        renderNav: renderNav,
        myOrders: myOrders,
        updateOrder: updateOrder,
        paidOrders: paidOrders,
        loyalty: loyalty,

        loadShop: loadShop,
        groupHours: groupHours,
        hoursLabel: hoursLabel,
        shopStatus: shopStatus,
        dayOf: dayOf,
        checkPickupTime: checkPickupTime,

        openOrderModal: openOrderModal,
        openBackdrop: openBackdrop,
        closeBackdrop: closeBackdrop,
        showToast: showToast,
        fillHeader: fillHeader,
        reload: loadLoggedInClient,      // fetch the account again and redraw the header

        esc: esc,
        money: money,
        formatDate: formatDate,
        formatTime: formatTime,
        formatDateTime: formatDateTime,
        formatKg: formatKg,
        itemLabel: itemLabel,
        isSafeImage: isSafeImage,

        STAMPS_PER_CARD: STAMPS_PER_CARD,
        TRANSACTIONS_PER_REWARD: TRANSACTIONS_PER_REWARD,
        KEYS: { clients: CLIENTS_KEY, orders: ORDERS_KEY, shop: SHOP_KEY }
    };


    /* =====================================================
       NOTIFICATIONS (bell in the header)
       Built from the client's own orders in MongoDB. A new
       notification appears whenever one of their orders changes
       status (sent, accepted, ready, paid). It checks again every
       30 seconds and when the tab is opened again.
       "Read" marks are kept in this browser, per client.
    ====================================================== */

    const NOTIF_POLL_MS = 30000;
    const NOTIF_API = "";
    const ORDERS_PAGE = "../orders/orders.html";

    // icon for each kind of notification the server makes (see server.js)
    const NOTIF_ICONS = {
        "order-sent": "icon-send",
        "order-accepted": "icon-washing-machine",
        "order-ready": "icon-package-check",
        "order-paid": "icon-circle-check",
        "order-picked-up": "icon-package",
        "order-delivered": "icon-truck",
        "order-declined": "icon-ban",
        "order-cancelled": "icon-ban"
    };

    // items come from the server: { id, type, title, lead, message, lines, createdAt, read }
    const notif = { items: [], known: null, timer: null, userId: "" };

    function notifSession() {
        try {
            const text = sessionStorage.getItem("rhajj.session");
            const session = text ? JSON.parse(text) : null;
            return session && session.id && session.role === "client" ? session : null;
        } catch (error) {
            return null;
        }
    }

    // saves "read" on the server, so it stays read on every device
    function notifSendRead(path, body) {
        fetch(NOTIF_API + path, {
            method: "PATCH",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(body),
            keepalive: true
        }).catch(function (error) {
            console.warn("NOTIFICATIONS (read):", error);
        });
    }

    function timeAgo(iso) {
        const t = new Date(iso).getTime();
        if (!Number.isFinite(t)) return "";

        const minutes = Math.max(0, Math.round((Date.now() - t) / 60000));
        if (minutes < 1) return "Just now";
        if (minutes < 60) return minutes + " min ago";

        const hours = Math.round(minutes / 60);
        if (hours < 24) return hours + (hours === 1 ? " hour ago" : " hours ago");

        const days = Math.round(hours / 24);
        if (days < 7) return days + (days === 1 ? " day ago" : " days ago");

        return formatDate(iso);
    }

    /*
     * The bell uses the same markup and CSS classes as the admin and logistics
     * header (.notif, .notif-button, .notif-menu ... in admin/dashboard.css), and
     * the shared admin/dashboard.js opens and closes it through the ids
     * notif, notifButton and notifMenu.
     * The list, badge and "mark all" button have their own ids (clientNotif...)
     * on purpose: admin/dashboard.js fills #notifList with its sample orders,
     * and skips the list when it does not find that id.
     */
    function notifMount() {
        if (document.getElementById("notifButton")) return;

        const right = document.querySelector(".topbar-right");
        if (!right) return;

        const wrap = document.createElement("div");
        wrap.className = "notif";
        wrap.id = "notif";
        wrap.innerHTML =
            '<button type="button" class="notif-button" id="notifButton" aria-haspopup="true" aria-expanded="false" aria-controls="notifMenu" aria-label="Notifications">' +
                '<i class="icon-bell"></i>' +
                '<span class="notif-badge" id="clientNotifBadge" hidden>0</span>' +
            '</button>' +
            '<div class="notif-menu" id="notifMenu" role="menu" hidden>' +
                '<div class="notif-head">' +
                    '<strong>Notifications</strong>' +
                    '<button type="button" class="notif-markall" id="clientNotifMarkAll">Mark all as read</button>' +
                '</div>' +
                '<ul class="notif-list" id="clientNotifList"></ul>' +
            '</div>';

        right.insertBefore(wrap, document.getElementById("profile") || null);

        wrap.querySelector("#clientNotifMarkAll").addEventListener("click", function () {
            notif.items.forEach(function (n) { n.read = true; });
            notifSendRead("/notifications/read-all", { userId: notif.userId, role: "client" });
            notifRender();
        });

        const list = wrap.querySelector("#clientNotifList");

        function openItem(item) {
            if (!item) return;

            const found = notif.items.find(function (n) { return String(n.id) === item.dataset.id; });
            if (found) found.read = true;

            notifSendRead("/notifications/" + encodeURIComponent(item.dataset.id) + "/read", { userId: notif.userId });
            notifRender();
            window.location.href = ORDERS_PAGE;
        }

        list.addEventListener("click", function (event) {
            openItem(event.target.closest("[data-id]"));
        });

        list.addEventListener("keydown", function (event) {
            if (event.key === "Enter" || event.key === " ") {
                const item = event.target.closest("[data-id]");
                if (item) {
                    event.preventDefault();
                    openItem(item);
                }
            }
        });

        notifRender();
    }

    function notifRender() {
        const list = document.getElementById("clientNotifList");
        const badge = document.getElementById("clientNotifBadge");
        const markAll = document.getElementById("clientNotifMarkAll");
        if (!list) return;

        const unread = notif.items.filter(function (n) { return !n.read; }).length;

        if (badge) {
            badge.textContent = unread > 9 ? "9+" : String(unread);
            badge.hidden = unread === 0;
        }

        if (markAll) markAll.disabled = unread === 0;

        const button = document.getElementById("notifButton");
        if (button) {
            button.setAttribute("aria-label", unread ? "Notifications, " + unread + " unread" : "Notifications");
        }

        if (!notif.items.length) {
            list.innerHTML = '<li class="notif-empty">No new notifications</li>';
            return;
        }

        list.innerHTML = notif.items.map(function (n) {
            return '<li class="notif-item' + (n.read ? "" : " unread") + '" data-id="' + esc(n.id) + '" tabindex="0" role="menuitem">' +
                '<div class="notif-icon"><i class="' + esc(NOTIF_ICONS[n.type] || "icon-bell") + '"></i></div>' +
                '<div class="notif-body">' +
                    '<div class="notif-title">' + esc(n.title) + '</div>' +
                    '<div class="notif-details">' +
                        '<strong>' + esc(n.lead) + '</strong> ' + esc(n.message) +
                        (n.lines || []).map(function (line) { return '<br>' + esc(line); }).join("") +
                    '</div>' +
                    '<div class="notif-time">' + esc(timeAgo(n.createdAt)) + '</div>' +
                '</div>' +
                '<span class="notif-dot"></span>' +
            '</li>';
        }).join("");
    }

    // The server makes a notification every time something happens to one of this
    // client's orders (sent, accepted, picked up, ready, delivered, paid) and keeps
    // it, so nothing is lost if the client was not on the page at that moment.
    async function notifRefresh() {
        const session = notifSession();
        if (!session) return;

        try {
            const response = await fetch(
                NOTIF_API + "/notifications?userId=" + encodeURIComponent(session.id) + "&role=client"
            );
            if (!response.ok) throw new Error("Could not load notifications.");

            const list = await response.json();
            if (!Array.isArray(list)) throw new Error("Notifications API did not return an array.");

            const firstTime = notif.known === null;
            const known = notif.known || {};

            // unread ones that were not here at the last check just arrived
            const fresh = list.filter(function (n) { return !n.read && !known[n.id]; });

            notif.items = list;
            notif.known = {};
            list.forEach(function (n) { notif.known[n.id] = true; });

            notifRender();

            if (!firstTime && fresh.length) {
                showToast(fresh[0].title + ": " + fresh[0].lead + " " + fresh[0].message);

                // let the page reload its own tables
                document.dispatchEvent(new CustomEvent("rhajj-orders-changed"));
            }

        } catch (error) {
            console.warn("NOTIFICATIONS:", error);
        }
    }

    function notifStart() {
        const session = notifSession();
        if (!session) return;

        notif.userId = String(session.id);

        notifMount();
        notifRefresh();

        clearInterval(notif.timer);
        notif.timer = setInterval(notifRefresh, NOTIF_POLL_MS);
        setInterval(notifRender, 60000);      // keeps "x min ago" fresh

        document.addEventListener("visibilitychange", function () {
            if (!document.hidden) notifRefresh();
        });
    }

    // Sidebar, phone bar and bell. Built as soon as this file runs, which is before
    // DOMContentLoaded, so the shared admin/dashboard.js can attach its menu
    // behavior to them (open/close, active link, mobile sidebar).
    function buildChrome() {
        const empty = ["sidebarNav", "bottomNav"].some(function (id) {
            const el = document.getElementById(id);
            return el && !el.children.length;
        });

        if (empty) renderNav();
        notifMount();
    }

    buildChrome();

    window.rhajjClient.ready = new Promise(function (resolve) {

        function begin() {
            buildChrome();       // only does something if it could not run earlier
            fillHeader();

            const dateEl = document.getElementById("currentDate");
            if (dateEl) {
                dateEl.textContent = new Date().toLocaleDateString(
                    "en-US", { month: "long", day: "numeric", year: "numeric" }
                );
            }

            loadLoggedInClient().then(resolve, function () { resolve(false); });

            notifStart();
        }

        if (document.readyState === "loading") {
            document.addEventListener("DOMContentLoaded", begin);
        } else {
            begin();
        }
    });

})();
