import { readFile } from "node:fs/promises";
import { getStore } from "@netlify/blobs";

const siteID = process.env.NETLIFY_SITE_ID;
const token = process.env.NETLIFY_AUTH_TOKEN;
if (!siteID || !token) {
  console.error("Set NETLIFY_SITE_ID and NETLIFY_AUTH_TOKEN in your local shell before seeding.");
  process.exit(1);
}

const records = JSON.parse(await readFile(new URL("../private/records.json", import.meta.url), "utf8"));
if (!Array.isArray(records) || records.length !== 7467) {
  throw new Error(`Expected 7,467 records; found ${Array.isArray(records) ? records.length : "invalid data"}.`);
}

const store = getStore("vatrate-private-data", { siteID, token });
await store.setJSON("records-v1", records);
console.log(`Seeded ${records.length.toLocaleString()} records into the private Netlify Blobs store.`);
