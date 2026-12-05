// The login page, found from where this script file lives (admin/dashboard.js), so the
// same link is right on every page that loads this file, whatever its folder depth.
const loginUrl = "/login/login.html";

/* =========================================================
   ACCOUNT API (shared by the Settings pages of admin, staff, logistics and client)
   Every call goes to the server, which saves in MongoDB:
     GET   /account/:id            load my account
     PATCH /account/:id/profile    save name, contact number, email, username
     POST  /account/:id/password   change my password
   After a profile save, "rhajj-profile-saved" is fired so the header
   profile menu shows the new details at once on the same page, and the
   login session is updated so the other pages show them too.
========================================================= */
window.rhajjAccountApi = (function () {
    "use strict";

    const API = "";
    const SESSION_KEY = "rhajj.session";

    function readSession() {
        try {
            const text = sessionStorage.getItem(SESSION_KEY);
            const parsed = text ? JSON.parse(text) : null;
            return parsed && parsed.id ? parsed : null;
        } catch (error) {
            return null;
        }
    }

    async function request(method, path, body) {
        try {
            const response = await fetch(API + path, {
                method: method,
                headers: { "Content-Type": "application/json" },
                body: body === undefined ? undefined : JSON.stringify(body)
            });

            const data = await response.json().catch(function () { return {}; });

            return { ok: response.ok, status: response.status, data: data || {} };

        } catch (error) {
            console.error("ACCOUNT API ERROR:", error);

            return {
                ok: false,
                status: 0,
                data: { message: "Cannot reach the server. Make sure it is running, then try again." }
            };
        }
    }

    function noSession() {
        return { ok: false, status: 401, data: { message: "You are not logged in. Please log in again." } };
    }

    function loadMe() {
        const session = readSession();
        if (!session) return Promise.resolve(noSession());

        return request("GET", "/account/" + encodeURIComponent(session.id));
    }

    function updateProfile(fields) {
        const session = readSession();
        if (!session) return Promise.resolve(noSession());

        return request("PATCH", "/account/" + encodeURIComponent(session.id) + "/profile", fields);
    }

    function changePassword(currentPassword, newPassword) {
        const session = readSession();
        if (!session) return Promise.resolve(noSession());

        return request("POST", "/account/" + encodeURIComponent(session.id) + "/password", {
            currentPassword: currentPassword,
            newPassword: newPassword
        });
    }

    // the saved account (as MongoDB now holds it) goes into the login session,
    // then the header of this page is redrawn
    function afterProfileSaved(user) {
        const session = readSession();

        if (session && user) {
            session.name = user.fullname || session.name;
            session.fullname = user.fullname || session.fullname;
            session.username = user.username || "";
            session.email = user.email || "";
            session.contact = user.contact || "";

            try {
                sessionStorage.setItem(SESSION_KEY, JSON.stringify(session));
            } catch (error) {
                // blocked storage: the other pages read MongoDB anyway
            }
        }

        document.dispatchEvent(new CustomEvent("rhajj-profile-saved", { detail: user }));
    }

    return {
        loadMe: loadMe,
        updateProfile: updateProfile,
        changePassword: changePassword,
        afterProfileSaved: afterProfileSaved
    };
})();

