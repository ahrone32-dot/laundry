const mongoose = require("mongoose");

const DeliverySchema = new mongoose.Schema({

    order: {
        type: mongoose.Schema.Types.ObjectId,
        ref: "Order"
    },

    driver: {
        type: mongoose.Schema.Types.ObjectId,
        ref: "User"
    },

    status: {
        type: String,
        default: "assigned"
    }

});

module.exports = mongoose.model("Delivery", DeliverySchema);