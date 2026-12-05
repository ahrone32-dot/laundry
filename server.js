require("dotenv").config();

const express = require("express");
const mongoose = require("mongoose");
const bcrypt = require("bcryptjs");
const cors = require("cors");

const connectDB = require("./mongo");
const User = require("./models/usersCollection");
const Order = require("./models/ordersCollection");
const Notification = require("./models/notificationsCollection");
const Shop = require("./models/shopCollection");

const app = express();
app.set("trust proxy", 1);   // Railway sits behind a proxy: keep https in the sitemap


// ========================================
// MIDDLEWARE
// ========================================

// The pages are served by this same server, so the browser needs no CORS.
// Only set CORS_ORIGIN (comma separated) if a page is hosted somewhere else.
const allowedOrigins = (process.env.CORS_ORIGIN || "")
    .split(",")
    .map(function (o) { return o.trim(); })
    .filter(Boolean);

app.use(cors({
    origin: allowedOrigins.length ? allowedOrigins : false,
    methods: ["GET", "POST", "PATCH", "DELETE"],
    allowedHeaders: ["Content-Type"]
}));

app.use(express.json());

// ========================================
// WEBSITE FILES
// Only these folders are public. The server files, models and .env are NOT.
// ========================================

const path = require("path");

["admin", "client", "staff", "login", "logistics"].forEach(function (folder) {
    app.use("/" + folder, express.static(path.join(__dirname, folder)));
});


// ========================================
// DATABASE
// ========================================

connectDB();

// The email used to be a unique index, which breaks accounts without an email
// (two blanks count as a duplicate). Uniqueness is checked in the routes below instead.
async function dropOldEmailIndex() {
    try {
        await User.collection.dropIndex("email_1");
        console.log("Removed the old unique email index");
    } catch (error) {
        // the index is already gone: nothing to do
    }
}

if (mongoose.connection.readyState === 1) {
    dropOldEmailIndex();
} else {
    mongoose.connection.once("open", dropOldEmailIndex);
}


// ========================================
// ACCOUNT RULES
//   - email, phone number, name and username must be different on every account
//   - passwords are stored as bcrypt hashes, never as plain text
//   - a new password cannot repeat the current one or any of the last
//     PASSWORD_HISTORY_LIMIT old ones
// ========================================

const ROLES = ["admin", "staff", "logistics", "client"];
const PASSWORD_HISTORY_LIMIT = 10;

function cleanText(value) {
    return String(value === undefined || value === null ? "" : value).trim();
}

function nameKey(value) {
    return cleanText(value).replace(/\s+/g, " ").toLowerCase();
}

function emailKey(value) {
    return cleanText(value).toLowerCase();
}

function usernameKey(value) {
    return cleanText(value).toLowerCase();
}

// 0917 123 4567, 09171234567 and +63 917 123 4567 are the same number
function phoneKey(value) {
    let digits = cleanText(value).replace(/\D/g, "");

    if (!digits) return "";

    if (digits.indexOf("63") === 0 && digits.length === 12) digits = digits.slice(2);
    else if (digits.charAt(0) === "0") digits = digits.slice(1);

    return digits;
}

function validEmail(value) {
    return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value);
}

function validPhone(value) {
    return /^\+?\d{7,15}$/.test(cleanText(value).replace(/[\s()-]/g, ""));
}

function validUsername(value) {
    return /^[A-Za-z0-9._]{4,20}$/.test(value);
}

function strongPassword(value) {
    return value.length >= 8 && /[a-z]/.test(value) && /[A-Z]/.test(value) && /\d/.test(value);
}

// one error shape for every route: { message, field, errors: { field: message } }
function sendError(res, status, field, message) {
    const errors = {};
    errors[field] = message;

    return res.status(status).json({ message: message, field: field, errors: errors });
}

function sendConflicts(res, errors) {
    const fields = Object.keys(errors);

    return res.status(409).json({
        message: errors[fields[0]],
        field: fields[0],
        errors: errors
    });
}

