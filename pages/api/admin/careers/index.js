// pages/api/admin/careers/index.js — career applications submitted on the
// website's careers page (viralon-new writes them into the shared Mongo
// "applications" collection via its /api/careers/apply).
//
// Resume files live on the WEBSITE's disk (viralon-new /public/uploads), and the
// website no longer serves them to anyone. Each stored path is therefore
// rewritten to ./resume.js, which reads the file behind this admin login.
import dbConnect from "@/utils/dbConnect";
import Application from "@/models/Application";
import { adminGuard } from "@/utils/admin/adminAuthGuard";

function resumeLink(a) {
  const p = a.resumePath;
  if (typeof p !== "string" || !p) return p;
  // A link to somewhere else (Drive, a portfolio) stays as it is.
  if (/^https?:\/\//i.test(p) && !p.includes("/uploads/")) return p;
  return `/api/admin/careers/resume?id=${a._id}`;
}

export default async function handler(req, res) {
  if (!adminGuard(req, res)) return;
  await dbConnect();

  if (req.method !== "GET") {
    return res.status(405).json({ success: false, message: "Method not allowed" });
  }

  try {
    const applications = await Application.find().sort({ createdAt: -1 }).lean();
    const data = applications.map(a => ({
      ...a,
      id: a._id,
      resumePath: resumeLink(a),
    }));
    return res.status(200).json({ success: true, data });
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message });
  }
}
