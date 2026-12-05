document.addEventListener("DOMContentLoaded", function () {

    /* elements */

    const searchInput = document.getElementById("searchInput");
    const searchClear = document.getElementById("searchClear");
    const sortSelect = document.getElementById("sortSelect");
    const archiveButton = document.getElementById("archiveButton");
    const archiveCount = document.getElementById("archiveCount");
    const refreshButton = document.getElementById("refreshButton");
    const backToList = document.getElementById("backToList");

    const pageHeading = document.getElementById("pageHeading");
    const pageIntro = document.getElementById("pageIntro");

    const clientsBody = document.getElementById("clientsBody");
    const emptyState = document.getElementById("emptyState");
    const emptyIcon = document.getElementById("emptyIcon");
    const emptyTitle = document.getElementById("emptyTitle");
    const emptyText = document.getElementById("emptyText");
    const resultCount = document.getElementById("resultCount");

    const addButton = document.getElementById("addAccountButton");

    // add / edit modal
    const backdrop = document.getElementById("modalBackdrop");
    const modalTitle = document.getElementById("modalTitle");
    const modalSubtitle = document.getElementById("modalSubtitle");
    const modalIcon = document.getElementById("modalIcon");
    const modalClose = document.getElementById("modalClose");
    const modalCancel = document.getElementById("modalCancel");
    const modalSubmit = document.getElementById("modalSubmit");
    const form = document.getElementById("clientForm");
    const passwordHint = document.getElementById("passwordHint");

    // location picker (inside the add / edit modal)
    const addressInput = document.getElementById("address");
    const latInput = document.getElementById("latitude");
    const lngInput = document.getElementById("longitude");
    const pickerMapEl = document.getElementById("pickerMap");
    const useMyLocation = document.getElementById("useMyLocation");
    const clearPin = document.getElementById("clearPin");
    const locMessage = document.getElementById("locMessage");

    // location viewer
    const viewBackdrop = document.getElementById("viewBackdrop");
    const viewTitle = document.getElementById("viewTitle");
    const viewSubtitle = document.getElementById("viewSubtitle");
    const viewClose = document.getElementById("viewClose");
    const viewDone = document.getElementById("viewDone");
    const viewAddress = document.getElementById("viewAddress");
    const viewCoords = document.getElementById("viewCoords");
    const viewSource = document.getElementById("viewSource");
    const viewMapEl = document.getElementById("viewMap");
    const viewNoPin = document.getElementById("viewNoPin");
    const viewNoPinTitle = document.getElementById("viewNoPinTitle");
    const viewNoPinText = document.getElementById("viewNoPinText");
    const openInMaps = document.getElementById("openInMaps");
    const openInMapsLabel = document.getElementById("openInMapsLabel");

    const toast = document.getElementById("toast");

    const PASSWORD_MASK = "********";   // always shown, never the real password

    const CLIENT_SORT_KEY = "rhajj.admin.clientSort";

    const CURRENT_ROLE = "admin";               // becomes "staff" on the staff copy
    const CLIENT_CAN_UPDATE_LOCATION = false;   // false: the client's device only fills a blank pin
    const CLIENTS_KEY = "rhajj.clients.v1";     // shared with the Rewards page for now
    const MAX_STAMPS = 9;                       // the 10th transaction is the free wash


    /* sidebar highlight */

    const clientLink = document.querySelector('.sub-item[data-role="client"]');
    const accountsToggle = document.getElementById("accountsToggle");
    const accountsSubmenu = document.getElementById("accountsSubmenu");

    document.querySelectorAll(".sub-item").forEach(function (item) {
        item.classList.toggle("active", item === clientLink);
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
       Sample data only (names, numbers and addresses are made
       up). Passwords are NOT stored here at all: the server
       keeps a hashed password and never sends it back, so the
       table can only ever show asterisks.

       Loyalty: openingStamps is the number of stamps already on
       the client's paper card when the account was created
       (0 to 9). The Rewards page adds real stamps on top of it.

       GPS pin: lat/lng stay null until the client allows
       location, or until admin/staff place the pin.
       gpsStatus is "pending", "declined" or null (pin set).
    ====================================================== */

    // INTEGRATION POINT: storage. Replace both functions with API calls later.
    function loadClients(fallback) {
        try {
            const raw = localStorage.getItem(CLIENTS_KEY);
            const parsed = raw ? JSON.parse(raw) : null;
            return Array.isArray(parsed) ? parsed : fallback;
        } catch (error) {
            return fallback;
        }
    }

    function saveClients() {
        try {
            localStorage.setItem(CLIENTS_KEY, JSON.stringify(accounts));
        } catch (error) {
            // storage full or blocked: the page still works for this visit
        }
    }

    let accounts = [];
    async function loadClientsFromDatabase() {
    try {
        const response = await fetch("/users");

        if (!response.ok) {
            throw new Error("Could not load users");
        }

        const users = await response.json();

        const clientUsers = users.filter(function (user) {
            return user.role === "client";
        });

        accounts = clientUsers.map(function (user, index) {
            const nameParts = user.fullname.trim().split(" ");

        return {
            mongoId: user._id,
            id: "CLT-" + String(index + 1).padStart(3, "0"),

            firstName: nameParts[0] || "",
            lastName: nameParts.slice(1).join(" "),

            username: user.username || user.email,
            contact: user.contact || "",
            email: user.email,

            address: user.address || "",
            lat: user.latitude ?? null,
            lng: user.longitude ?? null,

            // the pin details saved in MongoDB (by the client, staff or admin)
            locationSource: user.locationSource || null,
            locationUpdatedAt: user.locationUpdatedAt || null,
            locationAccuracy: user.locationAccuracy ?? null,
            gpsStatus: user.latitude != null && user.longitude != null
                ? null
                : (user.gpsStatus === "declined" ? "declined" : "pending"),

            openingStamps: user.openingStamps || 0,

            dateAdded: user.createdAt || new Date().toISOString(),
            archived: Boolean(user.archived),
            dateArchived: user.dateArchived || null
            };
        });

        render();

    } catch (error) {
        console.error(
            "Could not load client accounts:",
            error
        );
    }
}

    let editingId = null;       // null = creating, otherwise the id being edited
    let showArchive = false;    // false = client list, true = archived list


    /* =====================================================
       MAP SERVICE
       Everything that touches the map or a GPS/geocoding API
       is in this one section. It uses Leaflet + OpenStreetMap
       for now. When your GPS API is ready, replace:

         createMap()      - builds a map inside an element
         makePin()        - the pin graphic
         lookupAddress()  - (lat, lng) -> address text
         mapsLink()       - the "Open in Maps" URL

       and the rest of the page keeps working unchanged.
    ====================================================== */

    // Approximate center of Caoayan, Ilocos Sur
    const MAP_DEFAULT = { lat: 17.55, lng: 120.3833, zoom: 14 };
    const MAP_PIN_ZOOM = 17;

    const mapsReady = typeof window.L !== "undefined";

    function createMap(element) {
        const map = L.map(element).setView([MAP_DEFAULT.lat, MAP_DEFAULT.lng], MAP_DEFAULT.zoom);

        L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", {
            maxZoom: 19,
            attribution: '&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap</a> contributors'
        }).addTo(map);

        return map;
    }

    function makePin() {
        return L.divIcon({
            className: "map-pin",
            iconSize: [36, 46],
            iconAnchor: [18, 44],
            html:
                '<svg viewBox="0 0 36 46" width="36" height="46" aria-hidden="true">' +
                    '<path d="M18 1C9 1 2 8 2 17c0 12 16 28 16 28s16-16 16-28C34 8 27 1 18 1z" fill="#0E86C0" stroke="#ffffff" stroke-width="2.5"/>' +
                    '<circle cx="18" cy="17" r="6" fill="#ffffff"/>' +
                '</svg>'
        });
    }

    // INTEGRATION POINT: reverse geocoding.
    // Return a Promise that resolves to an address string for the
    // coordinates, or null. When it returns text and the admin has
    // not typed an address yet, the address field is filled in.
    function lookupAddress(lat, lng) {
        return Promise.resolve(null);
    }

    function mapsLink(lat, lng) {
        return "https://www.google.com/maps/search/?api=1&query=" + lat + "," + lng;
    }

    function addressLink(address) {
        return "https://www.google.com/maps/search/?api=1&query=" + encodeURIComponent(address);
    }

    function showMapUnavailable(element) {
        element.innerHTML =
            '<div class="map-unavailable">' +
                '<i class="icon-map-pin-off"></i>' +
                '<strong>The map could not be loaded</strong>' +
                '<span>Check the internet connection and reload the page.</span>' +
            '</div>';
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

    function formatCoords(lat, lng) {
        return Number(lat).toFixed(6) + ", " + Number(lng).toFixed(6);
    }

    function nextId() {
        const highest = accounts.reduce(function (max, s) {
            return Math.max(max, parseInt(s.id.replace("CLT-", ""), 10) || 0);
        }, 0);

        return "CLT-" + String(highest + 1).padStart(3, "0");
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


    /* gps pin state */

    function hasPin(s) {
        return s.lat != null && s.lng != null;
    }

    // the small status tag under the address
    function pinTag(s) {
        if (hasPin(s)) {
            return { cls: "ok", icon: "icon-circle-check", text: "Pinned by " + (s.locationSource || "admin") };
        }
        if (s.gpsStatus === "declined") {
            return { cls: "bad", icon: "icon-circle-alert", text: "Client declined GPS" };
        }
        return { cls: "wait", icon: "icon-clock", text: "GPS pin pending" };
    }

    function pinSourceText(s) {
        if (!hasPin(s)) return pinTag(s).text;

        let text = "Set by " + (s.locationSource || "admin");
        if (s.locationUpdatedAt) text += " on " + formatDate(s.locationUpdatedAt);
        if (s.locationAccuracy) text += ", accurate to about " + Math.round(s.locationAccuracy) + " m";
        return text;
    }

    // admin or staff placed, moved or cleared the pin in the form
    function applyAdminPin(account, coords) {
        const had = hasPin(account);

        if (!coords) {
            if (had) {
                account.lat = null;
                account.lng = null;
                account.locationSource = null;
                account.locationUpdatedAt = null;
                account.locationAccuracy = null;
                account.gpsStatus = "pending";   // the client is asked again
            }
            return;
        }

        const unchanged = had &&
            Math.abs(account.lat - coords.lat) < 0.000001 &&
            Math.abs(account.lng - coords.lng) < 0.000001;
        if (unchanged) return;

        account.lat = coords.lat;
        account.lng = coords.lng;
        account.locationSource = CURRENT_ROLE;
        account.locationUpdatedAt = new Date().toISOString();
        account.locationAccuracy = null;
        account.gpsStatus = null;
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
                s.address,
                pinTag(s).text,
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
            "username-desc": function (a, b) { return byText(b.username, a.username); },
            "location-asc":  function (a, b) { return byText(a.address, b.address); }
        };

        list.sort(sorters[sortSelect.value] || sorters.newest);

        return list;
    }


    /* render table */

    function render() {
        const list = getVisibleAccounts();
        const poolSize = getPool().length;

        clientsBody.innerHTML = list.map(function (s) {

            const actions = showArchive
                ? '<button type="button" class="icon-btn success" data-action="restore" data-id="' + esc(s.id) + '" aria-label="Restore ' + esc(fullName(s)) + '" title="Restore"><i class="icon-archive-restore"></i></button>'
                : '<button type="button" class="icon-btn" data-action="edit" data-id="' + esc(s.id) + '" aria-label="Edit ' + esc(fullName(s)) + '" title="Edit"><i class="icon-pencil"></i></button>' +
                  '<button type="button" class="icon-btn danger" data-action="archive" data-id="' + esc(s.id) + '" aria-label="Archive ' + esc(fullName(s)) + '" title="Archive"><i class="icon-archive"></i></button>';

            const archivedLine = showArchive && s.dateArchived
                ? '<span class="muted">Archived ' + esc(formatDate(s.dateArchived)) + '</span>'
                : '';

            const tag = pinTag(s);

            const location = s.address
                ? '<div class="location-cell">' +
                      '<button type="button" class="location-link" data-action="map" data-id="' + esc(s.id) + '" title="View location" aria-label="View ' + esc(fullName(s)) + ' location">' +
                          '<i class="icon-map-pin"></i>' +
                          '<span class="location-text">' + esc(s.address) + '</span>' +
                      '</button>' +
                      '<span class="loc-tag ' + tag.cls + '"><i class="' + tag.icon + '"></i>' + esc(tag.text) + '</span>' +
                  '</div>'
                : '<span class="no-location">No address</span>';

            return (
                '<tr>' +

                    '<td class="cell-staff" data-label="Client">' +
                        '<div class="person">' +
                            '<span class="avatar">' + esc(initials(s)) + '</span>' +
                            '<div>' +
                                '<strong>' + esc(fullName(s)) + '</strong>' +
                                '<span>' + esc(s.id) + '</span>' +
                            '</div>' +
                        '</div>' +
                    '</td>' +

                    '<td data-label="Login">' +
                        '<div class="login">' +
                            '<span class="mono">' + esc(s.username) + '</span>' +
                            '<span class="pw" aria-label="Password hidden"><i class="icon-lock"></i>' + PASSWORD_MASK + '</span>' +
                        '</div>' +
                    '</td>' +

                    '<td data-label="Contact">' +
                        '<div class="contact">' +
                            '<span class="phone">' + esc(s.contact) + '</span>' +
                            (s.email ? '<span class="muted">' + esc(s.email) + '</span>' : '') +
                        '</div>' +
                    '</td>' +

                    '<td data-label="Location">' + location + '</td>' +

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
                emptyIcon.className = "icon-users";
                emptyTitle.textContent = "No client accounts yet";
                emptyText.textContent = "Use the Add account button to create one.";
            } else {
                emptyIcon.className = "icon-search-x";
                emptyTitle.textContent = "No accounts found";
                emptyText.textContent = "Try a different search.";
            }
        }

        const noun = showArchive ? "archived account" : "client account";

        resultCount.textContent =
            "Showing " + list.length + " of " + poolSize + " " + noun + (poolSize === 1 ? "" : "s");

        archiveCount.textContent = accounts.filter(function (s) { return s.archived; }).length;
    }

    function saveClientSort() {
    try {
        sessionStorage.setItem(
            CLIENT_SORT_KEY,
            sortSelect.value
        );
    } catch (error) {
        console.error(
            "Could not save client sort:",
            error
        );
    }
}

function restoreClientSort() {
    try {
        const saved =
            sessionStorage.getItem(
                CLIENT_SORT_KEY
            );

        if (saved) {
            sortSelect.value = saved;
        }

    } catch (error) {
        console.error(
            "Could not restore client sort:",
            error
        );
    }
}

    /*SEARCH / SORT / REFRESH EVENTS */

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
        saveClientSort();
        render();
    }
    );

    /* ARCHIVE VIEW  (toggle between client list and archive) */

    function setView(archiveMode) {
        showArchive = archiveMode;

        archiveButton.setAttribute("aria-pressed", String(archiveMode));
        backToList.hidden = !archiveMode;
        addButton.hidden = archiveMode;      // no "Add account" while viewing the archive

        pageHeading.textContent = archiveMode ? "Archived client accounts" : "Client accounts";
        pageIntro.textContent = archiveMode
            ? "Restore an account to return it to the client list."
            : "Create client accounts with an address. The GPS pin fills in once the client allows location.";

        render();
    }

    archiveButton.addEventListener("click", function () {
        setView(!showArchive);
    });

    backToList.addEventListener("click", function () {
        setView(false);
    });


    /* ROW ACTIONS  (map, edit, archive, restore) */

    clientsBody.addEventListener("click", async function (event) {
        const button = event.target.closest("button[data-action]");
        if (!button) return;

        const account = accounts.find(function (s) {
            return s.id === button.dataset.id;
        });
        if (!account) return;

        const action = button.dataset.action;

        if (action === "map") {
            openLocation(account);
        }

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

        await loadClientsFromDatabase();
        showToast(fullName(account) + " moved to the archive");

    } catch (error) {
        console.error(error);
        alert("Could not archive client account.");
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

        await loadClientsFromDatabase();
        showToast(fullName(account) + " restored");

    } catch (error) {
        console.error(error);
        alert("Could not restore client account.");
    }
}
    });


    /*LOCATION VIEWER  (opened from the address in the table) */

    let viewMap = null;
    let viewMarker = null;

    function openLocation(account) {
        const pinned = hasPin(account);

        viewTitle.textContent = "Client location";
        viewSubtitle.textContent = fullName(account) + " · " + account.id;
        viewAddress.textContent = account.address;
        viewCoords.textContent = pinned ? formatCoords(account.lat, account.lng) : "No GPS pin yet";
        viewSource.textContent = pinSourceText(account);

        openInMaps.href = pinned ? mapsLink(account.lat, account.lng) : addressLink(account.address);
        openInMapsLabel.textContent = pinned ? "Open in Maps" : "Search address in Maps";

        viewMapEl.hidden = !pinned;
        viewNoPin.hidden = pinned;

        if (!pinned) {
            const declined = account.gpsStatus === "declined";
            viewNoPinTitle.textContent = declined ? "Client declined GPS" : "GPS pin pending";
            viewNoPinText.textContent = declined
                ? "The client chose not to share their location. You can place a pin yourself from Edit."
                : "The pin appears here after the client allows location when they first open their account.";
        }

        viewBackdrop.hidden = false;
        document.body.style.overflow = "hidden";

        if (!pinned) return;

        if (!mapsReady) {
            showMapUnavailable(viewMapEl);
            return;
        }

        if (!viewMap) viewMap = createMap(viewMapEl);

        const showPin = function () {
            viewMap.invalidateSize();
            viewMap.setView([account.lat, account.lng], MAP_PIN_ZOOM);

            if (viewMarker) {
                viewMarker.setLatLng([account.lat, account.lng]);
            } else {
                viewMarker = L.marker([account.lat, account.lng], { icon: makePin() }).addTo(viewMap);
            }
        };

        showPin();
        setTimeout(showPin, 260);   // again once the card's opening animation ends
    }

    function closeLocation() {
        viewBackdrop.hidden = true;
        document.body.style.overflow = "";
    }

    viewClose.addEventListener("click", closeLocation);
    viewDone.addEventListener("click", closeLocation);

    viewBackdrop.addEventListener("mousedown", function (event) {
        if (event.target === viewBackdrop) closeLocation();
    });


    /* LOCATION PICKER  (inside the add / edit modal)*/

    let pickerMap = null;
    let pickerMarker = null;
    let addressTouched = false;

    function setLocMessage(text, isError) {
        locMessage.textContent = text || "";
        locMessage.classList.toggle("error", !!isError);
    }

    function updateCoordInputs(lat, lng) {
        latInput.value = Number(lat).toFixed(6);
        lngInput.value = Number(lng).toFixed(6);

        [latInput, lngInput].forEach(function (input) {
            input.closest(".field").classList.remove("invalid");
        });
        document.getElementById("latitudeError").textContent = "";
        document.getElementById("longitudeError").textContent = "";
        pickerMapEl.classList.remove("invalid");
    }

    // put (or move) the pin on the picker map
    function placeMarker(lat, lng, center) {
        if (!pickerMap) return;

        if (!pickerMarker) {
            pickerMarker = L.marker([lat, lng], { icon: makePin(), draggable: true }).addTo(pickerMap);

            pickerMarker.on("dragend", function () {
                const p = pickerMarker.getLatLng();
                updateCoordInputs(p.lat, p.lng);
                fillAddressFrom(p.lat, p.lng);
            });
        } else {
            pickerMarker.setLatLng([lat, lng]);
        }

        if (center) pickerMap.setView([lat, lng], MAP_PIN_ZOOM);
    }

    function clearMarker() {
        if (pickerMarker) {
            pickerMarker.remove();
            pickerMarker = null;
        }
    }

    function fillAddressFrom(lat, lng) {
        lookupAddress(lat, lng).then(function (text) {
            if (text && !addressTouched && !addressInput.value.trim()) {
                addressInput.value = text;
            }
        });
    }

    function ensurePickerMap() {
        if (!mapsReady) {
            showMapUnavailable(pickerMapEl);
            return false;
        }

        if (!pickerMap) {
            pickerMap = createMap(pickerMapEl);

            // click the map to drop / move the pin
            pickerMap.on("click", function (event) {
                updateCoordInputs(event.latlng.lat, event.latlng.lng);
                placeMarker(event.latlng.lat, event.latlng.lng, false);
                fillAddressFrom(event.latlng.lat, event.latlng.lng);
                setLocMessage("");
            });
        }

        return true;
    }

    // typing coordinates by hand moves the pin too
    function readTypedCoords() {
        const lat = parseFloat(latInput.value);
        const lng = parseFloat(lngInput.value);

        if (Number.isFinite(lat) && Number.isFinite(lng) &&
            lat >= -90 && lat <= 90 && lng >= -180 && lng <= 180) {
            return { lat: lat, lng: lng };
        }
        return null;
    }

    [latInput, lngInput].forEach(function (input) {
        input.addEventListener("change", function () {
            const coords = readTypedCoords();
            if (coords && ensurePickerMap()) {
                placeMarker(coords.lat, coords.lng, true);
            }
        });
    });

    addressInput.addEventListener("input", function () {
        addressTouched = true;
    });

    // use the browser's GPS (needs permission, and https or localhost)
    useMyLocation.addEventListener("click", function () {
        if (!("geolocation" in navigator)) {
            setLocMessage("This browser can't share its location. Click the map to place the pin.", true);
            return;
        }

        const label = useMyLocation.querySelector("span");
        const original = label.textContent;

        useMyLocation.disabled = true;
        label.textContent = "Locating…";
        setLocMessage("");

        navigator.geolocation.getCurrentPosition(
            function (position) {
                const lat = position.coords.latitude;
                const lng = position.coords.longitude;

                updateCoordInputs(lat, lng);

                if (ensurePickerMap()) {
                    placeMarker(lat, lng, true);
                }

                fillAddressFrom(lat, lng);
                setLocMessage("Pinned to your current location. Drag the pin to adjust.");

                useMyLocation.disabled = false;
                label.textContent = original;
            },
            function (error) {
                const messages = {
                    1: "Location permission was denied. Click the map to place the pin instead.",
                    2: "Your location is unavailable right now. Click the map to place the pin.",
                    3: "Finding your location took too long. Try again or click the map."
                };

                setLocMessage(messages[error.code] || "Could not get your location.", true);

                useMyLocation.disabled = false;
                label.textContent = original;
            },
            { enableHighAccuracy: true, timeout: 10000, maximumAge: 0 }
        );
    });

    // remove the pin (the address stays)
    clearPin.addEventListener("click", function () {
        latInput.value = "";
        lngInput.value = "";
        clearMarker();
        pickerMapEl.classList.remove("invalid");
        setLocMessage("Pin cleared. Save to apply it.");
    });


    /*MODAL  (add / edit) */

    const fieldNames = [
        "firstName", "lastName", "contact", "email",
        "username", "password", "confirmPassword",
        "openingStamps",
        "address", "latitude", "longitude"
    ];

    function clearErrors() {
        fieldNames.forEach(function (name) {
            const input = document.getElementById(name);
            input.closest(".field").classList.remove("invalid");
            document.getElementById(name + "Error").textContent = "";
        });
        pickerMapEl.classList.remove("invalid");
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
        setLocMessage("");
        addressTouched = false;

        if (account) {
            modalTitle.textContent = "Edit client account";
            modalSubtitle.textContent = "Update details for " + fullName(account) + ".";
            modalIcon.className = "icon-pencil";
            modalSubmit.textContent = "Save changes";
            passwordHint.textContent = "Leave blank to keep the current password.";

            document.getElementById("firstName").value = account.firstName;
            document.getElementById("lastName").value = account.lastName;
            document.getElementById("contact").value = account.contact;
            document.getElementById("email").value = account.email;
            document.getElementById("username").value = account.username;
            document.getElementById("openingStamps").value = account.openingStamps || 0;
            addressInput.value = account.address || "";

            if (hasPin(account)) {
                latInput.value = Number(account.lat).toFixed(6);
                lngInput.value = Number(account.lng).toFixed(6);
            }

            addressTouched = true;   // keep the saved address, don't overwrite it
        } else {
            modalTitle.textContent = "Add client account";
            modalSubtitle.textContent = "Create login credentials, the loyalty card and the client's address.";
            modalIcon.className = "icon-user-plus";
            modalSubmit.textContent = "Create account";
            passwordHint.textContent = "At least 8 characters.";
        }

        backdrop.hidden = false;
        document.body.style.overflow = "hidden";
        document.getElementById("firstName").focus();

        // the map needs the card to be visible before it can size itself
        const setupMap = function () {
            if (!ensurePickerMap()) return;

            pickerMap.invalidateSize();

            const coords = readTypedCoords();

            if (coords) {
                placeMarker(coords.lat, coords.lng, true);
            } else {
                clearMarker();
                pickerMap.setView([MAP_DEFAULT.lat, MAP_DEFAULT.lng], MAP_DEFAULT.zoom);
            }
        };

        setupMap();
        setTimeout(setupMap, 260);   // again once the card's opening animation ends
    }

    function closeModal() {
        backdrop.hidden = true;
        document.body.style.overflow = "";
        editingId = null;
        form.reset();
        clearErrors();
        resetPasswordToggles();
        setLocMessage("");
        clearMarker();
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
        if (event.key !== "Escape") return;

        if (!viewBackdrop.hidden) {
            closeLocation();
        } else if (!backdrop.hidden) {
            closeModal();
        }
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


    /*FORM VALIDATION + SAVE */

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

        // loyalty card: blank counts as 0
        const stampsText = v.openingStamps.trim();
        if (stampsText !== "" && (!/^\d+$/.test(stampsText) || parseInt(stampsText, 10) > MAX_STAMPS)) {
            fail("openingStamps", "Enter a whole number from 0 to 9.");
        }

        // location: the address is required, the GPS pin is optional
        if (v.address.trim().length < 5) {
            fail("address", "Enter the client's address.");
        }

        const typedLat = v.latitude.trim() !== "";
        const typedLng = v.longitude.trim() !== "";

        if ((typedLat || typedLng) && !readTypedCoords()) {
            fail("latitude", "Enter both a valid latitude and longitude, or leave both blank.");
            document.getElementById("longitude").closest(".field").classList.add("invalid");
            pickerMapEl.classList.add("invalid");
        }

        if (firstInvalid) document.getElementById(firstInvalid).focus();

        return valid;
    }

    form.addEventListener("submit", async function (event) {
        event.preventDefault();

        if (!validate()) return;

        const coords = readTypedCoords();   // null when the pin was left blank
        const stampsText = document.getElementById("openingStamps").value.trim();

        const data = {
            firstName: document.getElementById("firstName").value.trim(),
            lastName: document.getElementById("lastName").value.trim(),
            contact: document.getElementById("contact").value.trim(),
            email: document.getElementById("email").value.trim(),
            username: document.getElementById("username").value.trim(),
            address: addressInput.value.trim(),
            openingStamps: stampsText === "" ? 0 : parseInt(stampsText, 10)
        };

        // The password is read only to be sent to your server, which must
        // hash it (e.g. bcrypt or argon2). It is never kept on this page.
        // const password = document.getElementById("password").value;

        if (editingId) {
    const account = accounts.find(function (s) {
        return s.id === editingId;
    });

    if (!account || !account.mongoId) {
        alert("Could not identify this client account.");
        return;
    }

    applyAdminPin(account, coords);

    try {
        const updateData = {
            fullname: data.firstName + " " + data.lastName,
            email: data.email,
            username: data.username,
            contact: data.contact,
            address: data.address,
            openingStamps: data.openingStamps,
            latitude: account.lat,
            longitude: account.lng,
            locationSource: account.locationSource,
            locationUpdatedAt: account.locationUpdatedAt,
            locationAccuracy: account.locationAccuracy,
            gpsStatus: account.lat != null ? "shared" : (account.gpsStatus || "pending"),
            role: "client"
        };

        const newPassword =
            document.getElementById("password").value;

        if (newPassword) {
            updateData.password = newPassword;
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
            const errorData = await response.json();
            throw new Error(
                errorData.message || "Could not update client"
            );
        }

        await loadClientsFromDatabase();

        showToast(
            "Changes saved for " +
            data.firstName + " " +
            data.lastName
        );

    } catch (error) {
        console.error("CLIENT UPDATE ERROR:", error);

        alert(
            "Could not update client account: " +
            error.message
        );

        return;
    }

} else {
    const password =
        document.getElementById("password").value;

    try {
        const response = await fetch(
            "/users",
            {
                method: "POST",

                headers: {
                    "Content-Type":
                        "application/json"
                },

                body: JSON.stringify({
                    fullname:
                        data.firstName + " " +
                        data.lastName,

                    email:
                        data.email,

                    username:
                        data.username,

                    contact:
                        data.contact,

                    password:
                        password,

                    role:
                        "client",

                    address:
                        data.address,

                    openingStamps:
                        data.openingStamps,

                    latitude:
                        coords
                            ? coords.lat
                            : null,

                    longitude:
                        coords
                            ? coords.lng
                            : null,

                    locationSource:

                        coords ? CURRENT_ROLE : null,

                    locationUpdatedAt:

                        coords ? new Date().toISOString() : null,

                    gpsStatus:

                        coords ? "shared" : "pending",

                    archived:
                        false
                })
            }
        );

        const savedAccount =
            await response.json();

        if (!response.ok) {
            throw new Error(
                savedAccount.message ||
                "Failed to save client"
            );
        }

        await loadClientsFromDatabase();

        showToast(
            "Client account created for " +
            data.firstName + " " +
            data.lastName
        );

    } catch (error) {
        console.error(
            "CREATE CLIENT ERROR:",
            error
        );

        alert(
            "Could not save client account: " +
            error.message
        );

        return;
    }
}

        closeModal();
    });


    /* =====================================================
       HOOKS FOR THE CLIENT'S OWN PAGE
       In the real system the server does this when the client's
       device (client-location.js) calls /api/me/location and
       /api/me/location-status. These two functions let you try
       the same thing from the browser console:

         rhajjClients.receiveLocation("CLT-002", { lat: 17.55, lng: 120.38, accuracy: 20 })
         rhajjClients.receiveGpsStatus("CLT-006", "declined")
    ====================================================== */

    function findAccount(id) {
        return accounts.find(function (s) { return s.id === id; });
    }

    // The client agreed: save their device location.
    // By default it only fills a blank pin.
    function receiveLocation(id, location) {
        const account = findAccount(id);

        if (!account || !location) return false;
        if (!Number.isFinite(location.lat) || !Number.isFinite(location.lng)) return false;
        if (hasPin(account) && !CLIENT_CAN_UPDATE_LOCATION) return false;

        account.lat = location.lat;
        account.lng = location.lng;
        account.locationSource = "client";
        account.locationUpdatedAt = new Date().toISOString();
        account.locationAccuracy = Number.isFinite(location.accuracy) ? location.accuracy : null;
        account.gpsStatus = null;

        saveClients();
        render();
        return true;
    }

    // The client answered the consent message: "declined" or "pending".
    // A client who already has a pin is left alone.
    function receiveGpsStatus(id, status) {
        const account = findAccount(id);

        if (!account || hasPin(account)) return false;
        if (status !== "declined" && status !== "pending") return false;

        account.gpsStatus = status;

        saveClients();
        render();
        return true;
    }

    window.rhajjClients = {
        receiveLocation: receiveLocation,
        receiveGpsStatus: receiveGpsStatus
    };


    /* Start */

    // clients share their location from their own device: reload when this tab is opened again
    document.addEventListener("visibilitychange", function () {
        if (!document.hidden) loadClientsFromDatabase();
    });

    restoreClientSort();
    setView(false);
    loadClientsFromDatabase();

});
