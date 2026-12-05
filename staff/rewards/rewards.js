/* =========================================================
   RHAJJ LAUNDRY SHOP
   REWARDS PAGE (9 stamps + 10th-transaction free wash)
   Header + sidebar behavior lives in dashboard.js.
========================================================= */

document.addEventListener("DOMContentLoaded", function () {

    /* =====================================================
       ELEMENTS
    ====================================================== */

    const searchInput = document.getElementById("searchInput");
    const searchClear = document.getElementById("searchClear");
    const sortSelect = document.getElementById("sortSelect");
    const refreshButton = document.getElementById("refreshButton");

    const clientsBody = document.getElementById("clientsBody");
    const emptyState = document.getElementById("emptyState");
    const resultCount = document.getElementById("resultCount");

    // stamp history modal
    const stampBackdrop = document.getElementById("stampBackdrop");
    const stampSubtitle = document.getElementById("stampSubtitle");
    const stampClose = document.getElementById("stampClose");
    const stampDone = document.getElementById("stampDone");
    const stampToCards = document.getElementById("stampToCards");
    const stampProgressText = document.getElementById("stampProgressText");
    const stampProgressNote = document.getElementById("stampProgressNote");
    const stampBar = document.getElementById("stampBar");
    const stampGrid = document.getElementById("stampGrid");

    // loyalty card history modal
    const cardsBackdrop = document.getElementById("cardsBackdrop");
    const cardsSubtitle = document.getElementById("cardsSubtitle");
    const cardsClose = document.getElementById("cardsClose");
    const cardsDone = document.getElementById("cardsDone");
    const cardsSummary = document.getElementById("cardsSummary");
    const cardsList = document.getElementById("cardsList");

    const toast = document.getElementById("toast");


    /* =====================================================
       LOYALTY RULE

       - Each completed paid laundry transaction earns 1 stamp.
       - The first 9 transactions fill the stamp card.
       - The 10th transaction is the free wash (up to 5 kg).
       - The free wash is claimed and recorded during that transaction.
       - A free-wash transaction does not earn another stamp.

       Clients who already had a paper card before the system
       started are entered on the Client accounts page with the
       stamps already on that card (openingStamps, 0 to 9). Those
       stamps are counted first, so the client keeps their real
       progress instead of starting again at zero.

       Each client's transaction list is stored oldest first:
         { orderId, date, type: "stamp" | "free-wash" }
       orderId is null for a stamp that came from the paper card.
    ====================================================== */

    const STAMPS_PER_CARD = 9;
    const TRANSACTIONS_PER_REWARD = STAMPS_PER_CARD + 1;



    /* =====================================================
       DATA
       The client list comes from the Client accounts page and the
       paid orders come from the Order Requests page (same storage
       keys). Each paid order is one transaction and earns its stamp
       the moment the payment is recorded. The sample orders below
       (made up) keep the page from being empty.
       Later, load both from your database/API.
    ====================================================== */

    const API = "";

    // 0 to 9 whole stamps; anything else counts as 0
    function cleanStamps(value) {
        const n = parseInt(value, 10);
        if (!Number.isFinite(n) || n < 0) return 0;
        return Math.min(n, STAMPS_PER_CARD);
    }

    // Paper-card stamps first, then the client's paid orders (oldest first).
    // Every 10th transaction is the free-wash claim, not an earned stamp.
    function buildClient(record, paidOrders) {
        const orders = paidOrders.filter(function (o) {
            return o.customerId === record.mongoId;
        }).sort(function (a, b) {
            return new Date(a.date) - new Date(b.date);
        });

        const paperCount = cleanStamps(record.openingStamps);

        // The paper stamps were earned before the first system order,
        // so they never get a date later than it.
        let paperTime = new Date(record.dateAdded).getTime();
        if (!Number.isFinite(paperTime)) paperTime = Date.now();
        if (orders.length) paperTime = Math.min(paperTime, new Date(orders[0].date).getTime());
        const paperDate = new Date(paperTime).toISOString();

        const entries = [];
        for (let i = 0; i < paperCount; i++) {
            entries.push({ orderId: null, date: paperDate });
        }
        orders.forEach(function (order) { entries.push(order); });

        return {
            id: record.id,
            mongoId: record.mongoId,
            name: record.name,
            contact: record.contact,
            transactions: entries.map(function (entry, index) {
                return {
                    orderId: entry.orderId,
                    date: entry.date,
                    type: (index + 1) % TRANSACTIONS_PER_REWARD === 0 ? "free-wash" : "stamp"
                };
            })
        };
    }

    // The clients are the client accounts in MongoDB (archived ones are not listed)
    // and the stamps come from their paid orders in MongoDB.
    let clients = [];

    async function loadClientsFromDatabase() {
        try {
            const responses = await Promise.all([
                fetch(API + "/users"),
                fetch(API + "/orders")
            ]);

            if (!responses[0].ok) throw new Error("Could not load clients");
            if (!responses[1].ok) throw new Error("Could not load orders");

            const users = await responses[0].json();
            const orders = await responses[1].json();

            if (!Array.isArray(users) || !Array.isArray(orders)) {
                throw new Error("The server did not return a list");
            }

            const paid = orders.filter(function (o) {
                return o.status === "paid" && o.payment;
            }).map(function (o) {
                return {
                    orderId: o.orderNumber,
                    customerId: String(o.customerId),
                    date: o.payment.at || o.updatedAt || o.createdAt
                };
            });

            // same client numbers (CLT-001 ...) as the client pages: position among all clients
            const clientUsers = users.filter(function (u) { return u.role === "client"; });

            clients = clientUsers.map(function (user, index) {
                return {
                    user: user,
                    number: "CLT-" + String(index + 1).padStart(3, "0")
                };
            }).filter(function (entry) {
                return !entry.user.archived;
            }).map(function (entry) {
                return buildClient({
                    mongoId: String(entry.user._id),
                    id: entry.number,
                    name: entry.user.fullname || entry.user.username || "Client",
                    contact: entry.user.contact || "",
                    openingStamps: entry.user.openingStamps,
                    dateAdded: entry.user.createdAt
                }, paid);
            });

            render();

        } catch (error) {
            console.error("REWARDS ERROR:", error);
            showToast("Could not load rewards: " + error.message);
        }
    }


    /* =====================================================
       KEEP THE SEARCH AND SORT
       Saved in this browser (per account) and put back when the page opens.
    ====================================================== */

    const FILTERS_KEY = (function () {
        let who = "guest";

        try {
            const session = JSON.parse(sessionStorage.getItem("rhajj.session"));
            if (session && session.id) who = (session.role || "user") + "." + session.id;
        } catch (error) {
            // no session: the guest key is used
        }

        return "rhajj.rewardsFilters.v1." + who;
    })();

    function saveFilters() {
        try {
            localStorage.setItem(FILTERS_KEY, JSON.stringify({
                search: searchInput.value,
                sort: sortSelect.value
            }));
        } catch (error) {
            // storage blocked or full: they just reset on refresh
        }
    }

    function restoreFilters() {
        try {
            const filters = JSON.parse(localStorage.getItem(FILTERS_KEY));
            if (!filters) return;

            searchInput.value = filters.search || "";
            searchClear.hidden = searchInput.value === "";

            const exists = Array.prototype.some.call(sortSelect.options, function (option) {
                return option.value === filters.sort;
            });
            if (exists) sortSelect.value = filters.sort;
        } catch (error) {
            // damaged saved filters: start with the defaults
        }
    }


    /* =====================================================
       SIDEBAR
    ====================================================== */

    document.querySelectorAll("a.nav-item").forEach(function (link) {
        const target = (link.getAttribute("href") || "").split("/").pop();
        link.classList.toggle("active", target === "rewards.html");
    });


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

    function formatDate(iso) {
        return new Date(iso).toLocaleDateString("en-US", {
            month: "short",
            day: "numeric",
            year: "numeric"
        });
    }

    function formatTime(iso) {
        return new Date(iso).toLocaleTimeString("en-US", {
            hour: "numeric",
            minute: "2-digit"
        });
    }

    // Derive the client's current card and claimed free washes from transactions.
    function derive(client) {
        const transactions = client.transactions;
        const stamps = transactions.filter(function (transaction) {
            return transaction.type === "stamp";
        });
        const claims = transactions.filter(function (transaction) {
            return transaction.type === "free-wash";
        });
        const progress = Math.max(0, Math.min(STAMPS_PER_CARD, stamps.length - claims.length * STAMPS_PER_CARD));

        return {
            totalTransactions: transactions.length,
            stamps: stamps,
            totalStamps: stamps.length,
            paperStamps: stamps.filter(function (stamp) { return stamp.orderId == null; }).length,
            claims: claims,
            completed: claims.length,
            claimed: claims.length,
            progress: progress,
            last: stamps.length ? stamps[stamps.length - 1] : null
        };
    }

    function toGoText(d) {
        if (d.totalStamps === 0) return "No stamps yet";
        if (d.progress === 0) return "New card";
        if (d.progress === STAMPS_PER_CARD) return "Free wash on 10th transaction";

        const left = STAMPS_PER_CARD - d.progress;
        return left + (left === 1 ? " stamp to go" : " stamps to go");
    }

    function initials(name) {
        const parts = name.trim().split(/\s+/);
        return (parts[0].charAt(0) + (parts.length > 1 ? parts[parts.length - 1].charAt(0) : "")).toUpperCase();
    }

    let toastTimer = null;

    function showToast(message) {
        toast.innerHTML = '<i class="icon-circle-check"></i><span></span>';
        toast.querySelector("span").textContent = message;
        toast.hidden = false;

        clearTimeout(toastTimer);
        toastTimer = setTimeout(function () {
            toast.hidden = true;
        }, 2600);
    }


    /* =====================================================
       SEARCH + SORT
    ====================================================== */

    function getVisibleClients() {
        const query = searchInput.value.trim().toLowerCase();

        const list = clients.filter(function (client) {
            if (!query) return true;

            const d = derive(client);
            const haystack = [
                client.name,
                client.id,
                client.contact,
                d.progress + "/" + STAMPS_PER_CARD,
                d.completed + " cards",
                d.claimed + " free washes claimed",
                d.last ? formatDate(d.last.date) + " " + (d.last.orderId || "paper card") : ""
            ].join(" ").toLowerCase();

            return haystack.indexOf(query) !== -1;
        });

        const byName = function (a, b) {
            return a.name.localeCompare(b.name, undefined, { sensitivity: "base" });
        };

        const by = function (getNumber, direction) {
            return function (a, b) {
                return direction * (getNumber(derive(a)) - getNumber(derive(b))) || byName(a, b);
            };
        };

        const sorters = {
            "name-asc": byName,
            "name-desc": function (a, b) { return byName(b, a); },
            "progress-desc": by(function (d) { return d.progress; }, -1),
            "progress-asc": by(function (d) { return d.progress; }, 1),
            "claims-desc": by(function (d) { return d.claimed; }, -1),
            "recent": by(function (d) { return d.last ? new Date(d.last.date).getTime() : 0; }, -1)
        };

        list.sort(sorters[sortSelect.value] || byName);
        return list;
    }


    /* =====================================================
       RENDER TABLE
    ====================================================== */

    function render() {
        saveFilters();
        const list = getVisibleClients();

        clientsBody.innerHTML = list.map(function (client) {
            const d = derive(client);

            let dots = "";
            for (let i = 1; i <= TRANSACTIONS_PER_REWARD; i++) {
                if (i === TRANSACTIONS_PER_REWARD) {
                    // The 10th position is a remark/milestone, not an earned stamp.
                    dots += '<span class="pd reward-marker" title="10th transaction: free wash up to 5 kg">*</span>';
                } else {
                    dots += '<span class="pd' + (i <= d.progress ? " on" : "") + '"></span>';
                }
            }

            const progressButton =
                '<button type="button" class="progress-btn" data-action="stamps" data-id="' + esc(client.id) + '" ' +
                    'title="See stamp history and the 10th-transaction free-wash marker" ' +
                    'aria-label="Stamp progress for ' + esc(client.name) + ': ' + d.progress + ' of ' + TRANSACTIONS_PER_REWARD + ' positions. The marked 10th position is the free 5 kg wash. Open stamp history">' +
                    '<span class="dots" aria-hidden="true">' + dots + '</span>' +
                    '<span class="ptext"><strong>' + d.progress + ' / ' + TRANSACTIONS_PER_REWARD + '</strong><em>' + esc(toGoText(d)) + '</em></span>' +
                    '<span class="progress-remark"><b>*</b> 10th transaction: free 5 kg wash</span>' +
                '</button>';

            const claimsCell = d.claimed === 0
                ? '<span class="cards-none"><strong>0</strong><span>claimed</span></span>'
                : '<button type="button" class="cards-btn" data-action="cards" data-id="' + esc(client.id) + '" ' +
                      'title="See the history of claimed free washes" ' +
                      'aria-label="' + esc(client.name) + ' claimed ' + d.claimed + ' free washes. Open reward history">' +
                      '<i class="icon-gift"></i>' +
                      '<strong>' + d.claimed + '</strong>' +
                      '<span>' + (d.claimed === 1 ? "wash claimed" : "washes claimed") + '</span>' +
                  '</button>';

            // A stamp from the paper card has no order number
            const last = d.last
                ? '<div class="last-stamp">' + esc(formatDate(d.last.date)) +
                      '<span class="cell-sub">' + (d.last.orderId ? '#' + esc(d.last.orderId) : 'Paper card') + '</span></div>'
                : '<span class="no-reward">No stamps yet</span>';

            return (
                '<tr>' +
                    '<td class="cell-staff" data-label="Client">' +
                        '<div class="person">' +
                            '<span class="avatar">' + esc(initials(client.name)) + '</span>' +
                            '<div>' +
                                '<strong>' + esc(client.name) + '</strong>' +
                                '<span>' + esc(client.id) + '</span>' +
                            '</div>' +
                        '</div>' +
                    '</td>' +
                    '<td data-label="Stamp progress">' + progressButton + '</td>' +
                    '<td data-label="Free washes claimed">' + claimsCell + '</td>' +
                    '<td class="date-cell" data-label="Last stamp">' + last + '</td>' +
                '</tr>'
            );
        }).join("");

        emptyState.hidden = list.length !== 0;
        resultCount.textContent =
            "Showing " + list.length + " of " + clients.length + " client" + (clients.length === 1 ? "" : "s");
    }


    /* =====================================================
       SEARCH / SORT / REFRESH EVENTS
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

    sortSelect.addEventListener("change", render);

    refreshButton.addEventListener("click", async function () {
        refreshButton.classList.add("loading");
        refreshButton.disabled = true;

        await loadClientsFromDatabase();

        refreshButton.classList.remove("loading");
        refreshButton.disabled = false;
        showToast("Rewards refreshed");
    });

    // clients and orders live in MongoDB: reload when the tab is opened again
    document.addEventListener("visibilitychange", function () {
        if (!document.hidden) loadClientsFromDatabase();
    });


    /* =====================================================
       STAMP TILES
    ====================================================== */

    function stampTile(number, stamp) {
        if (!stamp) {
            return '<li class="stamp empty">' +
                       '<span class="stamp-no">' + number + '</span>' +
                       '<div><em>Not yet earned</em></div>' +
                   '</li>';
        }

        // A stamp counted from the client's paper card has no order or time
        if (stamp.orderId == null) {
            return '<li class="stamp done">' +
                       '<span class="stamp-no">' + number + '</span>' +
                       '<div>' +
                           '<strong>Paper card</strong>' +
                           '<span class="sub">Counted ' + esc(formatDate(stamp.date)) + '</span>' +
                       '</div>' +
                   '</li>';
        }

        return '<li class="stamp done">' +
                   '<span class="stamp-no">' + number + '</span>' +
                   '<div>' +
                       '<strong>' + esc(formatDate(stamp.date)) + '</strong>' +
                       '<span class="sub">#' + esc(stamp.orderId) + ' \u00b7 ' + esc(formatTime(stamp.date)) + '</span>' +
                   '</div>' +
               '</li>';
    }

    function rewardMarkerTile(claim) {
        if (claim) {
            return '<li class="stamp reward-marker-tile claimed">' +
                       '<span class="stamp-no">10*</span>' +
                       '<div>' +
                           '<strong>Free 5 kg wash claimed</strong>' +
                           '<span class="sub">#' + esc(claim.orderId) + ' · ' + esc(formatDate(claim.date)) + ' · 10th transaction</span>' +
                       '</div>' +
                   '</li>';
        }

        return '<li class="stamp reward-marker-tile">' +
                   '<span class="stamp-no">10*</span>' +
                   '<div>' +
                       '<strong>Free 5 kg wash</strong>' +
                       '<span class="sub">10th transaction · reward marker</span>' +
                   '</div>' +
               '</li>';
    }

    function stampTiles(stamps, claim) {
        let html = "";
        for (let i = 0; i < STAMPS_PER_CARD; i++) {
            html += stampTile(i + 1, stamps[i]);
        }
        // Keep a 10th position visible as a marked reward milestone, not a stamp.
        html += rewardMarkerTile(claim || null);
        return html;
    }


    /* =====================================================
       MODAL HELPERS
    ====================================================== */

    let activeClientId = null;

    function openBackdrop(backdrop) {
        backdrop.hidden = false;
        document.body.style.overflow = "hidden";
    }

    function closeBackdrop(backdrop) {
        backdrop.hidden = true;
        if (stampBackdrop.hidden && cardsBackdrop.hidden) {
            document.body.style.overflow = "";
        }
    }

    [stampBackdrop, cardsBackdrop].forEach(function (backdrop) {
        backdrop.addEventListener("mousedown", function (event) {
            if (event.target === backdrop) closeBackdrop(backdrop);
        });
    });

    document.addEventListener("keydown", function (event) {
        if (event.key !== "Escape") return;
        if (!cardsBackdrop.hidden) closeBackdrop(cardsBackdrop);
        else if (!stampBackdrop.hidden) closeBackdrop(stampBackdrop);
    });


    /* =====================================================
       STAMP HISTORY: the current 9-stamp card
    ====================================================== */

    function openStamps(client) {
        const d = derive(client);
        activeClientId = client.id;

        // A free-wash claim closes the previous 9-stamp card.
        const current = d.stamps.slice(d.completed * STAMPS_PER_CARD);
        const cardNumber = d.completed + 1;

        stampSubtitle.textContent = client.name + " \u00b7 " + client.id;
        stampProgressText.textContent =
            d.progress + " / " + TRANSACTIONS_PER_REWARD + " positions on card " + cardNumber;

        if (d.progress === 0 && d.completed > 0) {
            stampProgressNote.textContent = "A new 9-stamp card has started";
        } else if (d.progress === 0) {
            stampProgressNote.textContent = "No stamps yet";
        } else if (d.progress === STAMPS_PER_CARD) {
            stampProgressNote.textContent = "The next transaction is the free wash (up to 5 kg). It is claimed on the spot.";
        } else {
            const left = STAMPS_PER_CARD - d.progress;
            stampProgressNote.textContent = left + (left === 1 ? " more stamp" : " more stamps") +
                " before the 10th transaction, which is the free wash.";
        }

        stampBar.style.width = (d.progress / TRANSACTIONS_PER_REWARD * 100) + "%";
        stampGrid.innerHTML = stampTiles(current, null);
        stampToCards.hidden = d.completed === 0;

        openBackdrop(stampBackdrop);
    }

    stampClose.addEventListener("click", function () { closeBackdrop(stampBackdrop); });
    stampDone.addEventListener("click", function () { closeBackdrop(stampBackdrop); });

    stampToCards.addEventListener("click", function () {
        const client = clients.find(function (c) { return c.id === activeClientId; });
        closeBackdrop(stampBackdrop);
        if (client) openCards(client);
    });


    /* =====================================================
       FREE-WASH HISTORY: every 10th transaction claim
    ====================================================== */

    function openCards(client) {
        const d = derive(client);
        activeClientId = client.id;

        cardsSubtitle.textContent = client.name + " \u00b7 " + client.id;
        cardsSummary.innerHTML =
            '<span class="cs-chip"><strong>' + d.totalTransactions + '</strong> total transactions</span>' +
            '<span class="cs-chip"><strong>' + d.totalStamps + '</strong> stamps earned</span>' +
            (d.paperStamps > 0
                ? '<span class="cs-chip"><strong>' + d.paperStamps + '</strong> from the paper card</span>'
                : '') +
            '<span class="cs-chip"><strong>' + d.claimed + '</strong> free 5 kg washes claimed</span>';

        const items = [];

        // The current card in progress (or all 9 stamps earned, awaiting its 10th transaction).
        if (d.progress > 0) {
            const current = d.stamps.slice(d.completed * STAMPS_PER_CARD);
            const isReadyForFreeWash = d.progress === STAMPS_PER_CARD;

            items.push(
                '<details class="card-item in-progress"' + (items.length === 0 ? " open" : "") + '>' +
                    '<summary>' +
                        '<span class="ci-no"><i class="icon-hourglass"></i></span>' +
                        '<div class="ci-main">' +
                            '<strong>Card ' + (d.completed + 1) + '</strong>' +
                            '<span>' + d.progress + ' of ' + STAMPS_PER_CARD + ' stamps \u00b7 started ' + esc(formatDate(current[0].date)) + '</span>' +
                        '</div>' +
                        (isReadyForFreeWash
                            ? '<span class="ci-badge next">Free wash next</span>'
                            : '<span class="ci-badge progress">In progress</span>') +
                        '<i class="icon-chevron-down ci-chevron"></i>' +
                    '</summary>' +
                    '<div class="card-body"><ol class="stamp-grid">' + stampTiles(current, null) + '</ol></div>' +
                '</details>'
            );
        }

        // Completed cards include the marked 10th position with its claim details.
        for (let n = d.completed; n >= 1; n--) {
            const stamps = d.stamps.slice((n - 1) * STAMPS_PER_CARD, n * STAMPS_PER_CARD);
            const claim = d.claims[n - 1];
            const lastEarnedStamp = stamps[STAMPS_PER_CARD - 1];
            const detail = STAMPS_PER_CARD + " stamps completed " + formatDate(lastEarnedStamp.date) +
                " \u00b7 free 5 kg wash claimed " + formatDate(claim.date) + " (#" + claim.orderId + ")";

            items.push(
                '<details class="card-item"' + (items.length === 0 ? " open" : "") + '>' +
                    '<summary>' +
                        '<span class="ci-no"><i class="icon-award"></i></span>' +
                        '<div class="ci-main">' +
                            '<strong>Card ' + n + '</strong>' +
                            '<span>' + esc(detail) + '</span>' +
                        '</div>' +
                        '<span class="ci-badge claimed">5 kg wash claimed</span>' +
                        '<i class="icon-chevron-down ci-chevron"></i>' +
                    '</summary>' +
                    '<div class="card-body"><ol class="stamp-grid">' + stampTiles(stamps, claim) + '</ol></div>' +
                '</details>'
            );
        }

        cardsList.innerHTML = items.length
            ? items.join("")
            : '<div class="empty-state"><i class="icon-award"></i><strong>No free washes claimed yet</strong><span>A free wash is recorded here when the client claims it on the 10th transaction.</span></div>';

        openBackdrop(cardsBackdrop);
    }

    cardsClose.addEventListener("click", function () { closeBackdrop(cardsBackdrop); });
    cardsDone.addEventListener("click", function () { closeBackdrop(cardsBackdrop); });


    /* =====================================================
       TABLE CLICKS
    ====================================================== */

    clientsBody.addEventListener("click", function (event) {
        const button = event.target.closest("button[data-action]");
        if (!button) return;

        const client = clients.find(function (c) { return c.id === button.dataset.id; });
        if (!client) return;

        if (button.dataset.action === "stamps") openStamps(client);
        if (button.dataset.action === "cards") openCards(client);
    });


    /* =====================================================
       START
    ====================================================== */

    restoreFilters();
    loadClientsFromDatabase();

});
