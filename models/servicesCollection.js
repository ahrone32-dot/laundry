// backend/models/Service.js

const mongoose = require("mongoose");

const ServiceSchema = new mongoose.Schema({
    serviceName: String,
    pricePerKg: Number
});

module.exports = mongoose.model("Service", ServiceSchema);