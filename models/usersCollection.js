const mongoose = require("mongoose");

const UserSchema = new mongoose.Schema({
    fullname: {
        type: String,
        required: true,
        trim: true
    },

    // optional: some accounts log in with a username only. Uniqueness is checked
    // by server.js (it ignores capital letters and blank emails).
    email: {
        type: String,
        trim: true,
        lowercase: true
    },

    username: {
        type: String,
        trim: true
    },

    contact: {
        type: String,
        default: ""
    },

    // always a bcrypt hash; the old plain-text ones are converted at the first login
    password: {
        type: String,
        required: true
    },

    // hashes of the passwords this account used before (newest first),
    // so a new password can never repeat an old one
    passwordHistory: {
        type: [String],
        default: []
    },

    role: {
        type: String,
        enum: ["admin", "client", "staff", "logistics"],
        required: true
    },

    archived: {
        type: Boolean,
        default: false
    },

    dateArchived: {
        type: Date,
        default: null
    },

    address: {
        type: String,
        default: ""
    },

    openingStamps: {
        type: Number,
        default: 0,
        min: 0,
        max: 9
    },

    latitude: {
        type: Number,
        default: null
    },

    longitude: {
        type: Number,
        default: null
    },

    // where the pin came from and what the client chose about sharing GPS
    gpsStatus: {
        type: String,
        default: "pending"          // "pending", "declined" or "shared"
    },

    locationSource: {
        type: String,
        default: null               // "client", "staff" or "admin"
    },

    locationUpdatedAt: {
        type: Date,
        default: null
    },

    locationAccuracy: {
        type: Number,
        default: null
    }

}, {
    timestamps: true,

    // the password and its history never leave the server
    toJSON: {
        transform: function (doc, ret) {
            delete ret.password;
            delete ret.passwordHistory;
            return ret;
        }
    }
});

module.exports = mongoose.model("User", UserSchema);