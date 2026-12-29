const fs = require("node:fs");
const path = require("node:path");

const config = {
  url: process.env.SUPABASE_URL || "",
  publishableKey: process.env.SUPABASE_PUBLISHABLE_KEY || ""
};

if (config.url && !/^https:\/\/[a-z0-9-]+\.supabase\.co$/.test(config.url)) {
  throw new Error("SUPABASE_URL must be an HTTPS Supabase project URL.");
}

if (config.publishableKey && !config.publishableKey.startsWith("sb_publishable_")) {
  throw new Error("Use the Supabase publishable key, not a secret or service-role key.");
}

const contents = `window.MAISON_BELLE_SUPABASE_CONFIG = Object.freeze(${JSON.stringify(config)});\n`;
fs.writeFileSync(path.join(__dirname, "..", "supabase-config.js"), contents, { mode: 0o644 });
console.log("Generated supabase-config.js from public build-time environment values.");
