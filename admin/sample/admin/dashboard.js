/* =========================================================
   RHAJJ LAUNDRY SHOP
   ADMIN DASHBOARD
========================================================= */

document.addEventListener("DOMContentLoaded", function () {

    /* =====================================================
       ELEMENTS
    ====================================================== */

    const sidebar = document.getElementById("sidebar");
    const sidebarOverlay = document.getElementById("sidebarOverlay");
    const mobileMenu = document.getElementById("mobileMenu");
    const mobileClose = document.getElementById("mobileClose");
    const currentDate = document.getElementById("currentDate");

    const accountsToggle = document.getElementById("accountsToggle");
    const accountsSubmenu = document.getElementById("accountsSubmenu");


    /* =====================================================
       CURRENT DATE
    ====================================================== */

    if (currentDate) {
        currentDate.textContent = new Date().toLocaleDateString("en-US", {
            month: "long",
            day: "numeric",
            year: "numeric"
        });
    }


    /* =====================================================
       MOBILE SIDEBAR
    ====================================================== */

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


    /* =====================================================
       ACCOUNTS DROPDOWN  (Staff / Logistics / Client)
    ====================================================== */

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

    // On the Accounts page, open the menu and highlight the active role.
    // Example: accounts.html?role=logistics
    const onAccountsPage = window.location.pathname.endsWith("accounts.html");

    if (onAccountsPage) {
        const role = new URLSearchParams(window.location.search).get("role");

        setAccountsOpen(true);
        accountsToggle.classList.add("current");

        document.querySelectorAll(".sub-item").forEach(function (item) {
            item.classList.toggle("active", item.dataset.role === role);
        });
    } else {
        setAccountsOpen(false);
    }


    /* =====================================================
       POPULAR SERVICES — share-of-orders meters
    ====================================================== */

    const serviceCards = document.querySelectorAll(".service-card[data-count]");

    let totalOrders = 0;

    serviceCards.forEach(function (card) {
        totalOrders += Number(card.dataset.count) || 0;
    });

    serviceCards.forEach(function (card) {
        const count = Number(card.dataset.count) || 0;
        const percent = totalOrders ? Math.round((count / totalOrders) * 100) : 0;

        const fill = card.querySelector(".service-meter-fill");
        const label = card.querySelector(".service-share");

        if (label) {
            label.textContent = percent + "% of all service orders";
        }

        // Small delay so the bar visibly fills after load
        if (fill) {
            requestAnimationFrame(function () {
                setTimeout(function () {
                    fill.style.width = percent + "%";
                }, 150);
            });
        }
    });



    /* =====================================================
       PROFILE DROPDOWN
    ====================================================== */

    const profile = document.getElementById("profile");
    const profileButton = document.getElementById("profileButton");
    const profileMenu = document.getElementById("profileMenu");
    const logoutButton = document.getElementById("logoutButton");

    function setProfileOpen(isOpen) {
        if (!profileButton || !profileMenu) return;

        profileButton.setAttribute("aria-expanded", String(isOpen));
        profileMenu.hidden = !isOpen;
    }

    if (profileButton) {
        profileButton.addEventListener("click", function (event) {
            event.stopPropagation();
            setProfileOpen(profileMenu.hidden);
        });
    }

    // Click anywhere outside the menu to close it
    document.addEventListener("click", function (event) {
        if (profile && !profile.contains(event.target)) {
            setProfileOpen(false);
        }
    });

    if (logoutButton) {
        logoutButton.addEventListener("click", function () {
            // Replace with your real logout (clear session, then redirect)
            window.location.href = "login.html";
        });
    }

    /* =====================================================
       ESCAPE KEY
    ====================================================== */

    document.addEventListener("keydown", function (event) {
        if (event.key === "Escape") {
            closeSidebar();
            setProfileOpen(false);
        }
    });

});
