document.addEventListener("DOMContentLoaded", function () {

    /* ELEMENTS */

    const searchInput = document.getElementById("searchInput");
    const searchClear = document.getElementById("searchClear");
    const sortSelect = document.getElementById("sortSelect");
    const archiveButton = document.getElementById("archiveButton");
    const archiveCount = document.getElementById("archiveCount");
    const refreshButton = document.getElementById("refreshButton");
    const backToList = document.getElementById("backToList");

    const pageHeading = document.getElementById("pageHeading");
    const pageIntro = document.getElementById("pageIntro");

    const logisticsBody = document.getElementById("logisticsBody");
    const emptyState = document.getElementById("emptyState");
    const emptyIcon = document.getElementById("emptyIcon");
    const emptyTitle = document.getElementById("emptyTitle");
    const emptyText = document.getElementById("emptyText");
    const resultCount = document.getElementById("resultCount");

    const addButton = document.getElementById("addAccountButton");
    const backdrop = document.getElementById("modalBackdrop");
    const modalTitle = document.getElementById("modalTitle");
    const modalSubtitle = document.getElementById("modalSubtitle");
    const modalIcon = document.getElementById("modalIcon");
    const modalClose = document.getElementById("modalClose");
    const modalCancel = document.getElementById("modalCancel");
    const modalSubmit = document.getElementById("modalSubmit");
    const form = document.getElementById("logisticsForm");
    const passwordHint = document.getElementById("passwordHint");

    const toast = document.getElementById("toast");

    const PASSWORD_MASK = "********";   // always shown, never the real password

    const LOGISTICS_SORT_KEY =
    "rhajj.admin.logisticsSort";

    /* sidebar highlight */

    const logisticsLink = document.querySelector('.sub-item[data-role="logistics"]');
    const accountsToggle = document.getElementById("accountsToggle");
    const accountsSubmenu = document.getElementById("accountsSubmenu");

    if (logisticsLink) logisticsLink.classList.add("active");

    document.querySelectorAll('.sub-item:not([data-role="logistics"])').forEach(function (item) {
        item.classList.remove("active");
    });

    if (accountsToggle) {
        accountsToggle.classList.add("current");
        accountsToggle.setAttribute("aria-expanded", "true");
    }

    if (accountsSubmenu) {
        accountsSubmenu.classList.add("open");
        accountsSubmenu.querySelectorAll("a").forEach(function (link) {
            link.tabIndex = 0;
        });
    }


    /* =====================================================
       DATA
       Sample data only. Later, load logistics accounts from your
       database/API. Passwords are NOT stored here at all:
       the server keeps a hashed password and never sends
       it back, so the table can only ever show asterisks.
    ====================================================== */

    let accounts = [];

    let editingId = null;       // null = creating, otherwise the id being edited
    let showArchive = false;    // false = logistics list, true = archived list

    async function loadLogistics() {
    try {
        const response = await fetch("/users");

        if (!response.ok) {
            throw new Error("Failed to load logistics accounts");
        }

        const users = await response.json();

        accounts = users
            .filter(function (user) {
                return user.role === "logistics";
            })
            .map(function (user, index) {
                const nameParts =
                    (user.fullname || "").trim().split(" ");

        return {
            mongoId: user._id,
            id: "LOG-" + String(index + 1).padStart(3, "0"),
            firstName: nameParts[0] || "",
            lastName: nameParts.slice(1).join(" "),
            username: user.username || user.email,
            contact: user.contact || "",
            email: user.email,
            dateAdded: user.createdAt || new Date().toISOString(),
            archived: Boolean(user.archived),
            dateArchived: user.dateArchived || null
            };
            });

        render();

    } catch (error) {
        console.error("Error loading logistics accounts:", error);
    }
}
    /* helpers */

    function esc(value) {
        const div = document.createElement("div");
        div.textContent = value == null ? "" : String(value);
        return div.innerHTML;
    }

    function fullName(s) {
        return s.firstName + " " + s.lastName;
    }

    function initials(s) {
        return (s.firstName.charAt(0) + s.lastName.charAt(0)).toUpperCase();
    }

    function formatDate(iso) {
        return new Date(iso).toLocaleDateString("en-US", {
            month: "short",
            day: "numeric",
            year: "numeric"
        });
    }

    function nextId() {
        const highest = accounts.reduce(function (max, s) {
            return Math.max(max, parseInt(s.id.replace("LOG-", ""), 10) || 0);
        }, 0);

        return "LOG-" + String(highest + 1).padStart(3, "0");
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

    function saveLogisticsSort() {
    try {
        sessionStorage.setItem(
            LOGISTICS_SORT_KEY,
            sortSelect.value
        );
    } catch (error) {
        console.error(
            "Could not save logistics sort:",
            error
        );
    }
}

function restoreLogisticsSort() {
    try {
        const saved =
            sessionStorage.getItem(
                LOGISTICS_SORT_KEY
            );

        if (saved) {
            sortSelect.value = saved;
        }

    } catch (error) {
        console.error(
            "Could not restore logistics sort:",
            error
        );
    }
}

    /* SEARCH + SORT  (works on whichever list is showing) */

    function getPool() {
        return accounts.filter(function (s) {
            return s.archived === showArchive;
        });
    }

    function getVisibleAccounts() {
        const query = searchInput.value.trim().toLowerCase();

        const list = getPool().filter(function (s) {
            if (!query) return true;

            const haystack = [
                s.id,
                fullName(s),
                s.username,
                s.contact,
                s.email,
                formatDate(s.dateAdded)
            ].join(" ").toLowerCase();

            return haystack.indexOf(query) !== -1;
        });

        const byText = function (a, b) {
            return a.localeCompare(b, undefined, { sensitivity: "base" });
        };

        const sorters = {
            "newest":        function (a, b) { return new Date(b.dateAdded) - new Date(a.dateAdded); },
            "oldest":        function (a, b) { return new Date(a.dateAdded) - new Date(b.dateAdded); },
            "name-asc":      function (a, b) { return byText(fullName(a), fullName(b)); },
            "name-desc":     function (a, b) { return byText(fullName(b), fullName(a)); },
            "username-asc":  function (a, b) { return byText(a.username, b.username); },
            "username-desc": function (a, b) { return byText(b.username, a.username); }
        };

        list.sort(sorters[sortSelect.value] || sorters.newest);

        return list;
    }


    /* render table */

    function render() {
        const list = getVisibleAccounts();
        const poolSize = getPool().length;

        logisticsBody.innerHTML = list.map(function (s) {

            const actions = showArchive
                ? '<button type="button" class="icon-btn success" data-action="restore" data-id="' + esc(s.id) + '" aria-label="Restore ' + esc(fullName(s)) + '" title="Restore"><i class="icon-archive-restore"></i></button>'
                : '<button type="button" class="icon-btn" data-action="edit" data-id="' + esc(s.id) + '" aria-label="Edit ' + esc(fullName(s)) + '" title="Edit"><i class="icon-pencil"></i></button>' +
                  '<button type="button" class="icon-btn danger" data-action="archive" data-id="' + esc(s.id) + '" aria-label="Archive ' + esc(fullName(s)) + '" title="Archive"><i class="icon-archive"></i></button>';

            const archivedLine = showArchive && s.dateArchived
                ? '<span class="muted">Archived ' + esc(formatDate(s.dateArchived)) + '</span>'
                : '';

            return (
                '<tr>' +

                    '<td class="cell-staff" data-label="Logistics">' +
                        '<div class="person">' +
                            '<span class="avatar">' + esc(initials(s)) + '</span>' +
                            '<div>' +
                                '<strong>' + esc(fullName(s)) + '</strong>' +
                                '<span>' + esc(s.id) + '</span>' +
                            '</div>' +
                        '</div>' +
                    '</td>' +

                    '<td data-label="Username"><span class="mono">' + esc(s.username) + '</span></td>' +

                    '<td data-label="Password"><span class="pw" aria-label="Password hidden"><i class="icon-lock"></i>' + PASSWORD_MASK + '</span></td>' +

                    '<td data-label="Contact">' +
                        '<div class="contact">' +
                            '<span>' + esc(s.contact) + '</span>' +
                            (s.email ? '<span class="muted">' + esc(s.email) + '</span>' : '') +
                        '</div>' +
                    '</td>' +

                    '<td class="date-cell" data-label="Date added">' +
                        esc(formatDate(s.dateAdded)) + archivedLine +
                    '</td>' +

                    '<td class="col-actions" data-label="Actions">' +
                        '<div class="row-actions">' + actions + '</div>' +
                    '</td>' +

                '</tr>'
            );

        }).join("");

        // empty state text depends on which list is showing
        emptyState.hidden = list.length !== 0;

        if (list.length === 0) {
            if (poolSize === 0 && showArchive) {
                emptyIcon.className = "icon-archive";
                emptyTitle.textContent = "No archived accounts";
                emptyText.textContent = "Accounts you archive will appear here.";
            } else if (poolSize === 0) {
                emptyIcon.className = "icon-truck";
                emptyTitle.textContent = "No logistics accounts yet";
                emptyText.textContent = "Use the Add account button to create one.";
            } else {
                emptyIcon.className = "icon-search-x";
                emptyTitle.textContent = "No accounts found";
                emptyText.textContent = "Try a different search.";
            }
        }

        const noun = showArchive ? "archived account" : "logistics account";

        resultCount.textContent =
            "Showing " + list.length + " of " + poolSize + " " + noun + (poolSize === 1 ? "" : "s");

        archiveCount.textContent = accounts.filter(function (s) { return s.archived; }).length;
    }


    /* SEARCH / SORT / REFRESH EVENTS*/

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

    sortSelect.addEventListener(
    "change",
    function () {
        saveLogisticsSort();
        render();
    }
    );

    /* ARCHIVE VIEW  (toggle between logistics list and archive) */

    function setView(archiveMode) {
        showArchive = archiveMode;

        archiveButton.setAttribute("aria-pressed", String(archiveMode));
        backToList.hidden = !archiveMode;
        addButton.hidden = archiveMode;      // no "Add account" while viewing the archive

        pageHeading.textContent = archiveMode ? "Archived logistics accounts" : "Logistics accounts";
        pageIntro.textContent = archiveMode
            ? "Restore an account to return it to the logistics list."
            : "Manage the personnel who handle pick-up and delivery.";

        render();
    }

    archiveButton.addEventListener("click", function () {
        setView(!showArchive);
    });

    backToList.addEventListener("click", function () {
        setView(false);
    });


    /* ROW ACTIONS  (edit, archive, restore) */

    logisticsBody.addEventListener("click", async function (event) {
        const button = event.target.closest("button[data-action]");
        if (!button) return;

        const account = accounts.find(function (s) {
            return s.id === button.dataset.id;
        });
        if (!account) return;

        const action = button.dataset.action;

        if (action === "edit") {
            openModal(account);
        }

        if (action === "archive") {
    const confirmed = window.confirm(
        "Archive " + fullName(account) +
        "'s account?\n\nIt can be restored later."
    );

    if (!confirmed) return;

    try {
        const response = await fetch(
            "/users/" + account.mongoId,
            {
                method: "PATCH",
                headers: {
                    "Content-Type": "application/json"
                },
                body: JSON.stringify({
                    archived: true
                })
            }
        );

        if (!response.ok) {
            throw new Error("Archive failed");
        }

        await loadLogistics();
        showToast(fullName(account) + " moved to the archive");

    } catch (error) {
        console.error(error);
        alert("Could not archive logistics account.");
    }
}

        if (action === "restore") {
        try {
        const response = await fetch(
            "/users/" + account.mongoId,
            {
                 method: "PATCH",
                headers: {
                "Content-Type": "application/json"
                },
                body: JSON.stringify({
                archived: false
            })
        }
        );

        if (!response.ok) {
            throw new Error("Restore failed");
        }

        await loadLogistics();
        showToast(fullName(account) + " restored");

    } catch (error) {
        console.error(error);
        alert("Could not restore logistics account.");
    }
}
    });


    /* MODAL  (add / edit)*/

    const fieldNames = [
        "firstName", "lastName", "contact", "email",
        "username", "password", "confirmPassword"
    ];

    function clearErrors() {
        fieldNames.forEach(function (name) {
            const input = document.getElementById(name);
            input.closest(".field").classList.remove("invalid");
            document.getElementById(name + "Error").textContent = "";
        });
    }

    function setError(name, message) {
        document.getElementById(name).closest(".field").classList.add("invalid");
        document.getElementById(name + "Error").textContent = message;
    }

    function resetPasswordToggles() {
        document.querySelectorAll(".pw-toggle").forEach(function (btn) {
            const input = document.getElementById(btn.dataset.target);
            input.type = "password";
            btn.querySelector("i").className = "icon-eye";
            btn.setAttribute("aria-label", "Show password");
        });
    }

    function openModal(account) {
        editingId = account ? account.id : null;

        form.reset();
        clearErrors();
        resetPasswordToggles();

        if (account) {
            modalTitle.textContent = "Edit logistics account";
            modalSubtitle.textContent = "Update details for " + fullName(account) + ".";
            modalIcon.className = "icon-pencil";
            modalSubmit.textContent = "Save changes";
            passwordHint.textContent = "Leave blank to keep the current password.";

            document.getElementById("firstName").value = account.firstName;
            document.getElementById("lastName").value = account.lastName;
            document.getElementById("contact").value = account.contact;
            document.getElementById("email").value = account.email;
            document.getElementById("username").value = account.username;
        } else {
            modalTitle.textContent = "Add logistics account";
            modalSubtitle.textContent = "Create login credentials for new logistics personnel.";
            modalIcon.className = "icon-user-plus";
            modalSubmit.textContent = "Create account";
            passwordHint.textContent = "At least 8 characters.";
        }

        backdrop.hidden = false;
        document.body.style.overflow = "hidden";
        document.getElementById("firstName").focus();
    }

    function closeModal() {
        backdrop.hidden = true;
        document.body.style.overflow = "";
        editingId = null;
        form.reset();
        clearErrors();
        resetPasswordToggles();
    }

    addButton.addEventListener("click", function () {
        openModal(null);
    });

    modalClose.addEventListener("click", closeModal);
    modalCancel.addEventListener("click", closeModal);

    // click the dark area outside the card to close
    backdrop.addEventListener("mousedown", function (event) {
        if (event.target === backdrop) closeModal();
    });

    document.addEventListener("keydown", function (event) {
        if (event.key === "Escape" && !backdrop.hidden) closeModal();
    });

    // show / hide password inside the form only
    document.querySelectorAll(".pw-toggle").forEach(function (btn) {
        btn.addEventListener("click", function () {
            const input = document.getElementById(btn.dataset.target);
            const show = input.type === "password";

            input.type = show ? "text" : "password";
            btn.querySelector("i").className = show ? "icon-eye-off" : "icon-eye";
            btn.setAttribute("aria-label", show ? "Hide password" : "Show password");
        });
    });

    // clear an error as soon as the admin edits that field
    fieldNames.forEach(function (name) {
        document.getElementById(name).addEventListener("input", function () {
            this.closest(".field").classList.remove("invalid");
            document.getElementById(name + "Error").textContent = "";
        });
    });


    /* FORM VALIDATION + SAVE */

    function validate() {
        clearErrors();

        const v = {};
        fieldNames.forEach(function (name) {
            v[name] = document.getElementById(name).value;
        });

        let valid = true;
        let firstInvalid = null;

        function fail(name, message) {
            setError(name, message);
            valid = false;
            if (!firstInvalid) firstInvalid = name;
        }

        if (!v.firstName.trim()) fail("firstName", "Enter a first name.");
        if (!v.lastName.trim()) fail("lastName", "Enter a last name.");

        // Philippine mobile number: 09XXXXXXXXX or +639XXXXXXXXX
        const phone = v.contact.replace(/[\s-]/g, "");
        if (!phone) {
            fail("contact", "Enter a contact number.");
        } else if (!/^(09\d{9}|\+639\d{9})$/.test(phone)) {
            fail("contact", "Use a valid mobile number, e.g. 0917 123 4567.");
        }

        if (v.email.trim() && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v.email.trim())) {
            fail("email", "Enter a valid email address.");
        }

        const username = v.username.trim();
        if (!username) {
            fail("username", "Enter a username.");
        } else if (!/^[A-Za-z0-9._]{4,20}$/.test(username)) {
            fail("username", "4 to 20 characters: letters, numbers, dot or underscore.");
        } else {
            // archived accounts still own their username, so check everyone
            const taken = accounts.some(function (s) {
                return s.id !== editingId &&
                    s.username.toLowerCase() === username.toLowerCase();
            });
            if (taken) fail("username", "That username is already taken.");
        }

        const passwordRequired = editingId === null;

        if (passwordRequired || v.password || v.confirmPassword) {
            if (!v.password) {
                fail("password", "Enter a password.");
            } else if (v.password.length < 8) {
                fail("password", "Password must be at least 8 characters.");
            }

            if (!v.confirmPassword) {
                fail("confirmPassword", "Confirm the password.");
            } else if (v.password !== v.confirmPassword) {
                fail("confirmPassword", "Passwords do not match.");
            }
        }

        if (firstInvalid) document.getElementById(firstInvalid).focus();

        return valid;
    }

    form.addEventListener("submit", async function (event) {
        event.preventDefault();

        if (!validate()) return;

        const data = {
            firstName: document.getElementById("firstName").value.trim(),
            lastName: document.getElementById("lastName").value.trim(),
            contact: document.getElementById("contact").value.trim(),
            email: document.getElementById("email").value.trim(),
            username: document.getElementById("username").value.trim()
        };

        // The password is read only to be sent to your server, which must
        // hash it (e.g. bcrypt or argon2). It is never kept on this page.
        // const password = document.getElementById("password").value;

        if (editingId) {
        const account = accounts.find(function (s) {
            return s.id === editingId;
        });

        if (!account || !account.mongoId) {
            alert("Could not identify this account.");
            return;
        }

        try {
            const updateData = {
                fullname: data.firstName + " " + data.lastName,
                email: data.email,
                username: data.username,
                contact: data.contact,
                role: "logistics"
            };

            const password =
                document.getElementById("password").value;

            if (password) {
                updateData.password = password;
            }

            const response = await fetch(
                "/users/" + account.mongoId,
                {
                    method: "PATCH",
                    headers: {
                        "Content-Type": "application/json"
                    },
                    body: JSON.stringify(updateData)
                }
            );

            if (!response.ok) {
                throw new Error("Update failed");
            }

            await loadLogistics();

            showToast(
                "Changes saved for " +
                data.firstName + " " + data.lastName
            );

        } catch (error) {
            console.error(error);
            alert("Could not update logistics account.");
            return;
        }
    } 
    else {

    const password =
        document.getElementById("password").value;

    const account = Object.assign({
        id: nextId(),
        dateAdded: new Date().toISOString(),
        archived: false,
        dateArchived: null
    }, data);

    try {

        const response = await fetch(
            "/users",
            {
                method: "POST",
                headers: {
                    "Content-Type": "application/json"
                },
                body: JSON.stringify({
                    fullname:
                        account.firstName +
                        " " +
                        account.lastName,

                    email: account.email,

                    password: password,

                    role: "logistics"
                })
            }
        );

        if (!response.ok) {
            throw new Error("Failed to save");
        }

        accounts.push(account);

        sortSelect.value = "newest";

        showToast(
            "Logistics account created for " +
            fullName(account)
        );

    } catch (error) {

        alert("Could not save logistics account");

        return;
    }
}

        closeModal();
        render();
    });


    /* Start */

    restoreLogisticsSort();
    loadLogistics();

});