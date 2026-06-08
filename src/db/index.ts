import { drizzle } from "drizzle-orm/postgres-js";
import postgres from "postgres";
import * as schema from "./schema";
import fs from "fs";
import path from "path";

// Učitaj .env.local prije evaluacije connectionString-a (sprečava import hoisting bypass)
try {
  const envPath = path.resolve(process.cwd(), ".env.local");
  if (fs.existsSync(envPath)) {
    const envFile = fs.readFileSync(envPath, "utf-8");
    for (const line of envFile.split("\n")) {
      const match = line.match(/^\s*([\w.-]+)\s*=\s*(.*)?\s*$/);
      if (match) {
        const key = match[1];
        let value = match[2] || "";
        value = value.trim();
        if (value.startsWith('"') && value.endsWith('"')) {
          value = value.substring(1, value.length - 1);
        } else if (value.startsWith("'") && value.endsWith("'")) {
          value = value.substring(1, value.length - 1);
        }
        process.env[key] = value.trim();
      }
    }
  }
} catch (e) {
  console.warn("Neuspjelo učitavanje .env.local:", e);
}

const connectionString = process.env.DATABASE_URL || "postgresql://postgres:postgres@localhost:5432/turnus_db";

// Next.js hot-reloads support during development to prevent connection exhaustion
const client = postgres(connectionString, { 
  max: 1,
  ssl: connectionString.includes("sslmode=") ? "require" : undefined
});
export const db = drizzle(client, { schema });
export type DbType = typeof db;
