/* =========================================================
   RHAJJ LAUNDRY SHOP
   CLIENT: MY LOCATION PAGE
   Consent message, GPS prompt and "confirm your pin" map.
   Header + sidebar behavior lives in ../../admin/dashboard.js,
   which must be loaded before this file.
========================================================= */

document.addEventListener("DOMContentLoaded", function () {

    /* =====================================================
       ELEMENTS
    ====================================================== */

    const byId = function (id) { return document.getElementById(id); };

    const locTag = byId("locTag");
    const notice = byId("notice");

    // the five steps (only one is shown at a time)
    const steps = {
        ask: byId("stepAsk"),
        locating: byId("stepLocating"),
        confirm: byId("stepConfirm"),
        pinned: byId("stepPinned"),
        declined: byId("stepDeclined")
    };

    const confirmAccuracy = byId("confirmAccuracy");
    const pinnedAddress = byId("pinnedAddress");
    const pinnedBy = byId("pinnedBy");
    const pinnedWhen = byId("pinnedWhen");
    const pinnedAccuracyRow = byId("pinnedAccuracyRow");
    const pinnedAccuracy = byId("pinnedAccuracy");

    const mapBox = byId("mapBox");
    const mapEmpty = byId("mapEmpty");
    const mapEmptyTitle = byId("mapEmptyTitle");
    const mapEmptyText = byId("mapEmptyText");
    const mapCaption = byId("mapCaption");
    const mapCaptionText = byId("mapCaptionText");

    const toast = byId("toast");


    /* =====================================================
       SETTINGS
    ====================================================== */

    const API = "";

    // Same rule as the Client accounts page: false means the client's
    // device only fills a blank pin. Once a pin exists, only the shop changes it.
    const CLIENT_CAN_UPDATE_LOCATION = false;

    /* =====================================================
       DATA
       The logged-in client is loaded from MongoDB by client-base.js
       (window.rhajjClient.me). The pin is saved on the client's account,
       so admin, staff and logistics see the same pin.
    ====================================================== */

    const client = window.rhajjClient;
    const me = client.me;

    function hasPin(record) {
        return record.lat != null && record.lng != null;
    }


    /* =====================================================
       SENDING THE ANSWER TO THE SHOP
       Saved on the client's account in MongoDB (PATCH /users/:id), where
       the Client accounts pages (admin and staff) and the logistics
       pick-up page read it.
    ====================================================== */

    async function saveToDatabase(fields) {
        if (!me.mongoId) return false;

        try {
            const response = await fetch(API + "/users/" + encodeURIComponent(me.mongoId), {
                method: "PATCH",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify(fields)
            });

            if (!response.ok) {
                const info = await response.json().catch(function () { return {}; });
                throw new Error(info.message || "The server refused the change.");
            }

            return true;

        } catch (error) {
            console.error("LOCATION SAVE ERROR:", error);
            return false;
        }
    }

    async function sendLocation(location) {
        const okLat = Number.isFinite(location.lat) && Math.abs(location.lat) <= 90;
        const okLng = Number.isFinite(location.lng) && Math.abs(location.lng) <= 180;

        if (!okLat || !okLng) return false;
        if (hasPin(me) && !CLIENT_CAN_UPDATE_LOCATION) return false;

        const fields = {
            latitude: location.lat,
            longitude: location.lng,
            locationSource: "client",
            locationUpdatedAt: new Date().toISOString(),
            locationAccuracy: Number.isFinite(location.accuracy) ? location.accuracy : null,
            gpsStatus: "shared"
        };

        const saved = await saveToDatabase(fields);
        if (!saved) return false;

        me.lat = fields.latitude;
        me.lng = fields.longitude;
        me.locationSource = fields.locationSource;
        me.locationUpdatedAt = fields.locationUpdatedAt;
        me.locationAccuracy = fields.locationAccuracy;
        me.gpsStatus = null;

        return true;
    }

    function sendGpsStatus(status) {
        if (hasPin(me)) return false;
        if (status !== "declined" && status !== "pending") return false;

        me.gpsStatus = status;
        saveToDatabase({ gpsStatus: status });
        return true;
    }


    /* =====================================================
       MAP SERVICE
       Everything that touches the map is in this one section
       (Leaflet + OpenStreetMap, same as the Client accounts page).
       Replace these functions if you switch map provider.
    ====================================================== */

    // Approximate center of Caoayan, Ilocos Sur
    const MAP_DEFAULT = { lat: 17.55, lng: 120.3833, zoom: 14 };
    const MAP_PIN_ZOOM = 17;

    const mapsReady = typeof window.L !== "undefined";

    function createMap(element) {
        const created = L.map(element).setView([MAP_DEFAULT.lat, MAP_DEFAULT.lng], MAP_DEFAULT.zoom);

        L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", {
            maxZoom: 19,
            attribution: '&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap</a> contributors'
        }).addTo(created);

        return created;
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

    // INTEGRATION POINT: device location. Replace with your GPS API if needed.
    // Calls onSuccess({ lat, lng, accuracy }) or onFailure(kind), where kind is
    // "denied", "unavailable" or "unsupported".
    function requestDevicePosition(onSuccess, onFailure) {
        if (!("geolocation" in navigator)) {
            onFailure("unsupported");
            return;
        }

        navigator.geolocation.getCurrentPosition(
            function (position) {
                onSuccess({
                    lat: position.coords.latitude,
                    lng: position.coords.longitude,
                    accuracy: Math.round(position.coords.accuracy)
                });
            },
            function (error) {
                onFailure(error && error.code === 1 ? "denied" : "unavailable");
            },
            { enableHighAccuracy: true, timeout: 15000, maximumAge: 0 }
        );
    }

    let map = null;
    let marker = null;

    // The map is built the first time it is shown, because Leaflet
    // needs a visible box to measure.
    function ensureMap() {
        if (!mapsReady) {
            mapBox.innerHTML =
                '<div class="map-unavailable">' +
                    '<i class="icon-map-pin-off"></i>' +
                    '<span>The map could not load. You can still confirm your pin.</span>' +
                '</div>';
            return null;
        }

        if (!map) {
            map = createMap(mapBox);

            // tapping the map moves the pin while the client is confirming
            map.on("click", function (event) {
                if (step === "confirm") movePin(event.latlng.lat, event.latlng.lng);
            });
        }

        map.invalidateSize();
        return map;
    }

    // Put the pin on the map (draggable only while confirming).
    function drawPin(lat, lng, draggable) {
        const shown = ensureMap();
        if (!shown) return;

        if (marker) {
            marker.remove();
            marker = null;
        }

        marker = L.marker([lat, lng], { icon: makePin(), draggable: draggable }).addTo(shown);

        if (draggable) {
            marker.on("dragend", function () {
                const at = marker.getLatLng();
                movePin(at.lat, at.lng);
            });
        }

        shown.setView([lat, lng], MAP_PIN_ZOOM);
    }


    /* =====================================================
       STATE
       step is null normally. It is "locating" while we wait for
       the browser, and "confirm" while the client checks the pin.
       Everything else comes from the client's saved record.
    ====================================================== */

    let step = null;
    let draft = null;       // { lat, lng, accuracy, moved } while confirming

    function currentView() {
        if (step) return step;
        if (hasPin(me)) return "pinned";
        if (me.gpsStatus === "declined") return "declined";
        return "ask";
    }


    /* =====================================================
       HELPERS
    ====================================================== */

    function formatDateTime(iso) {
        const date = new Date(iso);
        if (isNaN(date.getTime())) return "-";

        return date.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" }) +
            ", " + date.toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" });
    }

    function pinnedByLabel(source) {
        if (source === "client") return "You";
        if (source === "staff") return "Shop staff";
        if (source === "admin") return "Shop admin";
        return "-";
    }

    function setNotice(text) {
        notice.textContent = text || "";
        notice.hidden = !text;
    }

    let toastTimer = null;

    function showToast(message, isError) {
        toast.innerHTML = '<i class="' + (isError ? "icon-circle-alert" : "icon-circle-check") + '"></i><span></span>';
        toast.querySelector("span").textContent = message;
        toast.classList.toggle("error", Boolean(isError));
        toast.hidden = false;

        clearTimeout(toastTimer);
        toastTimer = setTimeout(function () {
            toast.hidden = true;
        }, 2600);
    }


    /* =====================================================
       HEADER
       Fills the profile menu from the client's record.
    ====================================================== */

    function fillHeader() {
        const fullName = (me.firstName + " " + me.lastName).trim();

        document.querySelectorAll(".profile-avatar").forEach(function (avatar) {
            avatar.textContent = me.firstName.charAt(0).toUpperCase();
        });

        byId("profileName").textContent = fullName;
        byId("profileEmail").textContent = me.email || "No email added";
        byId("profileContact").textContent = me.contact || "-";
        byId("profileClientId").textContent = me.id;
    }


    /* =====================================================
       RENDER
    ====================================================== */

    function renderTag(view) {
        let kind = "wait";
        let icon = "icon-clock";
        let text = "GPS pin pending";

        if (view === "pinned") {
            kind = "ok";
            icon = "icon-circle-check";
            text = "Pinned by " + pinnedByLabel(me.locationSource).toLowerCase();
        } else if (view === "declined") {
            kind = "bad";
            icon = "icon-map-pin-off";
            text = "You chose not to share GPS";
        }

        locTag.className = "loc-tag " + kind;
        locTag.innerHTML = '<i class="' + icon + '"></i><span></span>';
        locTag.querySelector("span").textContent = text;
    }

    function renderConfirmText() {
        if (!draft) {
            confirmAccuracy.textContent = "";
        } else if (draft.moved) {
            confirmAccuracy.textContent = "You moved the pin.";
        } else if (draft.accuracy != null) {
            confirmAccuracy.textContent = "Your device found you to within about " + draft.accuracy + " m.";
        } else {
            confirmAccuracy.textContent = "";
        }
    }

    function renderPinned() {
        pinnedAddress.textContent = me.address || "-";
        pinnedBy.textContent = pinnedByLabel(me.locationSource);
        pinnedWhen.textContent = me.locationUpdatedAt ? formatDateTime(me.locationUpdatedAt) : "-";

        pinnedAccuracyRow.hidden = me.locationAccuracy == null;
        pinnedAccuracy.textContent = me.locationAccuracy != null ? "About " + me.locationAccuracy + " m" : "-";
    }

    function renderMap(view) {
        const showMap = view === "confirm" || view === "pinned";

        mapBox.hidden = !showMap;
        mapEmpty.hidden = showMap;

        if (!showMap) {
            if (view === "declined") {
                mapEmptyTitle.textContent = "No GPS pin";
                mapEmptyText.textContent = "We will find you from your address instead.";
            } else if (view === "locating") {
                mapEmptyTitle.textContent = "Finding your location";
                mapEmptyText.textContent = "Your pin will show here in a moment.";
            } else {
                mapEmptyTitle.textContent = "No pin yet";
                mapEmptyText.textContent = "Allow location and your pin will show here.";
            }
        }

        const hasAddress = showMap && Boolean(me.address);
        mapCaption.hidden = !hasAddress;
        mapCaptionText.textContent = hasAddress ? me.address : "";

        if (!showMap) return;

        if (view === "confirm") drawPin(draft.lat, draft.lng, true);
        else drawPin(me.lat, me.lng, false);
    }

    // Render from state: change the data, then call render().
    function render() {
        const view = currentView();

        Object.keys(steps).forEach(function (name) {
            steps[name].hidden = name !== view;
        });

        renderTag(view);

        if (view === "confirm") renderConfirmText();
        if (view === "pinned") renderPinned();

        renderMap(view);
    }


    /* =====================================================
       ACTIONS
    ====================================================== */

    function movePin(lat, lng) {
        if (!draft) return;

        draft.lat = lat;
        draft.lng = lng;
        draft.accuracy = null;      // the device no longer measured this spot
        draft.moved = true;

        if (marker) marker.setLatLng([lat, lng]);
        renderConfirmText();
    }

    function startLocating() {
        if (step === "locating") return;

        setNotice("");
        step = "locating";
        render();

        requestDevicePosition(handlePosition, handleFailure);
    }

    function handlePosition(position) {
        if (step !== "locating") return;

        draft = { lat: position.lat, lng: position.lng, accuracy: position.accuracy, moved: false };
        step = "confirm";
        render();
    }

    function handleFailure(kind) {
        if (step !== "locating") return;

        step = null;

        if (kind === "denied") {
            // the browser blocked location, which counts as saying no
            sendGpsStatus("declined");
            setNotice("Location is turned off for this site. The shop will use your address instead. You can turn it on in your browser settings and try again.");
        } else if (kind === "unsupported") {
            setNotice("This browser cannot share your location. The shop will use your address instead.");
        } else {
            setNotice("We could not find your location. Check that GPS is on, then try again.");
        }

        render();
    }

    async function confirmPin() {
        if (!draft) return;

        const saved = await sendLocation({ lat: draft.lat, lng: draft.lng, accuracy: draft.accuracy });

        if (!saved) {
            setNotice("We could not save your pin. Check your connection and try again.");
            return;
        }

        setNotice("");
        draft = null;
        step = null;
        render();
        showToast("Your pin is saved");
    }

    function cancelConfirm() {
        draft = null;
        step = null;
        setNotice("");
        render();
    }

    function declineSharing() {
        sendGpsStatus("declined");
        setNotice("");
        render();
        showToast("Got it. The shop will use your address");
    }

    // One click listener for every button with a data-action
    document.addEventListener("click", function (event) {
        const button = event.target.closest("[data-action]");
        if (!button) return;

        const action = button.dataset.action;

        if (action === "allow") startLocating();
        else if (action === "decline") declineSharing();
        else if (action === "confirm") confirmPin();
        else if (action === "cancel") cancelConfirm();
    });


    /* =====================================================
       START
    ====================================================== */

    // wait for the profile from MongoDB, then draw the page
    client.ready.then(function () {
        fillHeader();
        render();

        // "Allow location" on the dashboard opens this page as location.html#allow,
        // so the browser permission prompt appears right away
        if (window.location.hash === "#allow" && !hasPin(me)) {
            startLocating();
        }
    });

});
