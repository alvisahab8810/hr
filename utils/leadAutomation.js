// utils/leadAutomation.js — the lead mails that go out without anyone clicking.
//
// Everything here hangs off a booked meeting. A brand new lead gets nothing
// from this app -- the website already sends its own acknowledgement the
// moment the form is submitted (viralon-new, pages/api/queries/query.js), and
// a second mail from here only put two of them in the same inbox.
//   1. reminders — the LADDER rungs before a booked meeting.
//   2. afterMeeting — the pack, or the note when they did not turn up.
// Both are driven off the same record (remindersSent) the manual "Send now"
// writes, so a mail can never go twice.
//
// It runs on a timer inside the Node process (see startLeadAutomation) and the
// /api/cron/lead-reminders endpoint calls the same function, so an external
// cron stays a safe backup rather than the only trigger.
import dbConnect from "@/utils/dbConnect";
import Query from "@/models/Query";
import { LADDER, rungGone } from "@/utils/leadsMeta";
import { buildLeadMail, sendLeadMail } from "@/utils/leadMail";
import { flushTracking } from "@/utils/serverTracking";

const LABEL = {
  invite: "Auto-reply",
  material: "Post-meeting pack",
  noshow: "Missed the meeting",
  confirm: "Meeting confirmation",
  d2: "Reminder · 2 days before",
  d1: "Reminder · 1 day before",
  h3: "Reminder · 3 hours before",
  m45: "Reminder · 45 mins before",
  start: "Reminder · at start time",
};

// "2026-09-04" + "16:30" (IST) -> epoch ms. Missing time means 10:00 IST.
function meetingAt(lead) {
  if (!lead.meetingDate) return 0;
  const t = /^\d{2}:\d{2}$/.test(lead.meetingTime || "") ? lead.meetingTime : "10:00";
  const ms = Date.parse(`${lead.meetingDate}T${t}:00+05:30`);
  return Number.isNaN(ms) ? 0 : ms;
}

// Meetings are written and read in IST, so the calendar day has to be IST too
// — at 01:00 IST a UTC date is still yesterday, and "tomorrow" would be wrong.
const IST = 5.5 * 3600000;
const istDay = (ms) => new Date(ms + IST).toISOString().slice(0, 10);
const istHour = (ms) => new Date(ms + IST).getUTCHours();
const daysApart = (from, to) =>
  Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / 86400000);

// The day the auto-reply went live. Nothing older than this is ever mailed.
const LIVE_FROM = Date.parse("2026-09-03T00:00:00+05:30");

const hasKey = (lead, k) => (lead.remindersSent || []).some((r) => r.key === k);

async function mark(lead, key, text) {
  await Query.findByIdAndUpdate(lead._id, {
    $push: {
      remindersSent: { key, at: new Date() },
      events: { at: new Date(), type: "mail", text },
    },
  }).catch(() => {});
}

/* Every fresh lead with an address gets one acknowledgement. */
async function autoReply(sent, skipped) {
  // Only look back a couple of days, and never past the day this was switched
  // on: turning it on must not mail the whole history.
  const since = new Date(Math.max(Date.now() - 2 * 24 * 3600000, LIVE_FROM));
  const leads = await Query.find({
    createdAt: { $gte: since },
    email: { $nin: ["", null] },
    status: { $nin: ["Lost", "Not qualified"] },
    stage: { $ne: "Won" },
  })
    .select("name businessName phone email remindersSent createdAt")
    .lean();

  for (const lead of leads) {
    if (hasKey(lead, "invite")) continue;
    try {
      const mail = buildLeadMail("invite", lead);
      if (!mail) continue;
      await sendLeadMail({ to: lead.email, subject: mail.subject, html: mail.html });
      await mark(lead, "invite", `${LABEL.invite} sent automatically to ${lead.email}`);
      sent.push({ lead: String(lead._id), key: "invite" });
    } catch (e) {
      skipped.push({ lead: String(lead._id), key: "invite", error: e?.message });
    }
  }
  return leads.length;
}

