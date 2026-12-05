const mongoose = require("mongoose");

/*
 * The shop settings (price list, rules, opening hours) as ONE document.
 * Before this, the price list only lived in the browser of whoever edited it,
 * so staff on other devices had no prices and the order form could not
 * fill in the price from the weight.
 */
const shopSchema = new mongoose.Schema(
    {
        key: { type: String, required: true, unique: true, default: "main" },
        data: { type: mongoose.Schema.Types.Mixed, default: null }
    },
    { timestamps: true }
);

module.exports = mongoose.model("Shop", shopSchema);
