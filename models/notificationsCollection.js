const mongoose = require("mongoose");

/*
 * One notification = one thing that happened to an order.
 * It is made by server.js when an order is placed or changes.
 *
 *   roles  : who gets it by job ("admin", "staff", "logistics")
 *   userId : who gets it personally (the client's MongoDB id)
 *   readBy : ids of the users who already read it, so every admin and
 *            staff member keeps their own read / unread state
 */
const notificationSchema = new mongoose.Schema(
    {
        type: { type: String, required: true },

        roles: { type: [String], default: [] },
        userId: { type: String, default: null },

        orderId: { type: String, default: "" },
        orderNumber: { type: String, default: "" },

        title: { type: String, default: "" },
        lead: { type: String, default: "" },
        message: { type: String, default: "" },
        lines: { type: [String], default: [] },

        readBy: { type: [String], default: [] }
    },
    { timestamps: true }
);

notificationSchema.index({ roles: 1, createdAt: -1 });
notificationSchema.index({ userId: 1, createdAt: -1 });

module.exports = mongoose.model("Notification", notificationSchema);
