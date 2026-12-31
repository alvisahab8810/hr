// utils/revalidateCaseStudy.js — tell the website a case study changed.
//
// The website serves saved copies of its pages and refreshes them about once a
// minute. This asks it to rebuild the affected ones immediately. Needs
// NEWSLETTER_SECRET to be the same in both .env files, and WEBSITE_ORIGIN to be
// the live site. Received by viralon-new/pages/api/revalidate/case-study.js.
//
// Never throws: the save has already succeeded by the time this runs, and the
// website catches up by itself if the call fails. Returns whether it worked.
import crypto from "crypto";

const MESSAGE = "revalidate:case-study";

export async function revalidateCaseStudy(...slugs) {
  try {
    const secret = process.env.NEWSLETTER_SECRET;
    if (!secret) throw new Error("NEWSLETTER_SECRET is not set");

    const origin = (process.env.WEBSITE_ORIGIN || "https://viralon.in").replace(/\/+$/, "");
    const res = await fetch(`${origin}/api/revalidate/case-study`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-revalidate-token": crypto
          .createHmac("sha256", secret)
          .update(MESSAGE)
          .digest("hex"),
      },
      body: JSON.stringify({ slugs: [...new Set(slugs.filter(Boolean))] }),
      signal: AbortSignal.timeout(10000),
    });
    if (!res.ok) throw new Error(`website answered ${res.status}`);
    return true;
  } catch (error) {
    console.error("[case-study] website not refreshed:", error.message);
    return false;
  }
}
