// GET /api/admin/careers/resume?id=<application id> — one applicant's CV.
//
// The website stores CVs on its own disk and refuses to serve them, so this is
// the only way to open one. Both apps run on the same server; WEBSITE_DIR is
// the website's folder there.
import fs from "fs";
import path from "path";
import mongoose from "mongoose";
import dbConnect from "@/utils/dbConnect";
import Application from "@/models/Application";
import { adminGuard } from "@/utils/admin/adminAuthGuard";

const UPLOADS_DIR = path.join(process.env.WEBSITE_DIR || "/root/viralon-new", "public", "uploads");

const TYPES = {
  ".pdf": "application/pdf",
  ".doc": "application/msword",
  ".docx": "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
};

export default async function handler(req, res) {
  if (!adminGuard(req, res)) return;
  if (req.method !== "GET") {
    return res.status(405).json({ success: false, message: "Method not allowed" });
  }

  const { id } = req.query;
  if (typeof id !== "string" || !mongoose.isValidObjectId(id)) {
    return res.status(400).json({ success: false, message: "Invalid application" });
  }

  try {
    await dbConnect();
    const app = await Application.findById(id).select("resumePath").lean();

    // Only the file name is taken from the record, never a folder.
    const name = path.basename(String(app?.resumePath || "").replace(/\\/g, "/"));
    const type = TYPES[path.extname(name).toLowerCase()];
    if (!type) return res.status(404).json({ success: false, message: "No resume on this application" });

    const file = await fs.promises.readFile(path.join(UPLOADS_DIR, name));
    res.setHeader("Content-Type", type);
    res.setHeader("Content-Disposition", `attachment; filename*=UTF-8''${encodeURIComponent(name)}`);
    res.setHeader("Cache-Control", "private, no-store");
    res.setHeader("X-Content-Type-Options", "nosniff");
    return res.status(200).send(file);
  } catch (error) {
    if (error.code === "ENOENT") {
      return res.status(404).json({ success: false, message: "Resume file not found on the server" });
    }
    console.error("resume download failed:", error.message);
    return res.status(500).json({ success: false, message: "Could not open the resume" });
  }
}
