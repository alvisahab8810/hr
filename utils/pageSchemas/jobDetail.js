// utils/pageSchemas/jobDetail.js — /jobs/<role>, the part every role shares.
//
// KEEP IDENTICAL between viralon-new and viralon-payroll: the website renders
// the page from this file and the CRM draws its form from it.
//
// What belongs to one role (salary, tasks, the role question) lives on the job
// post itself, under HR → Job Positions. This file holds only the words and
// photos that read the same whichever role is open. The website uses the `d`
// values below until the page is saved once in the CRM.
import { pageSchema } from "../siteSchema";

export default pageSchema([
  {
    key: "apply",
    n: "Top and form",
    about: "The opening line, the points beside the form, and the reply promise.",
    fields: [
      { k: "lead", n: "Opening line, before the role's own line", t: "area" },
      { k: "salary", n: "Salary box, for roles with no salary filled in (blank hides it)", t: "text" },
      { k: "replyDays", n: "Reply within how many working days (number only, blank hides it)", t: "text" },
      { k: "p1Title", n: "First point — bold", t: "text" },
      { k: "p1Text", n: "First point — rest", t: "text" },
      { k: "p2Title", n: "Middle point — bold (a role's own best thing replaces it)", t: "text" },
      { k: "p2Text", n: "Middle point — rest", t: "text" },
      { k: "p3Title", n: "Last point — bold", t: "text" },
      { k: "p3Text", n: "Last point — rest", t: "text" },
      { k: "whatsapp", n: "WhatsApp number (with country code, digits only)", t: "text" },
    ],
    d: {
      lead: "Work with real brands in India, the UK, the US and Australia.",
      salary: "As per experience",
      replyDays: "",
      p1Title: "Clients in 4 countries.",
      p1Text: "A portfolio that travels.",
      p2Title: "See what your work did.",
      p2Text: "Live client dashboards show the leads.",
      p3Title: "Paid test task.",
      p3Text: "We never ask for free work.",
      whatsapp: "919305451301",
    },
  },
  {
    key: "why",
    n: "Why pick Viralon",
    about: "The white band. The third figure can be changed per role on the job post.",
    fields: [
      { k: "note", n: "Line beside the heading", t: "area" },
      { k: "stats", n: "Figures", t: "list", of: [
        { k: "figure", n: "Figure", t: "text" },
        { k: "label", n: "What it is", t: "text" },
        { k: "text", n: "Line under it", t: "text" },
      ] },
      { k: "cards", n: "Cards", t: "list", of: [
        { k: "title", n: "Title", t: "text" },
        { k: "text", n: "Line", t: "text" },
      ] },
      { k: "summary", n: "Grey box on phones, in place of the cards", t: "html" },
    ],
    d: {
      note: "Three years, one engine, and clients who judge us by leads. That's the job.",
      stats: [
        { figure: "4", label: "countries of clients", text: "India, the UK, the US and Australia." },
        { figure: "6", label: "parts, one engine", text: "Brand, social content, paid ads, website, search and tracking." },
        { figure: "1", label: "role to make your own", text: "Real client work, not practice files." },
      ],
      cards: [
        { title: "Learning budget", text: "Tools and courses paid for." },
        { title: "See what your work did", text: "Live client dashboards show the leads." },
        { title: "One room, fast work", text: "Design and strategy sit next to you." },
      ],
      summary: "<b>Paid test task</b>, <b>learning budget</b> and live dashboards that show what your work did.",
    },
  },
  {
    key: "role",
    n: "The role in 30 seconds",
    about: "The tasks and fit points come from the job post. One shared point is added here.",
    fields: [
      { k: "notFor", n: "\"It's not for you if\" — the point every role shares", t: "text" },
    ],
    d: { notFor: "You want a fully remote role" },
  },
  {
    key: "steps",
    n: "From apply to offer",
    about: "The four steps and the three photos under them.",
    fields: [
      { k: "days", n: "Offer in how many days (number only, blank hides it)", t: "text" },
      { k: "steps", n: "Steps", t: "list", of: [
        { k: "label", n: "Small label, such as BY DAY 3", t: "text" },
        { k: "title", n: "Title", t: "text" },
        { k: "text", n: "Line", t: "text" },
      ] },
      { k: "photoTeam", n: "Photo 1 — Team at work", t: "img" },
      { k: "photoThis", n: "Photo 2 — This team (a role's own team photo replaces it)", t: "img" },
      { k: "photoOffice", n: "Photo 3 — Gomti Nagar office", t: "img" },
    ],
    d: {
      days: "",
      steps: [
        { label: "Step 1", title: "Apply", text: "Takes 60 seconds." },
        { label: "Step 2", title: "Short call", text: "A quick chat about your work." },
        { label: "Step 3", title: "Meet the team", text: "The people you'll work with." },
        { label: "Step 4", title: "Paid task, then offer", text: "A real brief. You're paid for it." },
      ],
      photoTeam: "/assets/img/careers/ex1.webp",
      photoThis: "/assets/img/about/6.jpg",
      photoOffice: "/assets/images/image3.jpg",
    },
  },
  {
    key: "answers",
    n: "Quick answers",
    about: "The questions themselves are under Website → FAQs → Career.",
    fields: [
      { k: "title", n: "Heading", t: "text" },
      { k: "accent", n: "Heading — orange part", t: "text" },
    ],
    d: { title: "Quick", accent: "Answers" },
  },
  {
    key: "closing",
    n: "Orange band",
    about: "The last call to apply. The big line can be changed per role on the job post.",
    fields: [
      { k: "title", n: "Big line, when the role has none of its own", t: "text" },
      { k: "note", n: "Line under it", t: "text" },
      { k: "button", n: "Button", t: "text" },
    ],
    d: {
      title: "Come Build With Us.",
      note: "Nothing works alone.",
      button: "Apply in 60 seconds",
    },
  },
  {
    key: "popup",
    n: "Full job description pop-up",
    about: "The shared parts of the pop-up. Everything else in it is the job post.",
    fields: [
      { k: "cards", n: "Viralon at a glance", t: "list", of: [
        { k: "title", n: "Title", t: "text" },
        { k: "text", n: "Line", t: "area" },
      ] },
      { k: "note", n: "Line beside the buttons", t: "text" },
    ],
    d: {
      cards: [
        { title: "Learning & Growth", text: "Access to continuous market classes, global agency certifications, and targeted mentorship programs." },
        { title: "Creative Freedom", text: "Own your ideas, test unconventional approaches, and push boundaries without red tape." },
        { title: "Team Culture", text: "A collaborative crew of designers, developers, and writers moving toward a unified target." },
      ],
      note: "Takes 60 seconds. No cover letter.",
    },
  },
]);
