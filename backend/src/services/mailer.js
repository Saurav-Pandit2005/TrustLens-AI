import nodemailer from "nodemailer";
import { env } from "../config/env.js";

let transport = null;
const getTransport = () => {
  if (!transport) {
    transport = nodemailer.createTransport({
      host: env.smtp.host,
      port: env.smtp.port,
      secure: env.smtp.secure,
      auth: env.smtp.user ? { user: env.smtp.user, pass: env.smtp.pass } : undefined,
    });
  }
  return transport;
};

/** "smtp" when real delivery is configured, otherwise "console" (printed in the backend terminal). */
export const mailMode = () => (env.mailConfigured ? "smtp" : "console");

const escapeHtml = (s) =>
  String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);

/** Minimal, client-safe HTML wrapper so every mail looks consistent. */
export function renderMail({ heading, lines = [], cta, footer }) {
  const body = lines.map((l) => `<p style="margin:0 0 12px;color:#334155;font-size:14px;line-height:1.6">${escapeHtml(l)}</p>`).join("");
  const button = cta
    ? `<p style="margin:20px 0"><a href="${escapeHtml(cta.url)}" style="background:#65a30d;color:#fff;text-decoration:none;padding:11px 20px;border-radius:6px;font-weight:600;font-size:14px;display:inline-block">${escapeHtml(cta.label)}</a></p>
       <p style="margin:0 0 12px;color:#64748b;font-size:12px;word-break:break-all">Or paste this link into your browser:<br>${escapeHtml(cta.url)}</p>`
    : "";
  return `<div style="font-family:Segoe UI,Arial,sans-serif;max-width:520px;margin:0 auto;padding:24px;border:1px solid #e2e8f0;border-radius:10px">
    <p style="margin:0 0 4px;font-size:12px;letter-spacing:.12em;color:#65a30d;font-weight:700">TRUSTLENS AI</p>
    <h2 style="margin:0 0 16px;color:#0f172a;font-size:20px">${escapeHtml(heading)}</h2>
    ${body}${button}
    <p style="margin:20px 0 0;color:#94a3b8;font-size:11px">${escapeHtml(footer || "If this wasn't you, you can ignore this message.")}</p>
  </div>`;
}

/**
 * Send an email. Never throws: callers use the result to decide what to tell the user.
 * @returns {Promise<{ok:boolean, mode:"smtp"|"console", error?:string}>}
 */
export async function sendMail({ to, subject, text, html }) {
  if (!env.mailConfigured) {
    console.log(`\n[mail:console] ──────────────────────────────\n  To:      ${to}\n  Subject: ${subject}\n${text.split("\n").map((l) => `  ${l}`).join("\n")}\n  ──────────────────────────────────────────\n`);
    return { ok: true, mode: "console" };
  }
  try {
    await getTransport().sendMail({ from: env.smtp.from, to, subject, text, html });
    return { ok: true, mode: "smtp" };
  } catch (err) {
    console.error(`[mail] failed to send "${subject}" to ${to}: ${err.message}`);
    return { ok: false, mode: "smtp", error: err.message };
  }
}