/* The reminder ladder for meetings still ahead. Meeting times are IST. */
async function reminders(sent, skipped) {
  const now = Date.now();
  const today = istDay(now);

  const leads = await Query.find({
    meetingDate: { $gte: today },
    email: { $nin: ["", null] },
    held: { $in: ["", null] },
    status: { $nin: ["Lost", "Not qualified"] },
    stage: { $ne: "Won" },
  })
    .select("name email meetingDate meetingTime meetingMode remindersSent status")
    .lean();

  for (const lead of leads) {
    const at = meetingAt(lead);
    // The start rung is due at the meeting time itself, so a run that lands a
    // few minutes late must still send it — but nothing fires long after.
    if (!at || now > at + 30 * 60000) continue;

    const already = new Set((lead.remindersSent || []).map((r) => r.key));
    const left = at - now;                          // still to go, in ms
    const days = daysApart(today, lead.meetingDate); // 0 = today, 1 = tomorrow
    const hour = istHour(now);

    // Each rung has to be true when the lead reads it. "2 days before" and
    // "tomorrow" are claims about the calendar, so they go by the date, never
    // by hours left — a meeting booked for today must not get either of them,
    // only the hour rungs that actually fit the time it was set for. Those two
    // also keep office hours; nobody wants a reminder at 3am.
    const isDue = (r) => {
      if (r.k === "confirm") return true;
      if (r.k === "d2") return days === 2 && hour >= 9 && hour < 21;
      if (r.k === "d1") return days === 1 && hour >= 9 && hour < 21;
      // Past its offset, but not so far past that the mail would name a time
      // that has already gone -- rungGone draws that line, and the board reads
      // it from the same place.
      return left <= r.off * 3600000 && !rungGone(r.k, lead.meetingDate, lead.meetingTime);
    };

    // Tightest first.
    const due = LADDER.filter((r) => !already.has(r.k) && isDue(r))
      .sort((a, b) => (a.off === null ? 1e9 : a.off) - (b.off === null ? 1e9 : b.off));
    if (!due.length) continue;

    // Catching up (a cron that was down, or a meeting booked at short notice)
    // must not dump four mails on one lead: only the tightest rung goes out,
    // the rest are recorded as passed so they never fire late.
    const [send, ...passed] = due;
    try {
      const mail = buildLeadMail(send.k, lead);
      if (!mail) continue;
      await sendLeadMail({ to: lead.email, subject: mail.subject, html: mail.html });
      await mark(lead, send.k, `${LABEL[send.k] || send.n} sent automatically to ${lead.email}`);
      sent.push({ lead: String(lead._id), key: send.k });
    } catch (e) {
      // One bad address must not stop the run.
      skipped.push({ lead: String(lead._id), key: send.k, error: e?.message });
      continue;
    }
    if (passed.length) {
      await Query.findByIdAndUpdate(lead._id, {
        $push: { remindersSent: { $each: passed.map((p) => ({ key: p.k, at: new Date() })) } },
      }).catch(() => {});
    }
  }
  return leads.length;
}

/* After the meeting. Nothing goes out on a guess: the rep has to mark the
   meeting held or a no-show first, and then only one mail follows. A meeting
   left unmarked stays silent. */
async function afterMeeting(sent, skipped) {
  const now = Date.now();
  // Look back a week, so a meeting marked late still gets its mail.
  const from = new Date(now - 7 * 24 * 3600000).toISOString().slice(0, 10);
  const leads = await Query.find({
    meetingDate: { $gte: from },
    held: { $in: ["held", "noshow"] },
    email: { $nin: ["", null] },
  })
    .select("name businessName email meetingDate meetingTime meetingMode held remindersSent")
    .lean();

  for (const lead of leads) {
    const at = meetingAt(lead);
    // Give the call an hour to finish before anything lands.
    if (!at || now < at + 3600000) continue;

    const key = lead.held === "noshow" ? "noshow" : "material";
    if (hasKey(lead, key)) continue;
    try {
      const mail = buildLeadMail(key, lead);
      if (!mail) continue;
      await sendLeadMail({ to: lead.email, subject: mail.subject, html: mail.html });
      await mark(lead, key, `${LABEL[key]} sent automatically to ${lead.email}`);
      sent.push({ lead: String(lead._id), key });
    } catch (e) {
      skipped.push({ lead: String(lead._id), key, error: e?.message });
    }
  }
  return leads.length;
}

