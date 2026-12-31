// utils/leadWon.js — the one rule about winning a lead.
//
// A lead is not won when somebody says so, and not when the client says yes
// on a call: it is won when the advance is actually in the bank. Everything
// upstream — an accepted proposal, a conversion to client, a status typed on
// the board — now asks here first, so there is a single answer to "is this
// won?" rather than three screens each deciding for themselves.
//
// The moment a payment is recorded against the lead's invoice, the lead moves
// to Won by itself (pages/api/admin/invoices/[id]/index.js).
import Invoice from "@/models/Invoice";
import Query from "@/models/Query";
import { trackWon } from "@/utils/serverTracking";

// The wording lives with the rest of the board's vocabulary so the screens can
// print it; this module is the half that enforces it.
export { WON_RULE } from "@/utils/leadsMeta";

/* Has any money actually come in against this lead? The advance is the first
   invoice raised, and a part payment of it still counts as the advance being
   in — the client has paid, which is what the rule is about. */
export async function advanceReceived(leadId) {
  const paid = await Invoice.findOne({
    leadId,
    $or: [
      { status: "Paid" },
      { status: "Partly paid" },
      { "payments.0": { $exists: true } },
    ],
  }).select("_id").lean();
  return !!paid;
}

/* The first payment wins the lead, and that is when the deal is written down:
   billed monthly or yearly, how much, and for how many months. All three are
   needed before the payment is taken. Returns the message to show when they are
   missing, or "" when the payment can go ahead. A lead already won, or one whose
   deal is already on record, is never asked again. */
export const DEAL_RULE = "This payment wins the lead — fill in the billing type, the amount and the contract months first";

export async function saveDeal(leadId, deal) {
  if (!leadId) return "";
  const lead = await Query.findById(leadId).select("stage billing_type amount contract_months").lean();
  if (!lead || lead.stage === "Won") return "";

  const billing_type = String(deal?.billing_type || "");
  const amount = Math.round(Number(deal?.amount || 0));
  const contract_months = Math.round(Number(deal?.contract_months || 0));
  if (["monthly", "yearly"].includes(billing_type) && amount > 0 && contract_months > 0) {
    await Query.updateOne({ _id: leadId }, { $set: { billing_type, amount, contract_months } });
    return "";
  }
  return lead.billing_type && lead.amount > 0 && lead.contract_months > 0 ? "" : DEAL_RULE;
}

/* Called from the invoice end the moment a payment lands. Forward only — a
   lead already won stays won, and the event is written once. */
export async function winLeadOnPayment(leadId, note) {
  if (!leadId) return;
  const won = await Query.findOneAndUpdate(
    { _id: leadId, stage: { $ne: "Won" } },
    {
      $set: { stage: "Won" },
      $push: { events: { at: new Date(), type: "status", text: note || "Advance received — lead won" } },
    },
    { new: true }
  ).lean().catch(() => null);
  if (won) await trackWon(won);
}

/* The other half of the same rule. A payment entered by mistake and then
   taken off leaves no advance, so the lead cannot stay Won on the strength of
   money that is not there. It goes back to Negotiation, which is where the
   chasing belongs — a lead converted to a client is left alone, because that
   client record is already out in Operations. */
export async function unwinLeadIfUnpaid(leadId) {
  if (!leadId) return;
  if (await advanceReceived(leadId)) return;
  await Query.findOneAndUpdate(
    { _id: leadId, stage: "Won", clientId: { $in: [null, undefined] } },
    {
      $set: { stage: "Negotiation" },
      $push: {
        events: {
          at: new Date(),
          type: "status",
          text: "Payment removed — back to Negotiation until the advance is in",
        },
      },
    }
  ).catch(() => {});
}
