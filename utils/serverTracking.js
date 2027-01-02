// utils/serverTracking.js — tells Meta what became of a lead.
//
// The website already reports the lead itself. From here on only the CRM knows
// what happened, so three steps are sent to our own tag server, which passes
// them to Meta:
//   Schedule       a meeting is booked           sc_<leadId>
//   QualifiedLead  status set to Qualified       ql_<leadId>
//   purchase       won, the advance is in        pur_<leadId>, with the contract value
//
// Settings (.env): GA4_API_SECRET. Optional: GA4_ID, SGTM_URL, and
// GTM_PREVIEW_HEADER while testing. Until the secret is set nothing is sent;
// events wait as pending for up to three days.
//
// A lead ticked "Test lead" sends nothing: no event is written for it, and one
// still waiting when the box is ticked is thrown away instead of sent.
//
// Nothing in here throws: a tracking error must never stop a status or a
// payment from being saved.
import crypto from "crypto";
import dbConnect from "@/utils/dbConnect";
import TrackingEvent from "@/models/TrackingEvent";
import Query from "@/models/Query";

// Meta records the time an event arrives, so an old one would land on the
// wrong day. Past this it is dropped.
const MAX_AGE = 3 * 24 * 3600000;
const MINUTE = 60000;

const config = () => ({
  url: (process.env.SGTM_URL || "https://data.viralon.in").replace(/\/+$/, ""),
  id: process.env.GA4_ID || "G-0ZJF5VRWH3",
  secret: process.env.GA4_API_SECRET || "",
});

const hash = (v) => (v ? crypto.createHash("sha256").update(v).digest("hex") : "");

/* The lead's saved details in the names Meta's tag reads. Anything empty is
   left out rather than sent blank. */
function leadParams(lead) {
  const t = lead.tracking || {};
  const [first, ...rest] = String(lead.name || "").trim().toLowerCase().split(/\s+/);
  const digits = String(lead.phone || "").replace(/\D/g, "").replace(/^0+/, "");
  const all = {
    page_location: t.page_url || "https://viralon.in/",
    ip_override: t.client_ip,
    user_agent: t.user_agent,
    "x-fb-ck-fbc": t.fbc,
    "x-fb-ck-fbp": t.fbp,
    "x-fb-ud-em": hash(String(lead.email || "").trim().toLowerCase()),
    "x-fb-ud-ph": hash(digits.length === 10 ? `91${digits}` : digits),
    "x-fb-ud-fn": hash(first),
    "x-fb-ud-ln": hash(rest.join(" ")),
  };
  return Object.fromEntries(Object.entries(all).filter(([, v]) => v));
}

/* Asked of the database each time, so a box ticked a second ago counts. */
const isTestLead = (leadId) => Query.exists({ _id: leadId, testLead: true });

/* Take one waiting event and send it. The claim pushes nextTryAt forward in the
   same write, so two passes can never send the same event at once. */
async function sendOne(filter) {
  const { url, id, secret } = config();
  if (!secret) return null;
  const now = Date.now();
  const ev = await TrackingEvent.findOneAndUpdate(
    { ...filter, status: "pending", nextTryAt: { $lte: new Date(now) }, createdAt: { $gte: new Date(now - MAX_AGE) } },
    { $inc: { attempts: 1 }, $set: { nextTryAt: new Date(now + 5 * MINUTE) } },
    { new: true, sort: { createdAt: 1 } }
  ).lean();
  if (!ev) return null;
  if (await isTestLead(ev.leadId)) {
    await TrackingEvent.deleteOne({ _id: ev._id });
    return ev;
  }

  try {
    const headers = { "Content-Type": "application/json" };
    // Testing only: shows the event in the GTM preview window.
    if (process.env.GTM_PREVIEW_HEADER) headers["X-Gtm-Server-Preview"] = process.env.GTM_PREVIEW_HEADER;
    const r = await fetch(
      `${url}/mp/collect?measurement_id=${encodeURIComponent(id)}&api_secret=${encodeURIComponent(secret)}`,
      {
        method: "POST",
        headers,
        body: JSON.stringify({
          client_id: ev.clientId,
          events: [{ name: ev.name, params: { event_id: ev.eventId, ...ev.params } }],
        }),
        signal: AbortSignal.timeout(8000),
      }
    );
    if (!r.ok) throw new Error(`HTTP ${r.status}`);
    await TrackingEvent.updateOne({ _id: ev._id }, { $set: { status: "sent", sentAt: new Date(), lastError: "" } });
  } catch (e) {
    // Try again in 5 minutes, then 10, then 15 … never more than an hour apart.
    await TrackingEvent.updateOne({ _id: ev._id }, {
      $set: {
        lastError: String(e?.message || e).slice(0, 300),
        nextTryAt: new Date(Date.now() + Math.min(ev.attempts * 5, 60) * MINUTE),
      },
    });
  }
  return ev;
}

/* Whatever is still waiting. Runs on the lead automation's one-minute beat. */
export async function flushTracking(limit = 20) {
  try {
    await dbConnect();
    await TrackingEvent.updateMany(
      { status: "pending", createdAt: { $lt: new Date(Date.now() - MAX_AGE) } },
      { $set: { status: "expired" } }
    );
    for (let n = 0; n < limit; n += 1) if (!(await sendOne({}))) break;
  } catch (e) {
    console.error("server tracking:", e?.message);
  }
}

/* Writes the event down, then sends it without keeping the salesperson waiting.
   Only the write is awaited, so nothing is lost if the tag server is away. */
async function queue(lead, name, prefix, extra = {}) {
  try {
    if (await isTestLead(lead._id)) return;
    const id = String(lead._id);
    const ev = await TrackingEvent.create({
      eventId: `${prefix}_${id}`,
      name,
      leadId: lead._id,
      clientId: lead.tracking?.ga_client_id || `${id}.${Math.floor(Date.now() / 1000)}`,
      params: { ...leadParams(lead), ...extra },
    });
    sendOne({ _id: ev._id }).catch((e) => console.error("server tracking:", e?.message));
  } catch (e) {
    // 11000: this lead already sent this step, which is exactly the point.
    if (e?.code !== 11000) console.error("server tracking:", e?.message);
  }
}

/* Total contract value, without GST. */
export function contractValue(lead) {
  const amount = Number(lead.amount) || 0;
  const months = Number(lead.contract_months) || 0;
  return Math.round(lead.billing_type === "yearly" ? (amount * months) / 12 : amount * months);
}

export const trackQualified = (lead) => queue(lead, "QualifiedLead", "ql");
export const trackMeeting = (lead) => queue(lead, "Schedule", "sc");
export async function trackWon(lead) {
  const value = contractValue(lead);
  // A lead won before these fields existed has no value to report.
  if (!(value > 0)) return;
  await queue(lead, "purchase", "pur", { value, currency: "INR" });
}