export async function runLeadAutomation() {
  await dbConnect();
  const sent = [];
  const skipped = [];
  // The website sends the acknowledgement itself the moment the form is
  // submitted (viralon-new, pages/api/queries/query.js), so this used to put a
  // second mail in the same inbox minutes later. The "invite" template is
  // still there for the board's own Send now button.
  const a = 0; // await autoReply(sent, skipped);
  const b = await reminders(sent, skipped);
  const c = await afterMeeting(sent, skipped);
  return { checked: a + b + c, sent, skipped };
}

/* The exact moment the next unsent rung of any booked meeting comes round.
   The rungs are times, not periods — "45 mins before" means 20:26 and nothing
   else — so the clock below aims at this instead of waiting for whatever
   minute a poll happens to land on. */
async function nextRungAt() {
  const now = Date.now();
  const leads = await Query.find({
    meetingDate: { $gte: istDay(now) },
    email: { $nin: ["", null] },
    held: { $in: ["", null] },
    status: { $nin: ["Lost", "Not qualified"] },
    stage: { $ne: "Won" },
  })
    .select("meetingDate meetingTime remindersSent")
    .lean();

  let best = 0;
  for (const lead of leads) {
    const at = meetingAt(lead);
    if (!at) continue;
    const already = new Set((lead.remindersSent || []).map((r) => r.key));
    for (const r of LADDER) {
      // The confirmation has no moment of its own and the two day rungs go by
      // the calendar; the heartbeat picks those up.
      if (r.off == null || r.k === "d2" || r.k === "d1" || already.has(r.k)) continue;
      const when = at - r.off * 3600000;
      if (when > now && (!best || when < best)) best = when;
    }
  }
  return best;
}

/* The in-process clock. Started once per Node process; it keeps running even
   when nobody has the CRM open.

   Two hands. The heartbeat is the safety net — it catches the rungs that are
   about a day rather than a moment, and anything a failed pass left behind.
   The aimed timer is the one that matters to the client: it fires on the rung
   itself, so a mail that says "we start in 45 minutes" goes out 45 minutes
   before, not up to ten minutes after the sentence stopped being true. */
const EVERY = 60 * 1000;
const AIM_WITHIN = 90 * 1000;   // only worth aiming at what the next beat would miss

function aim() {
  nextRungAt()
    .then((ms) => {
      if (!ms) return;
      const wait = ms - Date.now();
      if (wait <= 0 || wait > AIM_WITHIN) return;
      clearTimeout(globalThis.__leadAimTimer);
      // A second of grace: the rung has to have arrived, not be arriving.
      globalThis.__leadAimTimer = setTimeout(() => {
        runLeadAutomation().catch((e) => console.error("lead automation:", e?.message));
      }, wait + 1000);
    })
    .catch(() => {});
}

async function pass() {
  await runLeadAutomation().catch((e) => console.error("lead automation:", e?.message));
  aim();
  // Signals for Meta that could not be delivered the first time.
  await flushTracking();
}

// The clock outlives a code reload — the interval was started by the module
// that was loaded before the edit. Tagging it lets a new beat replace an old
// one instead of the old one quietly winning until someone restarts the server.
const CLOCK = "beat-60s";

export function startLeadAutomation() {
  const live = globalThis.__leadAutomation;
  if (live && live.tag === CLOCK) return;
  if (live) clearInterval(live.timer || live);
  globalThis.__leadAutomation = { tag: CLOCK, timer: setInterval(pass, EVERY) };
  // Give the server a moment to finish booting before the first pass.
  setTimeout(pass, 15000);
}
