/* =========================================================
   RHAJJ LAUNDRY SHOP
   LOGIN PAGE (all four roles)

   One login for admin, staff, logistics and clients. The person never
   picks a role: the account decides it, and the page opens that role's
   first page.

   IMPORTANT: this page has no server yet.
     - authenticate() is the one function to replace with the real login
       call. The server checks the password, and the server decides the role.
     - While PREVIEW_MODE is true, passwords are NOT checked. Never leave
       preview mode on a live site.
     - The password is only read from the field when the form is sent.
       It is never saved anywhere.
========================================================= */
const loginUrl = new URL("../login/login.html", document.currentScript.src).href;

document.addEventListener("DOMContentLoaded", function () {
    "use strict";

    /* =====================================================
       SETTINGS
    ====================================================== */

    // Shows the preview note and lets any password in. Set to false once
    // authenticate() calls a real server.
    const PREVIEW_MODE = false;

    // Where each role starts, relative to this page (login/login.html).
    // Check these against your real folders.
    const ROLE_HOME = {
        admin: "../admin/admin/dashboard.html",
        staff: "../staff/dashboard/dashboard.html",
        logistics: "../logistics/pickDeliver/pickupDeliver.html",
        client: "../client/dashboard/dashboard.html"
    };

    const ROLE_LABEL = {
        admin: "Administrator",
        staff: "Staff",
        logistics: "Logistics",
        client: "Client"
    };

    const CLIENTS_KEY = "rhajj.clients.v1";             // written by the Client accounts page
    const SESSION_KEY = "rhajj.session";                // who is logged in (no password), this browser tab only
    const CLIENT_PREVIEW_KEY = "rhajj.client.preview";  // tells the client pages which client is logged in

    const REDIRECT_DELAY = 700;


    /* =====================================================
       ELEMENTS
    ====================================================== */

    const byId = function (id) { return document.getElementById(id); };

    const form = byId("loginForm");
    const formAlert = byId("formAlert");
    const usernameField = byId("usernameField");
    const passwordField = byId("passwordField");
    const usernameInput = byId("username");
    const passwordInput = byId("password");
    const usernameError = byId("usernameError");
    const passwordError = byId("passwordError");
    const passwordToggle = byId("passwordToggle");
    const loginButton = byId("loginButton");
    const loginIcon = byId("loginIcon");
    const loginButtonText = byId("loginButtonText");
    const loginStatus = byId("loginStatus");
    const previewNote = byId("previewNote");

    let busy = false;


    /* =====================================================
       ACCOUNTS (preview only)
       INTEGRATION POINT: in the real system none of this exists in the
       browser. The server looks the account up, checks the hashed password,
       and answers with the account's role.

       Clients come from the list the Client accounts page saves. The team
       accounts below are made-up samples. Every username and email must be
       unique across all four roles, so one login can tell them apart.
    ====================================================== */

    const SAMPLE_TEAM = [
        { id: "ADM-001", role: "admin",     name: "Admin Name",     username: "admin",     email: "admin@rhajjlaundry.com" },
        { id: "STF-001", role: "staff",     name: "Maria Santos",   username: "msantos",   email: "" },
        { id: "STF-002", role: "staff",     name: "Ana Reyes",      username: "areyes",    email: "" },
        { id: "STF-003", role: "staff",     name: "Liza Bautista",  username: "lbautista", email: "" },
        { id: "LGS-001", role: "logistics", name: "Rico Manzano",   username: "rmanzano",  email: "" }
    ];

    // Sample clients, used only until the Client accounts page has saved its list
    const FALLBACK_CLIENTS = [
        { id: "CLT-001", firstName: "Elena",    lastName: "Cabanilla", username: "ecabanilla", email: "elena.c@gmail.com",   archived: false },
        { id: "CLT-002", firstName: "Roberto",  lastName: "Quilab",    username: "rquilab",    email: "",                    archived: false },
        { id: "CLT-003", firstName: "Grace",    lastName: "Ancheta",   username: "gancheta",   email: "grace.a@yahoo.com",   archived: false },
        { id: "CLT-004", firstName: "Danilo",   lastName: "Corpuz",    username: "dcorpuz",    email: "",                    archived: true  },
        { id: "CLT-005", firstName: "Teresita", lastName: "Domingo",   username: "tdomingo",   email: "tess.d@gmail.com",    archived: false },
        { id: "CLT-006", firstName: "Francis",  lastName: "Abad",      username: "fabad",      email: "",                    archived: false },
        { id: "CLT-007", firstName: "Marites",  lastName: "Gaerlan",   username: "mgaerlan",   email: "marites.g@gmail.com", archived: true  },
        { id: "CLT-008", firstName: "Bryan",    lastName: "Valdez",    username: "bvaldez",    email: "",                    archived: false }
    ];

    function loadClients() {
        try {
            const saved = JSON.parse(localStorage.getItem(CLIENTS_KEY));
            if (Array.isArray(saved) && saved.length) return saved;
        } catch (error) {
            // blocked or damaged storage: use the sample clients
        }
        return FALLBACK_CLIENTS;
    }

    // every account the preview knows about, in one shape
    function allAccounts() {
        const clients = loadClients().map(function (c) {
            return {
                id: c.id,
                role: "client",
                name: ((c.firstName || "") + " " + (c.lastName || "")).trim(),
                username: c.username || "",
                email: c.email || "",
                archived: Boolean(c.archived)
            };
        });

        return SAMPLE_TEAM.map(function (t) {
            return { id: t.id, role: t.role, name: t.name, username: t.username, email: t.email, archived: false };
        }).concat(clients);
    }

    // Matches the typed text to a username or an email, ignoring capital letters.
    function findMatches(identifier) {
        const wanted = identifier.trim().toLowerCase();

        return allAccounts().filter(function (a) {
            return a.username.toLowerCase() === wanted || (a.email !== "" && a.email.toLowerCase() === wanted);
        });
    }

    // INTEGRATION POINT: replace this whole function with the real login request, for example
    //   fetch("/api/auth/login", { method: "POST", credentials: "include",
    //       headers: { "Content-Type": "application/json" },
    //       body: JSON.stringify({ username: identifier, password: password }) })
    // The server must check the password hash, set a secure session cookie,
    // and answer { ok: true, account: { id, role, name } } or { ok: false, reason }.
    // reason is "invalid" (wrong name or password, never say which), "archived" or "locked".
    async function authenticate(identifier, password) {
        try {
            // the server accepts a username or an email in the same field
            const response = await fetch("/login", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                    identifier: identifier,
                    email: identifier,
                    password: password
                })
            });

            const data = await response.json().catch(function () { return {}; });

            if (!response.ok) {
                return {
                    ok: false,
                    reason: response.status === 403
                        ? "archived"
                        : (response.status === 401 || response.status === 400 ? "invalid" : "failed")
                };
            }

            return {
                ok: true,
                account: {
                    id: data.id,
                    role: data.role,
                    name: data.name
                }
            };

        } catch (error) {
            console.error("LOGIN ERROR:", error);

            return { ok: false, reason: "failed" };
        }
    }

    /* =====================================================
       SESSION
       The real session is a server cookie. This only remembers who
       logged in for this browser tab, so the pages can greet them.
       It never holds a password.
    ====================================================== */

    function startSession(account) {
        try {
            sessionStorage.setItem(SESSION_KEY, JSON.stringify({
                id: account.id,
                role: account.role,
                name: account.name,
                at: new Date().toISOString()
            }));

            // the client pages read this to know which client is logged in
            if (account.role === "client") sessionStorage.setItem(CLIENT_PREVIEW_KEY, account.id);
            else sessionStorage.removeItem(CLIENT_PREVIEW_KEY);
        } catch (error) {
            // blocked storage: the pages fall back to their sample account
        }
    }


    /* =====================================================
       MESSAGES
    ====================================================== */

    const MESSAGES = {
        invalid: "That username or password is not right. Please try again.",
        ambiguous: "More than one account uses that email. Please log in with your username.",
        archived: "This account has been archived.",
        locked: "Too many attempts. Please wait a few minutes, then try again.",
        failed: "We could not log you in right now. Please try again."
    };

    function setFieldError(field, errorEl, message) {
        errorEl.textContent = message || "";
        field.classList.toggle("invalid", Boolean(message));
    }

    function showAlert(message) {
        formAlert.innerHTML = '<i class="icon-circle-alert" aria-hidden="true"></i><span></span>';
        formAlert.querySelector("span").textContent = message;
        formAlert.hidden = false;
    }

    function clearMessages() {
        formAlert.hidden = true;
        loginStatus.textContent = "";
        setFieldError(usernameField, usernameError, "");
        setFieldError(passwordField, passwordError, "");
    }

    function setBusy(isBusy, label) {
        busy = isBusy;
        loginButton.disabled = isBusy;
        loginIcon.className = isBusy ? "icon-loader-circle spin" : "icon-log-in";
        loginButtonText.textContent = label || (isBusy ? "Checking" : "Log in");
    }


    /* =====================================================
       LOG IN
    ====================================================== */

    function handleResult(result) {
        if (!result || !result.ok) {
            const reason = result && MESSAGES[result.reason] ? result.reason : "failed";

            setBusy(false);
            showAlert(MESSAGES[reason]);
            passwordInput.value = "";
            usernameInput.focus();
            return;
        }

        const account = result.account;

        // the server's answer decides the role; an unknown role is never trusted
        if (!account || !ROLE_HOME[account.role]) {
            setBusy(false);
            showAlert(MESSAGES.failed);
            passwordInput.value = "";
            return;
        }

        startSession(account);
        passwordInput.value = "";

        const firstName = String(account.name || "").split(" ")[0];
        loginStatus.textContent = (firstName ? "Welcome, " + firstName + ". " : "") +
            "Opening your " + ROLE_LABEL[account.role].toLowerCase() + " page.";
        setBusy(true, "Opening");

        window.setTimeout(function () {
            window.location.assign(ROLE_HOME[account.role]);
        }, REDIRECT_DELAY);
    }

   form.addEventListener("submit", function (event) {

    event.preventDefault();

    if (busy) return;

    clearMessages();

    const identifier = usernameInput.value.trim();
    const password = passwordInput.value;

        let valid = true;

        if (!identifier) {
            setFieldError(usernameField, usernameError, "Enter your username or email.");
            usernameInput.focus();
            valid = false;
        }

        if (!password) {
            setFieldError(passwordField, passwordError, "Enter your password.");
            if (valid) passwordInput.focus();
            valid = false;
        }

        if (!valid) return;

        setBusy(true);

        authenticate(identifier, password).then(handleResult, function () {
            handleResult({ ok: false, reason: "failed" });
        });
    });

    [usernameInput, passwordInput].forEach(function (input) {
        input.addEventListener("input", function () {
            setFieldError(usernameField, usernameError, "");
            setFieldError(passwordField, passwordError, "");
            formAlert.hidden = true;
        });
    });


    /* =====================================================
       SHOW OR HIDE THE PASSWORD
    ====================================================== */

    passwordToggle.addEventListener("click", function () {
        const reveal = passwordInput.type === "password";

        passwordInput.type = reveal ? "text" : "password";
        passwordToggle.setAttribute("aria-pressed", String(reveal));
        passwordToggle.setAttribute("aria-label", reveal ? "Hide password" : "Show password");
        passwordToggle.querySelector("i").className = reveal ? "icon-eye-off" : "icon-eye";
    });


    /* =====================================================
       START
    ====================================================== */

    previewNote.hidden = !PREVIEW_MODE;
    usernameInput.focus();

    // sent back here because the account was archived while it was logged in
    if (/[?&]archived=1/.test(window.location.search)) {
        showAlert(MESSAGES.archived);
    }

});
