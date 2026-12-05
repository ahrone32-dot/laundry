/* =========================================================
   RHAJJ LAUNDRY SHOP
   CLIENT: LOYALTY STAMPS PAGE
   Shows the client's own loyalty progress. The rule is the same as the
   admin and staff Rewards page, but a client only sees their own card.
     - the first 9 transactions on a card each earn 1 stamp
     - the 10th transaction is a free wash (up to 5 kg), claimed on the spot
   Header, navigation and the loyalty numbers come from
   ../shared/client-base.js (rhajjClient.loyalty()).
========================================================= */

document.addEventListener("DOMContentLoaded", function () {

    const client = window.rhajjClient;
    const esc = client.esc;
    const STAMPS = client.STAMPS_PER_CARD;
    const POSITIONS = client.TRANSACTIONS_PER_REWARD;

    const byId = function (id) { return document.getElementById(id); };

    const currentCardNo = byId("currentCardNo");
    const progressText = byId("progressText");
    const progressNote = byId("progressNote");
    const progressFill = byId("progressFill");
    const miniStamps = byId("miniStamps");
    const finishedCount = byId("finishedCount");
    const finishedLabel = byId("finishedLabel");
    const summaryChips = byId("summaryChips");

    const stampBackdrop = byId("stampBackdrop");
    const stampSubtitle = byId("stampSubtitle");
    const stampProgress = byId("stampProgress");
    const stampNote = byId("stampNote");
    const stampBar = byId("stampBar");
    const stampGrid = byId("stampGrid");
    const stampToCards = byId("stampToCards");

    const cardsBackdrop = byId("cardsBackdrop");
    const cardsSummary = byId("cardsSummary");
    const cardsList = byId("cardsList");


    /* =====================================================
       TEXT
    ====================================================== */

    function noteText(d) {
        if (d.progress === 0 && d.completed > 0) return "A new card has started";
        if (d.progress === 0) return "No stamps yet";

        if (d.progress === STAMPS) {
            return "Your next transaction is a free wash (up to 5 kg), claimed on the spot.";
        }

        const left = STAMPS - d.progress;
        return left + (left === 1 ? " more stamp" : " more stamps") + " before your free wash.";
    }

    function chipsHtml(d) {
        return '<span class="chip"><strong>' + d.totalTransactions + '</strong> total transactions</span>' +
               '<span class="chip"><strong>' + d.totalStamps + '</strong> stamps earned</span>' +
               (d.paperStamps > 0
                   ? '<span class="chip"><strong>' + d.paperStamps + '</strong> from your paper card</span>'
                   : '') +
               '<span class="chip"><strong>' + d.completed + '</strong> free washes claimed</span>';
    }


    /* =====================================================
       STAMP TILES (nine stamps and the marked 10th position)
    ====================================================== */

    function stampTile(number, stamp) {
        if (!stamp) {
            return '<li class="stamp empty">' +
                       '<span class="stamp-no">' + number + '</span>' +
                       '<div><em>Not yet earned</em></div>' +
                   '</li>';
        }

        // a stamp from the paper card has no order or time
        if (stamp.orderId == null) {
            return '<li class="stamp done">' +
                       '<span class="stamp-no">' + number + '</span>' +
                       '<div>' +
                           '<strong>Paper card</strong>' +
                           '<span class="sub">Counted ' + esc(client.formatDate(stamp.date)) + '</span>' +
                       '</div>' +
                   '</li>';
        }

        return '<li class="stamp done">' +
                   '<span class="stamp-no">' + number + '</span>' +
                   '<div>' +
                       '<strong>' + esc(client.formatDate(stamp.date)) + '</strong>' +
                       '<span class="sub">' + esc(stamp.orderId) + ' \u00b7 ' + esc(client.formatTime(stamp.date)) + '</span>' +
                   '</div>' +
               '</li>';
    }

    function rewardTile(claim) {
        if (claim) {
            return '<li class="stamp reward-marker-tile claimed">' +
                       '<span class="stamp-no">10</span>' +
                       '<div>' +
                           '<strong>Free 5 kg wash claimed</strong>' +
                           '<span class="sub">' + esc(claim.orderId) + ' \u00b7 ' + esc(client.formatDate(claim.date)) + ' \u00b7 10th transaction</span>' +
                       '</div>' +
                   '</li>';
        }

        return '<li class="stamp reward-marker-tile">' +
                   '<span class="stamp-no">10</span>' +
                   '<div>' +
                       '<strong>Free 5 kg wash</strong>' +
                       '<span class="sub">10th transaction \u00b7 reward</span>' +
                   '</div>' +
               '</li>';
    }

    function stampTiles(stamps, claim) {
        let html = "";
        for (let i = 0; i < STAMPS; i++) html += stampTile(i + 1, stamps[i]);
        return html + rewardTile(claim || null);
    }

    // the small round stamps shown on the page itself
    function miniHtml(current) {
        let html = "";

        for (let i = 0; i < STAMPS; i++) {
            const done = Boolean(current[i]);
            html += '<li class="' + (done ? "done" : "") + '" aria-label="Stamp ' + (i + 1) + (done ? " earned" : " not yet earned") + '">' +
                        (done ? '<i class="icon-check"></i>' : (i + 1)) +
                    '</li>';
        }

        return html + '<li class="reward" aria-label="Free wash on the 10th transaction"><i class="icon-gift"></i></li>';
    }


    /* =====================================================
       RENDER
    ====================================================== */

    // Render from state: ask for the loyalty numbers again and draw them.
    function render() {
        const d = client.loyalty();
        const current = d.stamps.slice(d.completed * STAMPS);

        currentCardNo.textContent = "Card " + (d.completed + 1);
        progressText.textContent = d.progress + " / " + STAMPS;
        progressNote.textContent = noteText(d);
        progressFill.style.width = (d.progress / POSITIONS * 100) + "%";
        miniStamps.innerHTML = miniHtml(current);

        finishedCount.textContent = d.completed;
        finishedLabel.textContent = d.completed === 1 ? "free wash claimed" : "free washes claimed";
        summaryChips.innerHTML = chipsHtml(d);
    }


    /* =====================================================
       STAMP HISTORY: the current card
    ====================================================== */

    function openStamps() {
        const d = client.loyalty();
        const current = d.stamps.slice(d.completed * STAMPS);

        stampSubtitle.textContent = "Card " + (d.completed + 1);
        stampProgress.textContent = d.progress + " / " + STAMPS;
        stampNote.textContent = noteText(d);
        stampBar.style.width = (d.progress / POSITIONS * 100) + "%";
        stampGrid.innerHTML = stampTiles(current, null);
        stampToCards.hidden = d.completed === 0;

        client.openBackdrop(stampBackdrop);
    }


    /* =====================================================
       FINISHED CARDS
    ====================================================== */

    function openCards() {
        const d = client.loyalty();
        const items = [];

        cardsSummary.innerHTML = chipsHtml(d);

        // newest finished card first
        for (let n = d.completed; n >= 1; n--) {
            const stamps = d.stamps.slice((n - 1) * STAMPS, n * STAMPS);
            const claim = d.claims[n - 1];
            const lastStamp = stamps[STAMPS - 1];

            const detail = STAMPS + " stamps completed " + client.formatDate(lastStamp.date) +
                " \u00b7 free 5 kg wash claimed " + client.formatDate(claim.date) + " (" + claim.orderId + ")";

            items.push(
                '<details class="card-item"' + (items.length === 0 ? " open" : "") + '>' +
                    '<summary>' +
                        '<span class="ci-no"><i class="icon-award"></i></span>' +
                        '<div class="ci-main">' +
                            '<strong>Card ' + n + '</strong>' +
                            '<span>' + esc(detail) + '</span>' +
                        '</div>' +
                        '<span class="tag ok">5 kg wash claimed</span>' +
                        '<i class="icon-chevron-down ci-chevron"></i>' +
                    '</summary>' +
                    '<div class="card-body"><ol class="stamp-grid">' + stampTiles(stamps, claim) + '</ol></div>' +
                '</details>'
            );
        }

        cardsList.innerHTML = items.length
            ? items.join("")
            : '<div class="empty-state"><i class="icon-award"></i><strong>No finished cards yet</strong>' +
              '<span>A card is finished when you claim your free wash on the 10th transaction.</span></div>';

        client.openBackdrop(cardsBackdrop);
    }


    /* =====================================================
       EVENTS
    ====================================================== */

    byId("openStamps").addEventListener("click", openStamps);
    byId("openCards").addEventListener("click", openCards);

    byId("stampClose").addEventListener("click", function () { client.closeBackdrop(stampBackdrop); });
    byId("stampDone").addEventListener("click", function () { client.closeBackdrop(stampBackdrop); });
    byId("cardsClose").addEventListener("click", function () { client.closeBackdrop(cardsBackdrop); });
    byId("cardsDone").addEventListener("click", function () { client.closeBackdrop(cardsBackdrop); });

    stampToCards.addEventListener("click", function () {
        client.closeBackdrop(stampBackdrop);
        openCards();
    });

    // The stamps come from this client's paid orders in MongoDB. The orders are
    // given to client-base.js, which counts the stamps (client.loyalty()).
    async function loadMyOrders() {
        let list = [];

        try {
            const sessionText = sessionStorage.getItem("rhajj.session");
            const session = sessionText ? JSON.parse(sessionText) : null;

            if (!session || !session.id || session.role !== "client") {
                throw new Error("No logged-in client account was found.");
            }

            const response = await fetch("/orders");
            if (!response.ok) throw new Error("Could not load orders.");

            const databaseOrders = await response.json();
            if (!Array.isArray(databaseOrders)) throw new Error("Orders API did not return an array.");

            list = databaseOrders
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
                        createdAt: order.createdAt,
                        updatedAt: order.updatedAt,
                        returnMode: order.returnMode || "pick-up",
                        items: order.items || [],
                        kg: order.kg ?? null,
                        price: order.price ?? null,
                        acceptedBy: order.acceptedBy || null,
                        processedBy: order.processedBy || null,
                        pickedUpBy: order.pickedUpBy || null,
                        deliveredBy: order.deliveredBy || null,
                        payment: order.payment || null
                    };
                });

        } catch (error) {
            console.error("LOYALTY ERROR:", error);
            client.showToast("Could not load your stamps: " + error.message, true);
        }

        client.setServerOrders(list);
        render();
    }

    // wait for the client profile (it holds the paper-card stamps), then load the orders
    client.ready.then(loadMyOrders);

    document.addEventListener("visibilitychange", function () {
        if (!document.hidden) loadMyOrders();
    });

    // the notification check saw one of the client's orders change
    document.addEventListener("rhajj-orders-changed", loadMyOrders);

});