// Which of these values already belong to another account? (archived accounts count too)
async function findConflicts(values, exceptId) {
    const others = await User.find(
        exceptId ? { _id: { $ne: exceptId } } : {},
        "fullname email username contact"
    );

    const errors = {};

    others.forEach(function (other) {
        if (values.fullname && !errors.fullname && nameKey(other.fullname) === nameKey(values.fullname)) {
            errors.fullname = "That name is already used by another account.";
        }

        if (values.email && !errors.email && emailKey(other.email) === emailKey(values.email)) {
            errors.email = "That email is already used by another account.";
        }

        if (values.contact && !errors.contact && phoneKey(other.contact) &&
            phoneKey(other.contact) === phoneKey(values.contact)) {
            errors.contact = "That phone number is already used by another account.";
        }

        if (values.username && !errors.username && usernameKey(other.username) &&
            usernameKey(other.username) === usernameKey(values.username)) {
            errors.username = "That username is already taken.";
        }
    });

    return errors;
}

// ---- passwords ----

function isHash(stored) {
    return typeof stored === "string" && /^\$2[aby]\$/.test(stored);
}

function hashPassword(plain) {
    return bcrypt.hash(plain, 10);
}

// accounts made before hashing still hold the plain password: they match until the next login
async function verifyPassword(plain, stored) {
    if (!stored) return false;

    return isHash(stored) ? bcrypt.compare(plain, stored) : plain === stored;
}

async function passwordWasUsed(user, plain) {
    if (await verifyPassword(plain, user.password)) return true;

    const history = user.passwordHistory || [];

    for (let i = 0; i < history.length; i++) {
        if (await bcrypt.compare(plain, history[i])) return true;
    }

    return false;
}

// the old password moves into the history, then the new one is saved (hashed)
async function setNewPassword(user, plain) {
    if (user.password) {
        const oldHash = isHash(user.password) ? user.password : await hashPassword(user.password);

        user.passwordHistory = [oldHash]
            .concat(user.passwordHistory || [])
            .slice(0, PASSWORD_HISTORY_LIMIT);
    }

    user.password = await hashPassword(plain);
}

// Checks and applies name / email / phone / username. Only values that really changed
// are compared with the other accounts, so old data never blocks an unrelated edit.
// Returns null when it worked, or a function that sends the error.
async function applyIdentity(user, body) {
    const next = {};

    if (body.fullname !== undefined) {
        const value = cleanText(body.fullname).replace(/\s+/g, " ");
        if (value.length < 2) return function (res) { return sendError(res, 400, "fullname", "Enter a name."); };
        next.fullname = value;
    }

    if (body.email !== undefined) {
        const value = emailKey(body.email);
        if (value && !validEmail(value)) return function (res) { return sendError(res, 400, "email", "Enter a valid email address."); };
        next.email = value;
    }

    if (body.contact !== undefined) {
        const value = cleanText(body.contact);
        if (value && !validPhone(value)) return function (res) { return sendError(res, 400, "contact", "Enter a valid contact number."); };
        next.contact = value;
    }

    if (body.username !== undefined) {
        const value = cleanText(body.username);
        if (value && !validUsername(value)) {
            return function (res) {
                return sendError(res, 400, "username", "4 to 20 characters: letters, numbers, dot or underscore.");
            };
        }
        next.username = value;
    }

    const changed = {};

    if (next.fullname !== undefined && nameKey(next.fullname) !== nameKey(user.fullname)) changed.fullname = next.fullname;
    if (next.email !== undefined && emailKey(next.email) !== emailKey(user.email)) changed.email = next.email;
    if (next.contact !== undefined && phoneKey(next.contact) !== phoneKey(user.contact)) changed.contact = next.contact;
    if (next.username !== undefined && usernameKey(next.username) !== usernameKey(user.username)) changed.username = next.username;

    if (Object.keys(changed).length) {
        const errors = await findConflicts(changed, user._id);

        if (Object.keys(errors).length) {
            return function (res) { return sendConflicts(res, errors); };
        }
    }

    if (next.fullname !== undefined) user.fullname = next.fullname;
    if (next.email !== undefined) user.email = next.email || undefined;
    if (next.contact !== undefined) user.contact = next.contact;
    if (next.username !== undefined) user.username = next.username || undefined;

    return null;
}


// ========================================
// LOGIN
// Accepts a username OR an email (capital letters do not matter).
// ========================================

