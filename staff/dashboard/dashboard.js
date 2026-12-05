/* =========================================================
   RHAJJ LAUNDRY SHOP — STAFF DASHBOARD
   The numbers and the work queue come from the orders in MongoDB
   (GET /orders). The shared admin/dashboard.js handles the sidebar,
   date, notifications, profile menu and sticky header.
========================================================= */

document.addEventListener("DOMContentLoaded", function () {

    const API = "";
    const QUEUE_LIMIT = 8;
    const REFRESH_MS = 30000;

    const workList = document.getElementById("workList");
    const queueCount = document.getElementById("queueCount");
    const refreshButton = document.getElementById("refreshQueue");

    const metricElements = {
        submitted: document.getElementById("newRequestsCount"),
        confirmed: document.getElementById("pickupCount"),
        processing: document.getElementById("processingCount"),
        ready: document.getElementById("readyCount")
    };

    const STAGE_LABELS = {
        submitted: "Awaiting review",
        confirmed: "Pick-up approved",
        processing: "Processing",
        ready: "Ready"
    };

    /*
      Where an order is in the shop's work:
        submitted  : the client asked, nobody accepted it yet      (status request)
        confirmed  : accepted, waiting for logistics to collect it (processing, pick-up, not picked up)
        processing : being washed (processing, walk-in or already collected)
        ready      : finished, waiting for the client / delivery   (status ready)
      Paid orders are finished and not shown.
    */
    function stageOf(order) {
        if (order.status === "request") return "submitted";
        if (order.status === "ready") return "ready";

        if (order.status === "processing") {
            return order.type === "pick-up" && !order.pickedUpBy ? "confirmed" : "processing";
        }

        return null;
    }

    function sourceOf(order) {
        if (order.type === "walk-in") return "Walk-in order";
        return order.status === "request" ? "Online order" : "Pick-up order";
    }

    function readyLabel(order) {
        return order.returnMode === "delivery" ? "Ready for delivery" : "Ready for pick-up";
    }

    function formatWhen(iso) {
        const d = new Date(iso);
        if (isNaN(d.getTime())) return "";

        const now = new Date();
        const sameDay = d.getFullYear() === now.getFullYear() &&
            d.getMonth() === now.getMonth() &&
            d.getDate() === now.getDate();

        const time = d.toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" });

        return sameDay
            ? "Today, " + time
            : d.toLocaleDateString("en-US", { month: "short", day: "numeric" }) + ", " + time;
    }

    function formatKg(kg) {
        return Number(kg).toLocaleString("en-US", { maximumFractionDigits: 2 }) + " kg";
    }

    // turns the orders into queue rows, newest activity first
    function buildQueue(orders) {
        return orders
            .map(function (o) {
                const stage = stageOf(o);
                if (!stage) return null;

                return {
                    orderNo: o.orderNumber,
                    client: (o.customer && o.customer.name) || "Client",
                    service: "Wash & Fold",
                    source: sourceOf(o),
                    weight: o.kg != null && Number(o.kg) > 0 ? formatKg(o.kg) : "Not weighed yet",
                    stage: stage,
                    stageLabel: stage === "ready" ? readyLabel(o) : STAGE_LABELS[stage],
                    schedule: formatWhen(stage === "submitted" ? o.createdAt : (o.updatedAt || o.createdAt)),
                    sortTime: new Date(o.updatedAt || o.createdAt || 0).getTime()
                };
            })
            .filter(Boolean)
            .sort(function (a, b) { return b.sortTime - a.sortTime; });
    }

    function setMetrics(items) {
        const counts = { submitted: 0, confirmed: 0, processing: 0, ready: 0 };

        items.forEach(function (item) {
            counts[item.stage] += 1;
        });

        Object.keys(metricElements).forEach(function (stage) {
            if (metricElements[stage]) {
                metricElements[stage].textContent = counts[stage];
            }
        });
    }

    function createTextElement(tagName, className, value) {
        const element = document.createElement(tagName);
        if (className) element.className = className;
        element.textContent = value;
        return element;
    }

    function renderWorkQueue(items) {
        if (!workList) return;

        workList.replaceChildren();

        const shown = items.slice(0, QUEUE_LIMIT);

        if (shown.length === 0) {
            const empty = document.createElement("div");
            empty.className = "queue-empty";

            const icon = document.createElement("i");
            icon.className = "icon-clipboard-check";
            icon.setAttribute("aria-hidden", "true");

            empty.appendChild(icon);
            empty.appendChild(createTextElement("strong", "", "You're all caught up"));
            empty.appendChild(createTextElement("span", "", "There are no active orders in the work queue."));
            workList.appendChild(empty);
        } else {
            shown.forEach(function (item) {
                const row = document.createElement("article");
                row.className = "work-item";

                const order = document.createElement("div");
                order.className = "work-order";
                order.appendChild(createTextElement("strong", "", item.orderNo));
                order.appendChild(createTextElement("span", "", item.client));

                const service = document.createElement("div");
                service.className = "work-service";
                service.appendChild(createTextElement("span", "", item.service));
                service.appendChild(createTextElement("small", "", item.source + " \u00b7 " + item.weight));

                const schedule = document.createElement("div");
                schedule.className = "work-schedule";
                schedule.appendChild(createTextElement("span", "", item.stage === "submitted" ? "Order received" : "Latest activity"));
                schedule.appendChild(createTextElement("small", "", item.schedule));

                const status = createTextElement("span", "work-status", item.stageLabel);
                const statusClasses = {
                    submitted: "status-review",
                    confirmed: "status-pickup",
                    processing: "status-processing",
                    ready: "status-ready"
                };
                status.classList.add(statusClasses[item.stage] || "status-review");

                row.appendChild(order);
                row.appendChild(service);
                row.appendChild(schedule);
                row.appendChild(status);
                workList.appendChild(row);
            });
        }

        if (queueCount) {
            queueCount.textContent = items.length > shown.length
                ? "Showing " + shown.length + " of " + items.length + " active orders"
                : (items.length === 1 ? "Showing 1 active order" : "Showing " + items.length + " active orders");
        }
    }

    async function loadDashboard() {
        try {
            const response = await fetch(API + "/orders");
            if (!response.ok) throw new Error("Could not load orders.");

            const orders = await response.json();
            if (!Array.isArray(orders)) throw new Error("Orders API did not return an array.");

            const items = buildQueue(orders);
            setMetrics(items);
            renderWorkQueue(items);

        } catch (error) {
            console.error("STAFF DASHBOARD ERROR:", error);

            if (queueCount) queueCount.textContent = "Could not load orders: " + error.message;
        }
    }

    if (refreshButton) {
        refreshButton.addEventListener("click", async function () {
            refreshButton.disabled = true;
            refreshButton.classList.add("loading");

            await loadDashboard();

            refreshButton.disabled = false;
            refreshButton.classList.remove("loading");
        });
    }

    // new orders: when the bell notices them, when the tab is opened again, and regularly
    document.addEventListener("rhajj-orders-changed", loadDashboard);

    document.addEventListener("visibilitychange", function () {
        if (!document.hidden) loadDashboard();
    });

    setInterval(function () {
        if (!document.hidden) loadDashboard();
    }, REFRESH_MS);

    loadDashboard();
});
