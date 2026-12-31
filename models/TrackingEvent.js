// models/TrackingEvent.js — one signal for Meta, waiting to go or already gone.
// Kept so a failed send can be tried again, and so the same lead never sends
// the same step twice: eventId is unique (ql_<lead>, sc_<lead>, pur_<lead>).
import mongoose from "mongoose";

const trackingEventSchema = new mongoose.Schema(
  {
    eventId:  { type: String, required: true, unique: true },
    name:     { type: String, required: true },   // QualifiedLead | Schedule | purchase
    leadId:   { type: mongoose.Schema.Types.ObjectId, ref: "Query", index: true },
    clientId: { type: String, required: true },   // the GA4 visitor id
    params:   { type: Object, default: {} },      // email, phone and name already hashed

    status:    { type: String, enum: ["pending", "sent", "expired"], default: "pending", index: true },
    attempts:  { type: Number, default: 0 },
    nextTryAt: { type: Date, default: Date.now },
    lastError: { type: String, default: "" },
    sentAt:    { type: Date, default: null },
  },
  { timestamps: true }
);

export default mongoose.models.TrackingEvent || mongoose.model("TrackingEvent", trackingEventSchema);