document.addEventListener("DOMContentLoaded", function () {

    /* elements*/

    const sidebar = document.getElementById("sidebar");
    const sidebarOverlay = document.getElementById("sidebarOverlay");
    const mobileMenu = document.getElementById("mobileMenu");
    const mobileClose = document.getElementById("mobileClose");
    const currentDate = document.getElementById("currentDate");

    const accountsToggle = document.getElementById("accountsToggle");
    const accountsSubmenu = document.getElementById("accountsSubmenu");

    const profile = document.getElementById("profile");
    const profileButton = document.getElementById("profileButton");
    const profileMenu = document.getElementById("profileMenu");
    const logoutButton = document.getElementById("logoutButton");

    const notifWrap = document.getElementById("notif");
    const notifButton = document.getElementById("notifButton");
    const notifMenu = document.getElementById("notifMenu");
    const notifList = document.getElementById("notifList");
    const notifBadge = document.getElementById("notifBadge");
    const notifMarkAll = document.getElementById("notifMarkAll");


    /* current date */

    if (currentDate) {
        currentDate.textContent = new Date().toLocaleDateString("en-US", {
            month: "long",
            day: "numeric",
            year: "numeric"
        });
    }


    /* mobile sidebar */

    function openSidebar() {
        sidebar.classList.add("open");
        sidebarOverlay.classList.add("show");
        document.body.style.overflow = "hidden";
    }

    function closeSidebar() {
        sidebar.classList.remove("open");
        sidebarOverlay.classList.remove("show");
        document.body.style.overflow = "";
    }

    if (mobileMenu) mobileMenu.addEventListener("click", openSidebar);
    if (mobileClose) mobileClose.addEventListener("click", closeSidebar);
    if (sidebarOverlay) sidebarOverlay.addEventListener("click", closeSidebar);

    // Close the mobile sidebar when a real link is tapped
    // (the Accounts toggle is a button, so it keeps the menu open)
    document.querySelectorAll("a.nav-item, a.sub-item").forEach(function (link) {
        link.addEventListener("click", function () {
            if (window.innerWidth <= 800) {
                closeSidebar();
            }
        });
    });


    /* accs dropdown*/

    function setAccountsOpen(isOpen) {
        if (!accountsToggle || !accountsSubmenu) return;

        accountsToggle.setAttribute("aria-expanded", String(isOpen));
        accountsSubmenu.classList.toggle("open", isOpen);

        // Hide collapsed links from keyboard / screen readers
        accountsSubmenu.querySelectorAll("a").forEach(function (link) {
            link.tabIndex = isOpen ? 0 : -1;
        });
    }

    

    if (accountsToggle) {
        accountsToggle.addEventListener("click", function () {
            const isOpen =
                accountsToggle.getAttribute("aria-expanded") === "true";
            setAccountsOpen(!isOpen);
        });
    }

    // accounts page, open the menu and highlight the active role.

    const onAccountsPage = window.location.pathname.endsWith("accounts.html");

    
    if (onAccountsPage && accountsToggle) {
        const role = new URLSearchParams(window.location.search).get("role");

        setAccountsOpen(true);
        accountsToggle.classList.add("current");

        document.querySelectorAll("#accountsSubmenu .sub-item").forEach(function (item) {
            item.classList.toggle("active", item.dataset.role === role);
        });
    } else {
        setAccountsOpen(false);
    }


    /* headers menu */

    function setProfileOpen(isOpen) {
        if (!profileButton || !profileMenu) return;

        profileButton.setAttribute("aria-expanded", String(isOpen));
        profileMenu.hidden = !isOpen;
    }

    function setNotifOpen(isOpen) {
        if (!notifButton || !notifMenu) return;

        notifButton.setAttribute("aria-expanded", String(isOpen));
        notifMenu.hidden = !isOpen;
    }

    function closeAllMenus() {
        setProfileOpen(false);
        setNotifOpen(false);
    }

    if (profileButton) {
        profileButton.addEventListener("click", function () {
            const willOpen = profileMenu.hidden;

            closeAllMenus();              // closes notifications too
            setProfileOpen(willOpen);
        });
    }

    if (notifButton) {
        notifButton.addEventListener("click", function () {
            const willOpen = notifMenu.hidden;

            closeAllMenus();              // closes profile too
            setNotifOpen(willOpen);
        });
    }

    document.addEventListener("click", function (event) {
        const path = event.composedPath();

        if (profile && !path.includes(profile)) {
            setProfileOpen(false);
        }

        if (notifWrap && !path.includes(notifWrap)) {
            setNotifOpen(false);
        }
    });

    if (logoutButton) {
        logoutButton.addEventListener("click", function () {
                        // Replace with your real logout (call the server to end the session, then redirect)
            try {
                sessionStorage.removeItem("rhajj.session");
                sessionStorage.removeItem("rhajj.client.preview");
            } catch (error) {
                // blocked storage: nothing to clear
            }

            window.location.href = "/login/login.html";
        });
    }


    /* logged-in account + notifications (admin, staff, logistics)
       Both read the real account and orders from MongoDB.
       Client pages do their own header in client/shared/client-base.js,
       so this part stays out of their way. */

    const USERS_URL = "/users";
    const NOTIF_POLL_MS = 30000;

    function readSession() {
        try {
            const text = sessionStorage.getItem("rhajj.session");
            const parsed = text ? JSON.parse(text) : null;
            return parsed && parsed.id ? parsed : null;
        } catch (error) {
            return null;
        }
    }

    const session = readSession();
    const sessionRole = session ? String(session.role || "").toLowerCase() : "";
    const isClientPage = sessionRole === "client";
    const isLogistics = sessionRole.indexOf("logistic") !== -1;

    function shortDateTime(iso) {
        const d = new Date(iso);
        if (isNaN(d.getTime())) return "";

        return d.toLocaleDateString("en-US", { month: "short", day: "numeric" }) + ", " +
               d.toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" });
    }

    function loginText(iso) {
        const d = new Date(iso);
        if (isNaN(d.getTime())) return "Today";

        const now = new Date();
        const sameDay = d.getFullYear() === now.getFullYear() &&
            d.getMonth() === now.getMonth() &&
            d.getDate() === now.getDate();

        const time = d.toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" });
        return sameDay ? "Today, " + time : shortDateTime(iso);
    }

    function timeAgo(iso) {
        const t = new Date(iso).getTime();
        if (!Number.isFinite(t)) return "";

        const minutes = Math.max(0, Math.round((Date.now() - t) / 60000));
        if (minutes < 1) return "Just now";
        if (minutes < 60) return minutes + " min ago";

        const hours = Math.round(minutes / 60);
        if (hours < 24) return hours + (hours === 1 ? " hr ago" : " hrs ago");

        const days = Math.round(hours / 24);
        if (days < 7) return days + (days === 1 ? " day ago" : " days ago");

        return shortDateTime(iso);
    }

    function money(amount) {
        return "\u20B1" + Number(amount).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
    }


    /* profile menu: show who is logged in */

    // the rows are found by their small label, so the page HTML needs no extra ids
    function setProfileRow(labelPattern, value) {
        document.querySelectorAll(".profile-details li").forEach(function (li) {
            const label = li.querySelector("span");
            const output = li.querySelector("strong");

            if (label && output && labelPattern.test(label.textContent.trim())) {
                output.textContent = value;
            }
        });
    }

    // every account works at the one branch
    const DEFAULT_BRANCH = "Caoayan, Ilocos Sur";

    // the logged-in account, as the profile menu shows it
    let account = null;
    let profileObserver = null;

    function accountFromUser(user) {
        return {
            id: user._id,
            name: String(user.fullname || user.username || "").trim() || "Account",
            role: String(user.role || sessionRole || ""),
            email: user.email || "",
            contact: user.contact || "",
            branch: user.branch || DEFAULT_BRANCH,
            username: user.username || ""
        };
    }

    // the login may have saved some details in the session: show them at once,
    // then replace them with the full MongoDB account
    function accountFromSession() {
        const name = String(session.fullname || session.name || session.username || "").trim();
        if (!name) return null;

        return {
            id: session.id,
            name: name,
            role: String(session.role || ""),
            email: session.email || "",
            contact: session.contact || "",
            branch: session.branch || DEFAULT_BRANCH,
            username: session.username || ""
        };
    }

    function fillProfileDom(who) {
        document.querySelectorAll(".profile-avatar").forEach(function (avatar) {
            avatar.textContent = who.name.charAt(0).toUpperCase();
        });

        const nameEl = document.getElementById("profileName") ||
            document.querySelector(".profile-head strong");
        if (nameEl) nameEl.textContent = who.name;

        document.querySelectorAll(".profile-role").forEach(function (el) {
            el.textContent = who.role.charAt(0).toUpperCase() + who.role.slice(1);
        });

        setProfileRow(/^e-?mail/i, who.email || "No email added");
        setProfileRow(/^contact/i, who.contact || "-");
        setProfileRow(/^branch/i, who.branch || DEFAULT_BRANCH);
        setProfileRow(/^last login/i, session && session.at ? loginText(session.at) : "Today");
    }

    // Some pages set their own sample profile (for example from a base script
    // that keeps a made-up user). Whenever the menu changes, or is opened, the
    // real account is written back, so the sample never stays on screen.
    function applyProfile() {
        if (!account) return;

        if (profileObserver) profileObserver.disconnect();
        fillProfileDom(account);
        watchProfile();
    }

    function watchProfile() {
        if (!profile || typeof MutationObserver === "undefined") return;

        if (!profileObserver) profileObserver = new MutationObserver(applyProfile);

        profileObserver.observe(profile, { childList: true, subtree: true, characterData: true });
    }

    // other scripts on the page (for example window.rhajjLogistics.profile) read the
    // account from their own object: give them the real one too
    function shareAccount(who) {
        window.rhajjAccount = who;

        ["rhajjLogistics", "rhajjStaff", "rhajjAdmin"].forEach(function (key) {
            const holder = window[key];

            if (holder && holder.profile && typeof holder.profile === "object") {
                holder.profile.id = who.id;
                holder.profile.name = who.name;
                holder.profile.fullName = who.name;
                holder.profile.role = who.role;
                holder.profile.email = who.email;
                holder.profile.contact = who.contact;
                holder.profile.branch = who.branch;
                holder.profile.username = who.username;
            }
        });

        document.dispatchEvent(new CustomEvent("rhajj-account-loaded", { detail: who }));
    }

    function setAccount(who) {
        account = who;
        shareAccount(who);
        applyProfile();
    }

    // a Settings page saved new details: redraw the profile menu right away
    document.addEventListener("rhajj-profile-saved", function (event) {
        const user = event.detail;
        if (!user) return;

        if (isClientPage) {
            // the client header is drawn by client-base.js
            if (window.rhajjClient && typeof window.rhajjClient.reload === "function") {
                window.rhajjClient.reload();
            }
            return;
        }

        setAccount(accountFromUser(user));
    });

    async function loadProfile() {
        if (!session || isClientPage) return;

        const early = accountFromSession();
        if (early) setAccount(early);

        // clicking the profile button always shows the real account
        if (profileButton) profileButton.addEventListener("click", applyProfile);

        try {
            const response = await fetch(USERS_URL);
            if (!response.ok) throw new Error("Could not load the account (" + response.status + ").");

            const users = await response.json();
            const user = Array.isArray(users)
                ? users.find(function (u) { return String(u._id) === String(session.id); })
                : null;

            if (!user) throw new Error("No account with id " + session.id + " was found in the database.");

            // the account was archived while this person was logged in: send them out
            if (user.archived) {
                try {
                    sessionStorage.removeItem(SESSION_KEY);
                    sessionStorage.removeItem("rhajj.client.preview");
                } catch (storageError) { /* ignore */ }

                window.location.replace(loginUrl + "?archived=1");
                return;
            }

            setAccount(accountFromUser(user));

        } catch (error) {
            console.error("PROFILE ERROR:", error);
        }
    }


    /* notifications
       The server (server.js) makes a notification when something happens and keeps it
       for the role it is meant for:
         admin + staff : a client placed an order, the client changed pick-up / delivery
         logistics     : a pick-up was approved, laundry is ready for delivery
       They are saved in MongoDB, so a person who was not logged in when it happened
       sees them (unread) the next time they log in. */

    const NOTIF_API = "";

    const NOTIF_ICONS = {
        "order-placed": "icon-shopping-bag",
        "return-changed": "icon-pencil",
        "pickup-approved": "icon-package",
        "delivery-ready": "icon-truck",
        "order-picked-up": "icon-package-check",
        "order-cancelled": "icon-ban"
    };

    // items come from the server: { id, type, title, lead, message, lines, createdAt, read }
    let notifications = [];
    let knownIds = null;

    function sendRead(path, body) {
        fetch(NOTIF_API + path, {
            method: "PATCH",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(body),
            keepalive: true
        }).catch(function (error) {
            console.warn("NOTIFICATIONS (read):", error);
        });
    }

    function renderNotifications() {
        if (!notifList) return;

        notifList.innerHTML = "";

        if (notifications.length === 0) {
            notifList.innerHTML =
                '<li class="notif-empty">No new notifications</li>';
        }

        notifications.forEach(function (n) {
            const li = document.createElement("li");
            li.className = "notif-item" + (n.read ? "" : " unread");

            li.innerHTML =
                '<div class="notif-icon"><i></i></div>' +
                '<div class="notif-body">' +
                    '<div class="notif-title"></div>' +
                    '<div class="notif-details"></div>' +
                    '<div class="notif-time"></div>' +
                '</div>' +
                '<span class="notif-dot"></span>';

            li.querySelector(".notif-icon i").className = NOTIF_ICONS[n.type] || "icon-bell";
            li.querySelector(".notif-title").textContent = n.title;
            li.querySelector(".notif-time").textContent = timeAgo(n.createdAt);

            // textContent keeps customer-entered text from being treated as HTML
            const details = li.querySelector(".notif-details");
            const lead = document.createElement("strong");
            lead.textContent = n.lead;
            details.appendChild(lead);
            details.appendChild(document.createTextNode(" " + n.message));

            (n.lines || []).forEach(function (line) {
                details.appendChild(document.createElement("br"));
                details.appendChild(document.createTextNode(line));
            });

            li.addEventListener("click", function () {
                n.read = true;
                sendRead("/notifications/" + encodeURIComponent(n.id) + "/read", { userId: session.id });
                renderNotifications();
                // Optional: window.location.href = "orders.html";
            });

            notifList.appendChild(li);
        });

        const unreadCount = notifications.filter(function (n) {
            return !n.read;
        }).length;

        if (notifBadge) {
            notifBadge.textContent = unreadCount > 9 ? "9+" : unreadCount;
            notifBadge.hidden = unreadCount === 0;
        }

        if (notifMarkAll) notifMarkAll.disabled = unreadCount === 0;
    }

    async function refreshNotifications() {
        if (!session || isClientPage) return;

        try {
            const response = await fetch(
                NOTIF_API + "/notifications?userId=" + encodeURIComponent(session.id) +
                "&role=" + encodeURIComponent(sessionRole)
            );
            if (!response.ok) throw new Error("Could not load notifications.");

            const list = await response.json();
            if (!Array.isArray(list)) throw new Error("Notifications API did not return an array.");

            const wasKnown = knownIds;
            knownIds = {};
            list.forEach(function (n) { knownIds[n.id] = true; });

            const hasNew = wasKnown && list.some(function (n) { return !n.read && !wasKnown[n.id]; });

            notifications = list;
            renderNotifications();

            // lets a page reload its own lists when something new came in
            if (hasNew) document.dispatchEvent(new CustomEvent("rhajj-orders-changed"));

        } catch (error) {
            console.warn("NOTIFICATIONS:", error);
        }
    }

    if (notifMarkAll) {
        notifMarkAll.addEventListener("click", function () {
            if (!session) return;

            notifications.forEach(function (n) { n.read = true; });
            sendRead("/notifications/read-all", { userId: session.id, role: sessionRole });
            renderNotifications();
        });
    }

    if (session && !isClientPage) {
        loadProfile();
        refreshNotifications();

        setInterval(refreshNotifications, NOTIF_POLL_MS);
        setInterval(renderNotifications, 60000);      // keeps "x min ago" fresh

        document.addEventListener("visibilitychange", function () {
            if (!document.hidden) refreshNotifications();
        });
    } else {
        renderNotifications();
    }


    /* escape key */

    document.addEventListener("keydown", function (event) {
        if (event.key === "Escape") {
            closeSidebar();
            closeAllMenus();
        }
    });

    const topbar = document.querySelector(".topbar");

    window.addEventListener("scroll", function () {
        topbar.classList.toggle("scrolled", window.scrollY > 4);
    });

    const currentPage = window.location.pathname.split("/").pop() || "dashboard.html";

    document.querySelectorAll("a.nav-item").forEach(function (link) {
        link.classList.toggle("active", link.getAttribute("href") === currentPage);
    });
    
    // Automatically highlight the current sidebar navigation
    const currentPath = window.location.pathname.replace(/\/$/, "");

    document.querySelectorAll("a.nav-item").forEach(function (link) {
        const targetPath = new URL(
            link.getAttribute("href"),
            document.baseURI
        ).pathname.replace(/\/$/, "");

        link.classList.toggle("active", targetPath === currentPath);
    });

    

    // Open the Accounts menu and highlight the sub-item that matches this page
    let activeSub = null;
    const here = new URL(window.location.href);

    document.querySelectorAll(".sub-item").forEach(function (item) {
        const target = new URL(item.getAttribute("href"), window.location.href);

        const samePage = target.pathname === here.pathname;
        const targetRole = target.searchParams.get("role");
        const sameRole = !targetRole || targetRole === here.searchParams.get("role");

        const isActive = samePage && sameRole;

        item.classList.toggle("active", isActive);
        if (isActive) activeSub = item;
    });

    if (activeSub && accountsToggle) {
        accountsToggle.classList.add("current");
        setAccountsOpen(true);
    } else {
        setAccountsOpen(false);
    }

    

    
    // Keep sidebar scroll position between navigation pages
    (function () {
        const sidebar = document.getElementById("sidebar");
        const storageKey = "rhajj_sidebar_scroll";

        if (!sidebar) return;

        // Restore the previous scroll position
        const savedScroll = sessionStorage.getItem(storageKey);

        if (savedScroll !== null) {
            sidebar.scrollTop = parseInt(savedScroll, 10);
        }

        // Save position before navigating
        sidebar.querySelectorAll("a").forEach(link => {
            link.addEventListener("click", function () {
                sessionStorage.setItem(
                    storageKey,
                    sidebar.scrollTop
                );
            });
        });
    })();
});