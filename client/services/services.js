/* =========================================================
   RHAJJ LAUNDRY SHOP
   CLIENT: LAUNDRY SERVICES PAGE
   Shows what the admin saved on Services and Pricing: the service,
   its picture and prices, the operating hours and the shop rules.
   A service the admin marked unavailable cannot be ordered here.
========================================================= */

document.addEventListener("DOMContentLoaded", function () {

    const client = window.rhajjClient;
    const esc = client.esc;

    const serviceList = document.getElementById("serviceList");
    const hoursList = document.getElementById("hoursList");
    const hoursToday = document.getElementById("hoursToday");
    const rulesList = document.getElementById("rulesList");
    const rulesEmpty = document.getElementById("rulesEmpty");
    const shopStatus = document.getElementById("shopStatus");
    const shopStatusText = document.getElementById("shopStatusText");

    const WASH_SVG =
        '<svg viewBox="0 0 24 24" fill="none" aria-hidden="true">' +
            '<rect x="4" y="3" width="16" height="18" rx="3" stroke="currentColor" stroke-width="1.6"/>' +
            '<circle cx="12" cy="13" r="4" stroke="currentColor" stroke-width="1.6"/>' +
            '<path d="M8 7h.01M11 7h.01M15 7h2" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/>' +
            '<path d="M10 13c.6-1 1.6-1.4 2.6-1" stroke="currentColor" stroke-width="1.3" stroke-linecap="round"/>' +
        '</svg>';


    /* =====================================================
       RENDER
    ====================================================== */

    function renderServices(shop) {
        serviceList.innerHTML = shop.services.map(function (s) {
            const available = s.available !== false;

            const media = client.isSafeImage(s.image)
                ? '<img src="' + s.image + '" alt="' + esc(s.name) + '">'
                : '<div class="svc-placeholder">' + WASH_SVG + '<span>No picture yet</span></div>';

            const prices = s.prices.map(function (p) {
                return '<li>' +
                           '<span class="pl-label">' + esc(p.label) + '</span>' +
                           '<span class="pl-price">' + esc(client.money(p.price)) + '</span>' +
                           '<span class="pl-unit">' + esc(p.unit) + (p.minKg ? ' \u00b7 min. ' + esc(p.minKg) + ' kg' : '') + '</span>' +
                       '</li>';
            }).join("");

            const action = available
                ? '<button type="button" class="btn btn-primary" data-action="order">' +
                      '<i class="icon-shopping-bag"></i><span>Add order request</span>' +
                  '</button>'
                : '<button type="button" class="btn btn-ghost" disabled>' +
                      '<i class="icon-ban"></i><span>Currently unavailable</span>' +
                  '</button>';

            return (
                '<article class="card svc-card' + (available ? "" : " is-unavailable") + '">' +

                    '<div class="svc-media">' +
                        media +
                        '<span class="tag ' + (available ? "ok" : "neutral") + '">' +
                            '<i class="' + (available ? "icon-circle-check" : "icon-ban") + '"></i>' +
                            (available ? "Available" : "Unavailable") +
                        '</span>' +
                    '</div>' +

                    '<div class="svc-body">' +
                        '<div class="svc-head">' +
                            '<h3>' + esc(s.name) + '</h3>' +
                            (s.turnaround ? '<span class="svc-turn"><i class="icon-clock"></i>' + esc(s.turnaround) + '</span>' : '') +
                        '</div>' +
                        '<p class="svc-desc">' + esc(s.description) + '</p>' +
                        '<ul class="price-list">' + prices + '</ul>' +
                        '<div class="svc-foot">' +
                            '<span class="note">' + (available
                                ? "The shop weighs your laundry and confirms the final price."
                                : "The shop is not taking orders for this service right now.") + '</span>' +
                            action +
                        '</div>' +
                    '</div>' +

                '</article>'
            );
        }).join("");
    }

    function renderHours(shop) {
        const todayIndex = (new Date().getDay() + 6) % 7;
        const todayName = shop.hours[todayIndex].day;

        hoursList.innerHTML = client.groupHours(shop.hours).map(function (g) {
            const isToday = g.days.indexOf(todayName) !== -1;

            return '<li class="' + (g.closed ? "is-closed " : "") + (isToday ? "is-today" : "") + '">' +
                       '<span>' + esc(g.days) + '</span>' +
                       '<strong>' + esc(g.label) + '</strong>' +
                   '</li>';
        }).join("");

        const status = client.shopStatus(shop.hours);

        hoursToday.textContent = "Today: " + client.hoursLabel(shop.hours[todayIndex]);
        shopStatus.classList.toggle("open", status.open);
        shopStatus.classList.toggle("closed", !status.open);
        shopStatusText.textContent = status.text;
    }

    function renderRules(shop) {
        rulesEmpty.hidden = shop.rules.length !== 0;

        rulesList.innerHTML = shop.rules.map(function (rule) {
            return '<li>' +
                       '<strong>' + esc(rule.title) + '</strong>' +
                       (rule.details ? '<p>' + esc(rule.details) + '</p>' : '') +
                   '</li>';
        }).join("");
    }

    // Render from state: read the shop data again and draw it.
    function render() {
        const shop = client.loadShop();

        renderServices(shop);
        renderHours(shop);
        renderRules(shop);
    }


    /* =====================================================
       EVENTS
    ====================================================== */

    serviceList.addEventListener("click", function (event) {
        const button = event.target.closest("[data-action]");
        if (!button || button.dataset.action !== "order") return;

        client.openOrderModal(function () {
            // the request is sent; the Orders page shows it
        });
    });

    // the admin saved new prices, hours or availability in another tab
    window.addEventListener("storage", function (event) {
        if (event.key === client.KEYS.shop) render();
    });

    render();

    // the price list is kept in MongoDB: get the latest (deleted prices disappear here too)
    fetch("/shop").then(function (r) { return r.ok ? r.json() : null; }).then(function (body) {
        const remote = body && body.data;
        if (!remote || !Array.isArray(remote.services) || !Array.isArray(remote.rules)) return;

        try {
            const mine = JSON.parse(localStorage.getItem(client.KEYS.shop)) || {};

            // pictures are not shared, keep the one saved in this browser
            remote.services.forEach(function (service) {
                const old = (mine.services || []).find(function (x) { return x.id === service.id; });
                if (!service.image && old && old.image) service.image = old.image;
            });

            localStorage.setItem(client.KEYS.shop, JSON.stringify(remote));
        } catch (error) {
            return;
        }

        render();
    }).catch(function () {});

});
