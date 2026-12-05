const mongoose = require("mongoose");

const PaymentSchema = new mongoose.Schema({

    order: {
        type: mongoose.Schema.Types.ObjectId,
        ref: "Order"
    },

    amount: Number,

    paymentMethod: String,

    paymentStatus: {
        type: String,
        default: "pending"
    }

});

module.exports = mongoose.model("Payment", PaymentSchema);