function escapeRegex(text) {
    return text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

app.post("/login", async (req, res) => {
    try {
        const identifier = emailKey(req.body.identifier || req.body.username || req.body.email);
        const password = String(req.body.password || "");

        if (!identifier || !password) {
            return res.status(400).json({ message: "Enter your username or email and your password." });
        }

        const matches = await User.find({
            $or: [
                { email: identifier },
                { username: new RegExp("^" + escapeRegex(identifier) + "$", "i") }
            ]
        });

        // the password decides which account it is, in the rare case two share a name
        let user = null;

        for (let i = 0; i < matches.length; i++) {
            if (await verifyPassword(password, matches[i].password)) {
                user = matches[i];
                break;
            }
        }

        if (!user) {
            return res.status(401).json({
                message: "Invalid credentials"
            });
        }

        if (user.archived) {
            return res.status(403).json({
                message: "This account has been archived"
            });
        }

        // an old plain-text password is replaced by its hash now that it was proven right
        if (!isHash(user.password)) {
            user.password = await hashPassword(password);
            await user.save();
        }

        res.json({
            id: user._id,
            name: user.fullname,
            role: user.role,
            username: user.username || "",
            email: user.email || ""
        });

    } catch (error) {
        console.error("LOGIN ERROR:", error);

        res.status(500).json({
            message: error.message
        });
    }
});


// ========================================
// GET ALL USERS
// (the password and its history are removed from every user the server sends)
// ========================================

app.get("/users", async (req, res) => {
    try {
        const users = await User.find();

        res.json(users);

    } catch (error) {
        console.error("GET USERS ERROR:", error);

        res.status(500).json({
            message: error.message
        });
    }
});


// ========================================
// CREATE USER
// ========================================

app.post("/users", async (req, res) => {
    try {
        const body = req.body;

        const fullname = cleanText(body.fullname).replace(/\s+/g, " ");
        const email = emailKey(body.email);
        const username = cleanText(body.username);
        const contact = cleanText(body.contact);
        const password = String(body.password || "");

        if (fullname.length < 2) return sendError(res, 400, "fullname", "Enter a name.");
        if (ROLES.indexOf(body.role) === -1) return sendError(res, 400, "role", "Choose a valid role.");
        if (email && !validEmail(email)) return sendError(res, 400, "email", "Enter a valid email address.");
        if (contact && !validPhone(contact)) return sendError(res, 400, "contact", "Enter a valid contact number.");
        if (username && !validUsername(username)) {
            return sendError(res, 400, "username", "4 to 20 characters: letters, numbers, dot or underscore.");
        }
        if (password.length < 8) return sendError(res, 400, "password", "Password must be at least 8 characters.");

        const errors = await findConflicts({
            fullname: fullname,
            email: email,
            contact: contact,
            username: username
        });

        if (Object.keys(errors).length) return sendConflicts(res, errors);

        const user = new User({
            fullname: fullname,
            email: email || undefined,
            username: username || undefined,
            contact: contact,
            password: await hashPassword(password),
            role: body.role,

            archived: false,
            dateArchived: null,

            address: body.address || "",
            openingStamps: body.openingStamps || 0,

            latitude:
                body.latitude !== undefined
                    ? body.latitude
                    : null,

            longitude:
                body.longitude !== undefined
                    ? body.longitude
                    : null,

            gpsStatus: body.gpsStatus || "pending",
            locationSource: body.locationSource || null,
            locationUpdatedAt: body.locationUpdatedAt || null,
            locationAccuracy:
                body.locationAccuracy !== undefined
                    ? body.locationAccuracy
                    : null
        });

        await user.save();

        res.status(201).json(user);

    } catch (error) {
        console.error("CREATE USER ERROR:", error);

        res.status(500).json({
            message: error.message
        });
    }
});


// ========================================
// EDIT / ARCHIVE / RESTORE USER
// (used by the Accounts pages, when staff or admin edit someone else's account)
// ========================================

app.patch("/users/:id", async (req, res) => {
    try {
        const user = await User.findById(req.params.id);

        if (!user) {
            return res.status(404).json({
                message: "User not found"
            });
        }

        const identityProblem = await applyIdentity(user, req.body);
        if (identityProblem) return identityProblem(res);

        if (req.body.password) {
            const password = String(req.body.password);

            if (password.length < 8) {
                return sendError(res, 400, "password", "Password must be at least 8 characters.");
            }

            if (await passwordWasUsed(user, password)) {
                return sendError(res, 409, "password", "That password was used on this account before. Choose a new one.");
            }

            await setNewPassword(user, password);
        }

        if (req.body.role !== undefined) {
            if (ROLES.indexOf(req.body.role) === -1) return sendError(res, 400, "role", "Choose a valid role.");
            user.role = req.body.role;
        }

        if (req.body.address !== undefined) {
            user.address = req.body.address;
        }

        if (req.body.openingStamps !== undefined) {
            user.openingStamps = req.body.openingStamps;
        }

        if (req.body.latitude !== undefined) {
            user.latitude = req.body.latitude;
        }

        if (req.body.longitude !== undefined) {
            user.longitude = req.body.longitude;
        }

        // GPS choice and location details (client Dashboard and My location pages)
        [
            "gpsStatus",
            "locationSource",
            "locationUpdatedAt",
            "locationAccuracy"
        ].forEach(function (field) {
            if (req.body[field] !== undefined) {
                user[field] = req.body[field];
            }
        });

        if (req.body.archived !== undefined) {
            user.archived = req.body.archived;

            if (req.body.archived === true) {
                user.dateArchived = new Date();
            } else {
                user.dateArchived = null;
            }
        }

        await user.save();

        res.json(user);

    } catch (error) {
        console.error("PATCH ERROR:", error);

        res.status(500).json({
            message: error.message
        });
    }
});


// ========================================
// MY ACCOUNT (the Settings pages of all four roles)
//   GET   /account/:id            the account, without the password
//   PATCH /account/:id/profile    name, email, phone number, username
//   POST  /account/:id/password   current password + new password
// ========================================

app.get("/account/:id", async (req, res) => {
    try {
        const user = await User.findById(req.params.id);

        if (!user) return res.status(404).json({ message: "Account not found" });

        res.json(user);

    } catch (error) {
        console.error("GET ACCOUNT ERROR:", error);

        res.status(500).json({ message: error.message });
    }
});

app.patch("/account/:id/profile", async (req, res) => {
    try {
        const user = await User.findById(req.params.id);

        if (!user) return res.status(404).json({ message: "Account not found" });
        if (user.archived) return res.status(403).json({ message: "This account has been archived" });

        // only these four things can be changed from a Settings page
        const body = {
            fullname: req.body.fullname,
            email: req.body.email,
            contact: req.body.contact,
            username: req.body.username
        };

        const problem = await applyIdentity(user, body);
        if (problem) return problem(res);

        await user.save();

        res.json(user);

    } catch (error) {
        console.error("PROFILE UPDATE ERROR:", error);

        res.status(500).json({ message: error.message });
    }
});

app.post("/account/:id/password", async (req, res) => {
    try {
        const user = await User.findById(req.params.id);

        if (!user) return res.status(404).json({ message: "Account not found" });
        if (user.archived) return res.status(403).json({ message: "This account has been archived" });

        const currentPassword = String(req.body.currentPassword || "");
        const newPassword = String(req.body.newPassword || "");

        if (!(await verifyPassword(currentPassword, user.password))) {
            return sendError(res, 400, "currentPassword", "Your current password is not right.");
        }

        if (!strongPassword(newPassword)) {
            return sendError(res, 400, "newPassword", "Use at least 8 characters, including uppercase, lowercase, and a number.");
        }

        if (await passwordWasUsed(user, newPassword)) {
            return sendError(res, 409, "newPassword", "You already used this password before. Choose one you have not used.");
        }

        await setNewPassword(user, newPassword);
        await user.save();

        res.json({ message: "Password updated" });

    } catch (error) {
        console.error("PASSWORD CHANGE ERROR:", error);

        res.status(500).json({ message: error.message });
    }
});

// ========================================
// NOTIFICATIONS
// Made here, when an order is placed or changes, so every person gets
// the right message once, and it stays in their list after the order
// moves on.
//   client     : own orders (accepted, ready, picked up, paid ...)
//   admin/staff: a client placed an order, delivery option changed
//   logistics  : pick-up approved, ready for delivery
// ========================================

function normRole(role) {
    const r = String(role || "").toLowerCase();
    return r.indexOf("logistic") !== -1 ? "logistics" : r;
}

function manilaTime(value) {
    const d = new Date(value);

    if (isNaN(d.getTime())) return "";

    return d.toLocaleString("en-US", {
        timeZone: "Asia/Manila",
        month: "short",
        day: "numeric",
        hour: "numeric",
        minute: "2-digit"
    });
}

function pesos(amount) {
    return "\u20B1" + Number(amount).toLocaleString("en-US", {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2
    });
}

async function notify(data) {
    try {
        await Notification.create(data);
    } catch (error) {
        // a notification must never stop an order from saving
        console.error("NOTIFY ERROR:", error);
    }
}

function orderBasics(order) {
    return {
        orderId: String(order._id),
        orderNumber: order.orderNumber || ""
    };
}

function customerName(order) {
    return (order.customer && order.customer.name) || "A client";
}

function returnText(order) {
    return order.returnMode === "delivery"
        ? "Delivery to your address"
        : "Pick-up at the shop";
}

// an order is "open" while it is still going through the shop
function isOpenStatus(status) {
    return status === "request" || status === "processing" || status === "ready";
}

// the client may cancel until the laundry is collected or weighed
function canClientCancel(order) {
    if (order.status === "request") return true;

    if (order.status === "processing") {
        const weighed = (order.items || []).some(function (i) { return i.kg != null; }) ||
            (order.kg != null && Number(order.kg) > 0);

        return !order.pickedUpBy && !weighed;
    }

    return false;
}

function cleanReason(value) {
    return String(value || "").trim().slice(0, 200);
}

function cleanLines(lines) {
    return lines.filter(Boolean);
}

async function notifyOrderPlaced(order) {
    if (order.status !== "request") return;

    const no = order.orderNumber;

    await notify(Object.assign(orderBasics(order), {
        type: "order-placed",
        roles: ["admin", "staff"],
        title: "New order placed",
        lead: customerName(order),
        message: "placed an order (" + no + ")",
        lines: cleanLines([
            order.pickupAt ? "Pick-up: " + manilaTime(order.pickupAt) : "",
            order.address
        ])
    }));

    await notify(Object.assign(orderBasics(order), {
        type: "order-sent",
        userId: String(order.customerId),
        title: "Order sent",
        lead: no,
        message: "was sent. Waiting for the shop to accept it.",
        lines: cleanLines([
            order.pickupAt ? "Pick-up: " + manilaTime(order.pickupAt) : "",
            "When done: " + returnText(order)
        ])
    }));
}

async function notifyOrderChanged(order, before) {
    const no = order.orderNumber;
    const clientId = String(order.customerId);
    const delivery = order.returnMode === "delivery";

    if (before.status !== order.status) {

        if (order.status === "processing") {
            await notify(Object.assign(orderBasics(order), {
                type: "order-accepted",
                userId: clientId,
                title: "Order accepted",
                lead: no,
                message: "was accepted and is now being processed.",
                lines: cleanLines([
                    order.pickupAt ? "Pick-up: " + manilaTime(order.pickupAt) : "",
                    "When done: " + returnText(order)
                ])
            }));

            if (order.type === "pick-up") {
                await notify(Object.assign(orderBasics(order), {
                    type: "pickup-approved",
                    roles: ["logistics"],
                    title: "Pick-up approved",
                    lead: customerName(order),
                    message: "is waiting for pick-up (" + no + ")",
                    lines: cleanLines([
                        order.pickupAt ? "Pick-up: " + manilaTime(order.pickupAt) : "",
                        order.address,
                        delivery ? "To be delivered back to the client" : "Client collects it at the shop"
                    ])
                }));
            }
        }

        if (order.status === "ready") {
            await notify(Object.assign(orderBasics(order), {
                type: "order-ready",
                userId: clientId,
                title: "Your laundry is ready",
                lead: no,
                message: delivery ? "is ready and will be delivered to you." : "is ready for pick-up at the shop.",
                lines: cleanLines([
                    order.freeWash && order.discount > 0
                        ? "Free wash: the first 5 kg are free (-" + pesos(order.discount) + ")"
                        : "",
                    order.price != null ? "Total: " + pesos(order.price) : ""
                ])
            }));

            if (delivery) {
                await notify(Object.assign(orderBasics(order), {
                    type: "delivery-ready",
                    roles: ["logistics"],
                    title: "Ready for delivery",
                    lead: customerName(order),
                    message: "has laundry ready to deliver (" + no + ")",
                    lines: cleanLines([
                        order.address,
                        order.price != null ? "To collect: " + pesos(order.price) : ""
                    ])
                }));
            }
        }

        if (order.status === "declined") {
            const by = order.declinedBy && order.declinedBy.name ? " by " + order.declinedBy.name : "";

            await notify(Object.assign(orderBasics(order), {
                type: "order-declined",
                userId: clientId,
                title: "Order declined",
                lead: no,
                message: "was declined" + by + ".",
                lines: cleanLines([
                    order.declineReason ? "Reason: " + order.declineReason : "",
                    "You can place a new order any time"
                ])
            }));
        }

        if (order.status === "cancelled") {
            const roles = ["admin", "staff"];

            // logistics already knew about it once the pick-up was approved
            if (before.status === "processing" && order.type === "pick-up") roles.push("logistics");

            await notify(Object.assign(orderBasics(order), {
                type: "order-cancelled",
                roles: roles,
                title: "Order cancelled",
                lead: customerName(order),
                message: "cancelled " + no,
                lines: cleanLines([order.cancelReason ? "Reason: " + order.cancelReason : ""])
            }));

            await notify(Object.assign(orderBasics(order), {
                type: "order-cancelled",
                userId: clientId,
                title: "Order cancelled",
                lead: no,
                message: "was cancelled.",
                lines: []
            }));
        }

        if (order.status === "paid") {
            await notify(Object.assign(orderBasics(order), {
                type: "order-paid",
                userId: clientId,
                title: "Order completed",
                lead: no,
                message: "is paid. Thank you!",
                lines: cleanLines([
                    order.price != null ? "Total paid: " + pesos(order.price) : "",
                    "Your loyalty stamp was added"
                ])
            }));
        }
    }

    // the client changed pick-up / delivery while the order is still open
    if (before.returnMode !== order.returnMode && isOpenStatus(order.status)) {
        const roles = ["admin", "staff"];

        if (order.status === "processing" || order.status === "ready") roles.push("logistics");

        await notify(Object.assign(orderBasics(order), {
            type: "return-changed",
            roles: roles,
            title: "Delivery option changed",
            lead: customerName(order),
            message: "changed " + no + " to " + (delivery ? "delivery" : "pick-up at the shop"),
            lines: cleanLines([delivery ? order.address : ""])
        }));
    }

    // logistics collected the laundry
    if (!before.pickedUp && order.pickedUpBy) {
        const who = order.pickedUpBy.name || "Our rider";

        await notify(Object.assign(orderBasics(order), {
            type: "order-picked-up",
            userId: clientId,
            title: "Laundry picked up",
            lead: no,
            message: "was collected by " + who + " and is on its way to the shop.",
            lines: []
        }));

        await notify(Object.assign(orderBasics(order), {
            type: "order-picked-up",
            roles: ["admin", "staff"],
            title: "Laundry picked up",
            lead: customerName(order),
            message: "(" + no + ") was picked up by " + who,
            lines: cleanLines([order.address])
        }));
    }

    // logistics delivered it
    if (!before.delivered && order.deliveredBy) {
        await notify(Object.assign(orderBasics(order), {
            type: "order-delivered",
            userId: clientId,
            title: "Laundry delivered",
            lead: no,
            message: "was delivered to your address.",
            lines: []
        }));
    }
}

// who can see which notifications
function audienceFilter(userId, role) {
    const parts = [];
    const r = normRole(role);

    if (userId) parts.push({ userId: String(userId) });
    if (r && r !== "client") parts.push({ roles: r });

    return parts.length ? { $or: parts } : { _id: null };
}

app.get("/notifications", async (req, res) => {
    try {
        const userId = String(req.query.userId || "");

        const list = await Notification
            .find(audienceFilter(userId, req.query.role))
            .sort({ createdAt: -1 })
            .limit(30);

        res.json(list.map(function (n) {
            return {
                id: n._id,
                type: n.type,
                orderNumber: n.orderNumber,
                title: n.title,
                lead: n.lead,
                message: n.message,
                lines: n.lines,
                createdAt: n.createdAt,
                read: n.readBy.indexOf(userId) !== -1
            };
        }));

    } catch (error) {
        console.error("GET NOTIFICATIONS ERROR:", error);

        res.status(500).json({ message: error.message });
    }
});

app.patch("/notifications/read-all", async (req, res) => {
    try {
        const userId = String(req.body.userId || "");

        if (!userId) {
            return res.status(400).json({ message: "userId is required" });
        }

        const filter = Object.assign(
            {},
            audienceFilter(userId, req.body.role),
            { readBy: { $ne: userId } }
        );

        await Notification.updateMany(filter, { $addToSet: { readBy: userId } });

        res.json({ message: "All marked as read" });

    } catch (error) {
        console.error("READ ALL ERROR:", error);

        res.status(500).json({ message: error.message });
    }
});

app.patch("/notifications/:id/read", async (req, res) => {
    try {
        const userId = String(req.body.userId || "");

        if (!userId) {
            return res.status(400).json({ message: "userId is required" });
        }

        await Notification.findByIdAndUpdate(
            req.params.id,
            { $addToSet: { readBy: userId } }
        );

        res.json({ message: "Marked as read" });

    } catch (error) {
        console.error("READ NOTIFICATION ERROR:", error);

        res.status(500).json({ message: error.message });
    }
});


// ========================================
// ORDERS
// ========================================

app.get("/orders", async (req, res) => {
    try {
        const orders = await Order.find()
            .sort({ createdAt: -1 });

        // The pin lives on the client's account. For orders still open, hand out the
        // client's CURRENT pin, so logistics (and everyone else) always sees where the
        // client is now, even if the pin was set or moved after the order was placed.
        const customerIds = orders
            .filter(function (o) { return isOpenStatus(o.status); })
            .map(function (o) { return o.customerId; });

        const owners = await User.find(
            { _id: { $in: customerIds } },
            "latitude longitude address"
        );

        const pins = {};
        owners.forEach(function (u) { pins[String(u._id)] = u; });

        res.json(orders.map(function (order) {
            const plain = order.toObject();
            const owner = pins[String(order.customerId)];

            if (isOpenStatus(order.status) && owner &&
                owner.latitude != null && owner.longitude != null) {
                plain.latitude = owner.latitude;
                plain.longitude = owner.longitude;
            }

            return plain;
        }));

    } catch (error) {
        console.error("GET ORDERS ERROR:", error);

        res.status(500).json({
            message: error.message
        });
    }
});

app.post("/orders", async (req, res) => {
    try {
        // double-click guard: if this client already sent a request for the same
        // pick-up time in the last 2 minutes, return that one instead of a new copy
        if (
            req.body.customerId &&
            req.body.pickupAt &&
            (req.body.status || "request") === "request"
        ) {
            const recent = await Order.findOne({
                customerId: req.body.customerId,
                status: "request",
                pickupAt: new Date(req.body.pickupAt),
                createdAt: { $gte: new Date(Date.now() - 2 * 60 * 1000) }
            });

            if (recent) {
                return res.status(200).json(recent);
            }
        }

        const order = new Order({
            orderNumber: req.body.orderNumber,
            status: req.body.status || "request",
            type: req.body.type,

            customerId: req.body.customerId,

            customer: {
                name: req.body.customer.name,
                contact: req.body.customer.contact || ""
            },

            address: req.body.address || "",

            latitude:
                req.body.latitude !== undefined
                    ? req.body.latitude
                    : null,

            longitude:
                req.body.longitude !== undefined
                    ? req.body.longitude
                    : null,

            pickupAt: req.body.pickupAt || null,

            returnMode:
                req.body.returnMode || "pick-up",

            items: req.body.items || [],

            kg:
                req.body.kg !== undefined
                    ? req.body.kg
                    : null,

            price:
                req.body.price !== undefined
                    ? req.body.price
                    : null,

            discount: req.body.discount || 0,
            freeWash: Boolean(req.body.freeWash),

            acceptedBy: req.body.acceptedBy || null,
            processedBy: req.body.processedBy || null,
            payment: req.body.payment || null
        });

        await order.save();

        await notifyOrderPlaced(order);

        res.status(201).json(order);

    } catch (error) {
        console.error("CREATE ORDER ERROR:", error);

        res.status(500).json({
            message: error.message
        });
    }
});

app.patch("/orders/:id", async (req, res) => {
    try {
        const order = await Order.findById(req.params.id);

        if (!order) {
            return res.status(404).json({
                message: "Order not found"
            });
        }

        // remember how the order was, to know what changed
        const before = {
            status: order.status,
            returnMode: order.returnMode,
            pickedUp: Boolean(order.pickedUpBy),
            delivered: Boolean(order.deliveredBy)
        };

        const allowedFields = [
            "status",
            "type",
            "customer",
            "address",
            "latitude",
            "longitude",
            "pickupAt",
            "returnMode",
            "items",
            "kg",
            "price",
            "discount",
            "freeWash",
            "acceptedBy",
            "processedBy",
            "pickedUpBy",
            "deliveredBy",
            "payment",
            "declinedBy",
            "declineReason",
            "cancelledBy",
            "cancelReason"
        ];

        // declined / cancelled orders are closed for good
        if (before.status === "declined" || before.status === "cancelled") {
            return res.status(409).json({
                message: "This order is already " + before.status + " and can no longer be changed"
            });
        }

        const nextStatus = req.body.status;

        if (nextStatus === "declined") {
            if (before.status !== "request") {
                return res.status(409).json({
                    message: "Only order requests that are not accepted yet can be declined"
                });
            }

            req.body.declineReason = cleanReason(req.body.declineReason);
        }

        if (nextStatus === "cancelled") {
            if (!canClientCancel(order)) {
                return res.status(409).json({
                    message: "This order can no longer be cancelled because the laundry was already collected or weighed. Please contact the shop."
                });
            }

            req.body.cancelReason = cleanReason(req.body.cancelReason);
        }

        allowedFields.forEach(function (field) {
            if (req.body[field] !== undefined) {
                order[field] = req.body[field];
            }
        });

        await order.save();

        await notifyOrderChanged(order, before);

        res.json(order);

    } catch (error) {
        console.error("UPDATE ORDER ERROR:", error);

        res.status(500).json({
            message: error.message
        });
    }
});

app.delete("/orders/:id", async (req, res) => {
    try {
        const order = await Order.findByIdAndDelete(
            req.params.id
        );

        if (!order) {
            return res.status(404).json({
                message: "Order not found"
            });
        }

        res.json({
            message: "Order deleted"
        });

    } catch (error) {
        console.error("DELETE ORDER ERROR:", error);

        res.status(500).json({
            message: error.message
        });
    }
});

// ========================================
// SHOP SETTINGS (price list, rules, opening hours)
// One shared copy, so every device sees the same prices.
// ========================================

app.get("/shop", async (req, res) => {
    try {
        const doc = await Shop.findOne({ key: "main" });

        res.json({ data: doc ? doc.data : null });

    } catch (error) {
        console.error("GET SHOP ERROR:", error);

        res.status(500).json({ message: error.message });
    }
});

app.put("/shop", async (req, res) => {
    try {
        const data = req.body && req.body.data;

        if (!data || !Array.isArray(data.services)) {
            return res.status(400).json({ message: "Invalid shop data" });
        }

        // pictures stay in the browser: they are too big to keep here
        data.services = data.services.map(function (service) {
            return Object.assign({}, service, { image: null });
        });

        await Shop.findOneAndUpdate(
            { key: "main" },
            { key: "main", data: data },
            { upsert: true, returnDocument: "after" }
        );

        res.json({ message: "Shop saved" });

    } catch (error) {
        console.error("SAVE SHOP ERROR:", error);

        res.status(500).json({ message: error.message });
    }
});

// ========================================
// SEARCH ENGINES
// Only the public login page is listed. The private pages are blocked.
// ========================================

app.get("/robots.txt", (req, res) => {
    const base = req.protocol + "://" + req.get("host");

    res.type("text/plain").send(
        "User-agent: *\n" +
        "Allow: /login/\n" +
        "Disallow: /admin/\n" +
        "Disallow: /staff/\n" +
        "Disallow: /client/\n" +
        "Disallow: /logistics/\n\n" +
        "Sitemap: " + base + "/sitemap.xml\n"
    );
});

app.get("/sitemap.xml", (req, res) => {
    const base = req.protocol + "://" + req.get("host");

    res.type("application/xml").send(
        '<?xml version="1.0" encoding="UTF-8"?>\n' +
        '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n' +
        "  <url><loc>" + base + "/login/login.html</loc></url>\n" +
        "</urlset>\n"
    );
});

// ========================================
// TEST
// ========================================

app.get("/", (req, res) => {
    res.redirect("/login/login.html");
});

// used by the host to check that the server is alive
app.get("/health", (req, res) => {
    res.send("Laundry System API Running");
});


// ========================================
// START SERVER
// ========================================

const PORT = process.env.PORT || 5000;

app.listen(PORT, () => {
    console.log("Server running on port " + PORT);
});