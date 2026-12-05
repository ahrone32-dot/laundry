/* =========================================================
   RHAJJ LAUNDRY SHOP
   CLIENT: ORDERS PAGE
   Three tables of the client's own orders:
     1. Order requests: not accepted by the shop yet
     2. Laundry orders: accepted, with weight and price once staff fill them in
     3. Ready for pick-up or delivery: staff pressed Done
   When an order is paid it leaves this page and shows in Reports.
   The client can change an order between pick-up and delivery until it is paid.
   Header, navigation and data come from ../shared/client-base.js.
========================================================= */

document.addEventListener("DOMContentLoaded", function () {

    const client = window.rhajjClient;
    const esc = client.esc;

    const byId = function (id) { return document.getElementById(id); };

    const addOrderButton = byId("addOrderButton");

    const requestsBody = byId("requestsBody");
    const requestsEmpty = byId("requestsEmpty");
    const requestsCount = byId("requestsCount");

    const ordersBody = byId("ordersBody");
    const ordersEmpty = byId("ordersEmpty");
    const ordersCount = byId("ordersCount");

    const readyBody = byId("readyBody");
    const readyEmpty = byId("readyEmpty");
    const readyCount = byId("readyCount");

    const editBackdrop = byId("editBackdrop");
    const editForm = byId("editForm");
    const editSubtitle = byId("editSubtitle");
    const editClose = byId("editClose");
    const editCancel = byId("editCancel");

    let editingId = null;
    let orders = [];

    async function loadMyOrdersFromDatabase() {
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
                "No logged-in client account was found."
            );
        }

        const response = await fetch(
            "/orders"
        );

        if (!response.ok) {
            throw new Error(
                "Could not load orders."
            );
        }

        const databaseOrders =
            await response.json();

        if (!Array.isArray(databaseOrders)) {
            throw new Error(
                "Orders API did not return an array."
            );
        }

        orders = databaseOrders
            .filter(function (order) {
                return (
                    String(order.customerId) ===
                    String(session.id)
                );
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
                    pickupAt: order.pickupAt || null,

                    returnMode:
                        order.returnMode || "pick-up",

                    items: order.items || [],

                    kg: order.kg ?? null,
                    price: order.price ?? null,
                    discount: order.discount ?? 0,
                    freeWash: Boolean(order.freeWash),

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

        render();

    } catch (error) {
        console.error(
            "CLIENT ORDERS ERROR:",
            error
        );

        client.showToast(
            "Could not load orders: " +
            error.message,
            true
        );
    }
}

    /* =====================================================
       PIECES OF A ROW
    ====================================================== */

    function modePill(order) {
        const delivery = order.returnMode === "delivery";

        return '<span class="mode-pill">' +
                   '<i class="' + (delivery ? "icon-truck" : "icon-store") + '"></i>' +
                   (delivery ? "Delivery" : "Pick-up") +
               '</span>';
    }

    function statusTag(order) {
        if (order.status === "ready") {
            return '<span class="tag ok"><i class="icon-package-check"></i>' +
                   (order.returnMode === "delivery" ? "Ready for delivery" : "Ready for pick-up") + '</span>';
        }

        return '<span class="tag info"><i class="icon-loader"></i>In process</span>';
    }

    function editButton(order) {
        return '<button type="button" class="edit-button" data-action="edit" data-id="' + esc(order.id) + '" ' +
                   'aria-label="Change order ' + esc(order.id) + ' between pick-up and delivery">' +
                   '<i class="icon-pencil"></i>Change' +
               '</button>';
    }

    function clientName(order) {
        return order.customer && order.customer.name ? order.customer.name : client.fullName(client.me);
    }


    /* =====================================================
       RENDER
    ====================================================== */

    function renderRequests(list) {
        requestsCount.textContent = list.length;
        requestsEmpty.hidden = list.length !== 0;

        requestsBody.innerHTML = list.map(function (o) {
            const pinned = o.lat != null && o.lng != null;

            return (
                '<tr>' +
                    '<td class="strong">' + esc(o.id) + '</td>' +
                    '<td>' + esc(clientName(o)) + '</td>' +
                    '<td>' + esc(o.customer ? o.customer.contact : "") + '</td>' +
                    '<td class="loc-cell">' + esc(o.address || "No address on file") +
                        '<span class="pin tag ' + (pinned ? "ok" : "wait") + '">' +
                            '<i class="' + (pinned ? "icon-map-pin" : "icon-map-pin-off") + '"></i>' +
                            (pinned ? "GPS pin saved" : "No GPS pin yet") +
                        '</span>' +
                    '</td>' +
                    '<td>' +
                        (o.pickupAt ? esc(client.formatDateTime(o.pickupAt)) : '<span class="blank">-</span>') +
                        (o.createdAt ? '<span class="sub">Sent ' + esc(client.formatTime(o.createdAt)) + '</span>' : '') +
                    '</td>' +
                    '<td><span class="tag wait"><i class="icon-clock"></i>Not yet accepted</span></td>' +
                    '<td class="right">' + editButton(o) + '</td>' +
                '</tr>'
            );
        }).join("");
    }

    // Tables 2 and 3 have the same columns, so they share this one drawing function.
    function renderOrderRows(list, body, empty, count) {
        count.textContent = list.length;
        empty.hidden = list.length !== 0;

        body.innerHTML = list.map(function (o) {
            // weight and price stay blank until staff weigh the laundry and update the order
            const weighed = o.kg != null && Number(o.kg) > 0;
            const priced = o.price != null && (Number(o.price) > 0 || o.freeWash);

            return (
                '<tr>' +
                    '<td class="strong">' + esc(o.id) + '<span class="sub">' + statusTag(o) + '</span></td>' +
                    '<td>' + esc(clientName(o)) + '</td>' +
                    '<td>' + modePill(o) + '</td>' +
                    '<td>' + (weighed ? esc(client.formatKg(o.kg)) : '<span class="blank">-</span>') + '</td>' +
                    '<td>' + (priced
                        ? '<span class="strong">' + (Number(o.price) === 0 ? 'Free' : esc(client.money(o.price))) + '</span>' +
                          (o.freeWash ? '<span class="sub">Free wash applied</span>' : '')
                        : '<span class="blank">-</span>') + '</td>' +
                    '<td class="right">' + editButton(o) + '</td>' +
                '</tr>'
            );
        }).join("");
    }

    // Render from state: read the orders again and draw the three tables.
    // A paid order is in none of them, so it disappears from this page (it is in Reports).
    function render() {
        const mine = orders;

        const newestFirst = function (a, b) {
            return new Date(b.createdAt || 0) - new Date(a.createdAt || 0);
        };

        const requests = mine.filter(function (o) { return o.status === "request"; }).sort(function (a, b) {
            return new Date(a.pickupAt || 0) - new Date(b.pickupAt || 0);
        });

        const processing = mine.filter(function (o) { return o.status === "processing"; }).sort(newestFirst);
        const ready = mine.filter(function (o) { return o.status === "ready"; }).sort(newestFirst);

        renderRequests(requests);
        renderOrderRows(processing, ordersBody, ordersEmpty, ordersCount);
        renderOrderRows(ready, readyBody, readyEmpty, readyCount);
    }


    /* =====================================================
       CHANGE PICK-UP OR DELIVERY
    ====================================================== */

    function openEdit(orderId) {
        const order = orders.find(function (o) {return o.id === orderId;});

        if (!order || order.status === "paid") {
            client.showToast("This order can no longer be changed.", true);
            render();
            return;
        }

        editingId = order.id;
        editSubtitle.textContent = "Order " + order.id;

        const mode = order.returnMode === "delivery" ? "delivery" : "pick-up";
        editForm.querySelectorAll('input[name="editMode"]').forEach(function (radio) {
            radio.checked = radio.value === mode;
        });

        client.openBackdrop(editBackdrop);
    }

    function closeEdit() {
        editingId = null;
        client.closeBackdrop(editBackdrop);
    }

    editForm.addEventListener(
    "submit",
    async function (event) {

        event.preventDefault();

        if (!editingId) return;

        const order =
            orders.find(function (o) {
                return o.id === editingId;
            });

        if (!order || !order.mongoId) {
            client.showToast(
                "Could not identify this order.",
                true
            );
            return;
        }

        const checked =
            editForm.querySelector(
                'input[name="editMode"]:checked'
            );

        const mode =
            checked &&
            checked.value === "delivery"
                ? "delivery"
                : "pick-up";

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
                        returnMode: mode
                    })
                }
            );

            const updated =
                await response.json();

            if (!response.ok) {
                throw new Error(
                    updated.message ||
                    "Could not change order."
                );
            }

            closeEdit();

            await loadMyOrdersFromDatabase();

            client.showToast(
                mode === "delivery"
                    ? "Changed to delivery"
                    : "Changed to pick-up at the shop"
            );

        } catch (error) {
            console.error(
                "CHANGE ORDER ERROR:",
                error
            );

            client.showToast(
                "Could not change order: " +
                error.message,
                true
            );
        }
    }
);

    editClose.addEventListener("click", closeEdit);
    editCancel.addEventListener("click", closeEdit);


    /* =====================================================
       EVENTS
    ====================================================== */

    // one click listener for the Change buttons in both tables
    document.addEventListener("click", function (event) {
        const button = event.target.closest("[data-action]");
        if (!button || button.dataset.action !== "edit") return;

        openEdit(button.dataset.id);
    });

    // opens the order form from client-base.js; when an order is sent,
    // the tables are loaded again from MongoDB so the new request shows up
    addOrderButton.addEventListener("click", function () {
        client.openOrderModal(function () {
            loadMyOrdersFromDatabase();
        });
    });

    // the notification check saw one of the client's orders change status
    document.addEventListener("rhajj-orders-changed", function () {
        loadMyOrdersFromDatabase();
    });

    loadMyOrdersFromDatabase();

});
