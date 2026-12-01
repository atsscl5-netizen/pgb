// "Notify me when it's back" — shoppers leave a phone or email in the chat for a sold-out product.
// Nothing is sent automatically: the team sees the list (product-wise) on the dashboard and contacts them.
import { db } from "./tracking.js";

export async function initRestock() {
  const pool = db(); if (!pool) return;
  await pool.query(`
    create table if not exists pari.restock_requests (
      id bigserial primary key,
      created_at timestamptz not null default now(),
      sid text, handle text not null, title text, url text,
      phone text, email text, page text,
      contacted_at timestamptz
    );
    create index if not exists pari_restock_handle on pari.restock_requests (handle);
  `);
  console.log("[restock] back-in-stock requests are on");
}

// Accepts a 10-digit Indian mobile (with or without +91 / 0) or an email. Returns null if neither.
export function parseContact(raw) {
  const s = String(raw || "").trim().slice(0, 120);
  if (/^[^\s@]+@[^\s@]+\.[a-z]{2,}$/i.test(s)) return { email: s.toLowerCase() };
  let d = s.replace(/[^\d]/g, "");
  if (d.length === 12 && d.startsWith("91")) d = d.slice(2);
  if (d.length === 11 && d.startsWith("0")) d = d.slice(1);
  if (/^[6-9]\d{9}$/.test(d)) return { phone: d };
  return null;
}

export async function addRequest({ sid, handle, title, url, contact, page }) {
  const pool = db(); if (!pool) return { error: "Not available right now." };
  const c = parseContact(contact);
  if (!c) return { error: "Please enter a valid 10-digit mobile number or email." };
  // Same person + same product (not yet contacted) → keep just one.
  const dup = await pool.query(
    `select 1 from pari.restock_requests where handle=$1 and contacted_at is null and (phone=$2 or email=$3) limit 1`,
    [handle, c.phone || null, c.email || null]);
  if (!dup.rowCount) {
    await pool.query(
      `insert into pari.restock_requests (sid, handle, title, url, phone, email, page) values ($1,$2,$3,$4,$5,$6,$7)`,
      [String(sid || "").slice(0, 64), handle, title, url, c.phone || null, c.email || null, String(page || "").slice(0, 300)]);
  }
  return { ok: true, phone: c.phone || null, email: c.email || null };
}

export async function restockList() {
  const pool = db(); if (!pool) return [];
  const r = await pool.query(
    `select id, created_at, handle, title, url, phone, email, page, contacted_at
       from pari.restock_requests order by created_at desc limit 1000`);
  return r.rows;
}

export async function markContacted(id, undo) {
  const pool = db(); if (!pool || !/^\d+$/.test(String(id))) return false;
  await pool.query(`update pari.restock_requests set contacted_at=${undo ? "null" : "now()"} where id=$1`, [Number(id)]);
  return true;
}
