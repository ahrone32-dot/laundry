/* =========================================================
   RHAJJ LAUNDRY SHOP
   SETTINGS PAGE LOGIC (client)

   Two forms:
     - personal information: first and last name, contact number, email, username
     - change password

   Everything is saved in MongoDB through the server, using
   window.rhajjAccountApi (defined in admin/admin/dashboard.js, which this page
   loads first). After a save the header profile menu shows the new details.
========================================================= */

window.rhajjSettings = (function () {
    "use strict";

    function init(options) {

        const api = window.rhajjAccountApi;
        const byId = function (id) { return document.getElementById(id); };

        const twoNames = Boolean(options.firstNameId);

        const profileForm = byId("profileForm");
        const profileStatus = byId("profileStatus");
        const passwordForm = byId("passwordForm");
        const passwordStatus = byId("passwordStatus");

        const currentPassword = byId("currentPassword");
        const newPassword = byId("newPassword");
        const confirmPassword = byId("confirmPassword");
        const strengthFill = byId("strengthFill");
        const strengthLabel = byId("strengthLabel");

        // the inputs of the personal-information form, by what they hold
        const ids = {
            name: options.nameId,
            firstName: options.firstNameId,
            lastName: options.lastNameId,
            contact: options.contactId,
            email: options.emailId,
            username: options.usernameId
        };

        // which input shows which server error
        const profileErrorTarget = {
            fullname: twoNames ? ids.firstName : ids.name,
            email: ids.email,
            contact: ids.contact,
            username: ids.username
        };


        /* =====================================================
           SMALL HELPERS
        ====================================================== */

        let toastTimer = null;

        function toast(message, isError) {
            const box = byId("settingsToast");
            const text = byId("settingsToastMessage");

            if (box && text) {
                text.textContent = message;
                box.hidden = false;

                window.clearTimeout(toastTimer);
                toastTimer = window.setTimeout(function () { box.hidden = true; }, 3200);
                return;
            }

            if (window.rhajjClient && window.rhajjClient.showToast) {
                window.rhajjClient.showToast(message, Boolean(isError));
            }
        }

        // The client page has a small message under each input; the other pages
        // use the browser's own bubble on the input.
        function setFieldError(id, message) {
            const input = id ? byId(id) : null;
            if (!input) return;

            const line = byId(id + "Error");

            if (line) {
                line.textContent = message || "";

                const wrap = input.closest(".settings-field");
                if (wrap) wrap.classList.toggle("invalid", Boolean(message));
            } else {
                input.setCustomValidity(message || "");
            }
        }

        function showFieldErrors(problems) {
            const keys = Object.keys(problems);

            keys.forEach(function (id) { setFieldError(id, problems[id]); });

            if (!keys.length) return;

            const first = byId(keys[0]);
            if (!first) return;

            first.focus();
            if (!byId(keys[0] + "Error")) first.reportValidity();
        }

        // turns the server's { fieldName: message } into { inputId: message }
        function inputProblems(serverErrors, target) {
            const problems = {};

            Object.keys(serverErrors || {}).forEach(function (field) {
                const id = target[field];
                if (id && byId(id)) problems[id] = serverErrors[field];
            });

            return problems;
        }

        function setBusy(form, busy) {
            const button = form.querySelector('[type="submit"]');
            if (button) button.disabled = busy;
        }


        /* =====================================================
           PERSONAL INFORMATION
        ====================================================== */

        const profileInputs = [ids.name, ids.firstName, ids.lastName, ids.contact, ids.email, ids.username]
            .filter(function (id) { return id && byId(id); });

        function fillProfile(user) {
            const fullname = String(user.fullname || "").trim();

            if (twoNames) {
                const parts = fullname.split(" ");

                byId(ids.firstName).value = parts[0] || "";
                byId(ids.lastName).value = parts.slice(1).join(" ");
            } else {
                byId(ids.name).value = fullname;
            }

            byId(ids.contact).value = user.contact || "";
            byId(ids.email).value = user.email || "";
            if (ids.username && byId(ids.username)) byId(ids.username).value = user.username || "";
        }

        function readProfile() {
            const value = function (id) { return id && byId(id) ? byId(id).value.trim() : ""; };

            return {
                name: value(ids.name),
                firstName: value(ids.firstName),
                lastName: value(ids.lastName),
                contact: value(ids.contact),
                email: value(ids.email),
                username: value(ids.username)
            };
        }

        // the same rules the Accounts pages use; the server checks them again
        function validateProfile(v) {
            const problems = {};

            if (twoNames) {
                if (v.firstName.length < 2) problems[ids.firstName] = "Enter your first name.";
                if (v.lastName.length < 2) problems[ids.lastName] = "Enter your last name.";
            } else if (v.name.length < 2) {
                problems[ids.name] = "Enter your full name.";
            }

            const phone = v.contact.replace(/[\s()-]/g, "");

            if (!phone) {
                problems[ids.contact] = "Enter your contact number.";
            } else if (twoNames && !/^(09\d{9}|\+639\d{9})$/.test(phone)) {
                problems[ids.contact] = "Use a valid mobile number, e.g. 0917 123 4567.";
            } else if (!/^\+?\d{7,15}$/.test(phone)) {
                problems[ids.contact] = "Enter a valid contact number.";
            }

            if (v.email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v.email)) {
                problems[ids.email] = "Enter a valid email address.";
            }

            if (ids.username && byId(ids.username)) {
                if (!v.username) {
                    problems[ids.username] = "Enter a username.";
                } else if (!/^[A-Za-z0-9._]{4,20}$/.test(v.username)) {
                    problems[ids.username] = "4 to 20 characters: letters, numbers, dot or underscore.";
                }
            }

            return problems;
        }

        profileInputs.forEach(function (id) {
            byId(id).addEventListener("input", function () { setFieldError(id, ""); });
        });

        profileForm.addEventListener("submit", async function (event) {
            event.preventDefault();

            profileInputs.forEach(function (id) { setFieldError(id, ""); });

            const v = readProfile();
            const problems = validateProfile(v);

            if (Object.keys(problems).length) {
                showFieldErrors(problems);
                return;
            }

            const payload = {
                fullname: twoNames ? v.firstName + " " + v.lastName : v.name,
                contact: v.contact,
                email: v.email
            };

            if (ids.username && byId(ids.username)) payload.username = v.username;

            setBusy(profileForm, true);
            profileStatus.textContent = "Saving\u2026";

            const result = await api.updateProfile(payload);

            setBusy(profileForm, false);

            if (!result.ok) {
                const shown = inputProblems(result.data.errors, profileErrorTarget);

                if (Object.keys(shown).length) {
                    profileStatus.textContent = "Nothing was changed.";
                    showFieldErrors(shown);
                } else {
                    profileStatus.textContent = result.data.message || "We could not save your details.";
                    toast(profileStatus.textContent, true);
                }

                return;
            }

            fillProfile(result.data);
            api.afterProfileSaved(result.data);

            profileStatus.textContent = "Saved. Your profile menu shows the new details.";
            toast("Your details are saved");
        });


        /* =====================================================
           SHOW OR HIDE A PASSWORD
        ====================================================== */

        document.querySelectorAll("[data-toggle-password]").forEach(function (button) {
            button.addEventListener("click", function () {
                const target = byId(button.dataset.togglePassword);
                if (!target) return;

                const reveal = target.type === "password";
                target.type = reveal ? "text" : "password";

                const label = (target.labels && target.labels[0] ? target.labels[0].textContent : "password").trim().toLowerCase();

                button.setAttribute("aria-pressed", String(reveal));
                button.setAttribute("aria-label", (reveal ? "Hide " : "Show ") + label);

                const icon = button.querySelector("i");
                if (icon) icon.className = reveal ? "icon-eye-off" : "icon-eye";
            });
        });


        /* =====================================================
           PASSWORD STRENGTH
        ====================================================== */

        function passwordScore(value) {
            if (!value) return 0;

            let score = 0;
            if (value.length >= 8) score++;
            if (/[a-z]/.test(value) && /[A-Z]/.test(value)) score++;
            if (/\d/.test(value)) score++;
            if (/[^A-Za-z0-9]/.test(value)) score++;

            return score;
        }

        function updateStrength() {
            const score = passwordScore(newPassword.value);

            const widths = ["0%", "25%", "50%", "75%", "100%"];
            const labels = ["Enter a new password", "Weak", "Fair", "Good", "Strong"];
            const fills = ["#DCEAF1", "#D66B73", "#D89A3D", "#2396B9", "#15966A"];

            strengthFill.style.width = widths[score];
            strengthFill.style.background = fills[score];
            strengthLabel.textContent = labels[score];
        }

        newPassword.addEventListener("input", updateStrength);


        /* =====================================================
           CHANGE PASSWORD
           The server checks the current password and refuses a new password
           that is the same as the current one or any recent old one.
        ====================================================== */

        const passwordInputs = ["currentPassword", "newPassword", "confirmPassword"];

        passwordInputs.forEach(function (id) {
            byId(id).addEventListener("input", function () { setFieldError(id, ""); });
        });

        passwordForm.addEventListener("submit", async function (event) {
            event.preventDefault();

            passwordInputs.forEach(function (id) { setFieldError(id, ""); });

            const problems = {};
            const value = newPassword.value;

            if (!currentPassword.value) problems.currentPassword = "Enter your current password.";

            if (!(value.length >= 8 && /[a-z]/.test(value) && /[A-Z]/.test(value) && /\d/.test(value))) {
                problems.newPassword = "Use at least 8 characters, including uppercase, lowercase, and a number.";
            }

            if (confirmPassword.value !== value) problems.confirmPassword = "The new passwords do not match.";

            if (Object.keys(problems).length) {
                showFieldErrors(problems);
                return;
            }

            setBusy(passwordForm, true);
            passwordStatus.textContent = "Saving\u2026";

            const result = await api.changePassword(currentPassword.value, value);

            setBusy(passwordForm, false);

            if (!result.ok) {
                const shown = inputProblems(result.data.errors, { currentPassword: "currentPassword", newPassword: "newPassword" });

                if (Object.keys(shown).length) {
                    passwordStatus.textContent = "Your password was not changed.";
                    showFieldErrors(shown);
                } else {
                    passwordStatus.textContent = result.data.message || "We could not change your password.";
                    toast(passwordStatus.textContent, true);
                }

                return;
            }

            passwordForm.reset();
            updateStrength();

            passwordStatus.textContent = "Password changed. Use it the next time you log in.";
            toast("Your password was changed");
        });


        /* =====================================================
           START: show the saved details
        ====================================================== */

        updateStrength();

        api.loadMe().then(function (result) {
            if (!result.ok) {
                profileStatus.textContent = result.data.message || "We could not load your details.";
                return;
            }

            fillProfile(result.data);
        });
    }

    return { init: init };
})();

// start when the page is ready (dashboard.js has already defined rhajjAccountApi)
(function () {
    "use strict";

    function start() {
        if (!window.rhajjAccountApi) {
            console.error("SETTINGS: dashboard.js must be loaded before settings.js");
            return;
        }

        window.rhajjSettings.init({ firstNameId: "firstName", lastNameId: "lastName", contactId: "contact", emailId: "email", usernameId: "username" });
    }

    if (document.readyState === "loading") {
        document.addEventListener("DOMContentLoaded", start);
    } else {
        start();
    }
})();
