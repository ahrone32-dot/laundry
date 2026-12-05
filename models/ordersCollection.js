const mongoose = require("mongoose");

const ItemSchema = new mongoose.Schema({
    key: {
        type: String,
        required: true
    },

    kg: {
        type: Number,
        default: null
    },

    price: {
        type: Number,
        default: null
    }
}, {
    _id: false
});

const ActorSchema = new mongoose.Schema({
    role: {
        type: String,
        default: ""
    },

    name: {
        type: String,
        default: ""
    },

    at: {
        type: Date,
        default: null
    }
}, {
    _id: false
});

const PaymentSchema = new mongoose.Schema({
    mode: {
        type: String,
        enum: ["cash", "cashless"],
        required: true
    },

    method: {
        type: String,
        default: null
    },

    at: {
        type: Date,
        default: Date.now
    },

    recordedBy: {
        type: ActorSchema,
        default: null
    }
}, {
    _id: false
});

const OrderSchema = new mongoose.Schema({
    orderNumber: {
        type: String,
        required: true,
        unique: true
    },

    status: {
        type: String,
        enum: ["request", "processing", "ready", "paid", "declined", "cancelled"],
        default: "request"
    },

    type: {
        type: String,
        enum: ["pick-up", "walk-in"],
        required: true
    },

    customerId: {
        type: mongoose.Schema.Types.ObjectId,
        ref: "User",
        required: true
    },

    customer: {
        name: {
            type: String,
            required: true
        },

        contact: {
            type: String,
            default: ""
        }
    },

    address: {
        type: String,
        default: ""
    },

    latitude: {
        type: Number,
        default: null
    },

    longitude: {
        type: Number,
        default: null
    },

    pickupAt: {
        type: Date,
        default: null
    },

    returnMode: {
        type: String,
        enum: ["pick-up", "delivery"],
        default: "pick-up"
    },

    items: {
        type: [ItemSchema],
        default: []
    },

    kg: {
        type: Number,
        default: null
    },

    price: {
        type: Number,
        default: null
    },

    // free wash: the client's 10th transaction has its first 5 kg free.
    // price is what the client pays (after the discount); the items keep full prices.
    discount: {
        type: Number,
        default: 0,
        min: 0
    },

    freeWash: {
        type: Boolean,
        default: false
    },

    acceptedBy: {
        type: ActorSchema,
        default: null
    },

    processedBy: {
        type: ActorSchema,
        default: null
    },

    // logistics: who collected the laundry and who delivered it
    // (without these two fields Mongoose silently drops them when saving)
    pickedUpBy: {
        type: ActorSchema,
        default: null
    },

    deliveredBy: {
        type: ActorSchema,
        default: null
    },

    // declined by admin/staff (request only) or cancelled by the client
    declinedBy: {
        type: ActorSchema,
        default: null
    },

    declineReason: {
        type: String,
        default: ""
    },

    cancelledBy: {
        type: ActorSchema,
        default: null
    },

    cancelReason: {
        type: String,
        default: ""
    },

    payment: {
        type: PaymentSchema,
        default: null
    }
}, {
    timestamps: true
});

module.exports = mongoose.model("Order", OrderSchema);