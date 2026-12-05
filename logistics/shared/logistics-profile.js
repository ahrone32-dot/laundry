/* =========================================================
   RHAJJ LAUNDRY SHOP — LOGISTICS PROFILE (shared by every logistics page)
   Load it after dashboard.js and before the page's own script.

   It keeps the logged-in logistics person in one place:
   - fills the profile menu in the header
   - gives the pages the name to record as "Picked up by" and "Delivered by"

   The details come from the real account in MongoDB: dashboard.js loads it
   (and reloads it after the Settings page saves), then tells this script
   through the "rhajj-account-loaded" event. Nothing here is made up any more.
========================================================= */

(function () {
    "use strict";

    // shown only for the split second before the account arrives from the server
    function startingProfile() {
        let session = null;

        try {
            const text = sessionStorage.getItem("rhajj.session");
            session = text ? JSON.parse(text) : null;
        } catch (error) {
            session = null;
        }

        const name = session ? String(session.fullname || session.name || session.username || "").trim() : "";

        return {
            id: session ? session.id : "",
            role: "logistics",
            name: name || "Logistics",
            fullName: name || "Logistics",
            contact: session && session.contact ? session.contact : "",
            email: session && session.email ? session.email : "",
            username: session && session.username ? session.username : ""
        };
    }

    const PROFILE = startingProfile();

    function applyToHeader() {
        const initial = (PROFILE.name || "L").charAt(0).toUpperCase();

        document.querySelectorAll(".profile-avatar").forEach(function (avatar) {
            avatar.textContent = initial;
        });

        const nameEl = document.querySelector(".profile-head strong");
        const emailEl = document.querySelector(".profile-email-value");
        const contactEl = document.querySelector(".profile-contact-value");

        if (nameEl) nameEl.textContent = PROFILE.name;
        if (emailEl) emailEl.textContent = PROFILE.email || "No email added";
        if (contactEl) contactEl.textContent = PROFILE.contact || "-";
    }

    // dashboard.js found (or reloaded) the real account: keep PROFILE the same
    document.addEventListener("rhajj-account-loaded", function (event) {
        const who = event.detail;
        if (!who) return;

        PROFILE.id = who.id;
        PROFILE.name = who.name;
        PROFILE.fullName = who.name;
        PROFILE.contact = who.contact;
        PROFILE.email = who.email;
        PROFILE.username = who.username;

        applyToHeader();
    });

    window.rhajjLogistics = {
        profile: PROFILE,
        applyToHeader: applyToHeader
    };

    document.addEventListener("DOMContentLoaded", function () {
        // an account that was already loaded before this script ran
        if (window.rhajjAccount) {
            PROFILE.name = window.rhajjAccount.name;
            PROFILE.fullName = window.rhajjAccount.name;
            PROFILE.contact = window.rhajjAccount.contact;
            PROFILE.email = window.rhajjAccount.email;
        }

        applyToHeader();
    });
})();
