import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { readdir, readFile } from "node:fs/promises";
import path from "node:path";

import { Client } from "pg";

const databaseUrl = process.env.DATABASE_URL;
if (!databaseUrl) {
  throw new Error("DATABASE_URL is required");
}

const migrationsDirectory = path.resolve("src/db/migrations");
const migrationFiles = (await readdir(migrationsDirectory))
  .filter((file) => /^\d{4}_.+\.sql$/.test(file))
  .sort();

const client = new Client({
  connectionString: databaseUrl,
  ssl: process.env.DATABASE_SSL === "disable" ? false : undefined,
});

// Exercise the upgrade with real pre-0028 data, not just an empty database.
async function applyAndVerifySocialEmailMigration(sql) {
  const [paused, optedOut, optedOutWithoutSocial, missing] = Array.from(
    { length: 4 },
    () => randomUUID(),
  );
  const ids = [paused, optedOut, optedOutWithoutSocial, missing];
  await client.query("BEGIN");
  try {
    for (const id of ids) {
      await client.query("INSERT INTO users (id, email) VALUES ($1, $2)", [
        id,
        `migration-${id}@example.com`,
      ]);
    }
    await client.query(
      `INSERT INTO reminder_preferences
        (user_id, enabled, email_enabled, reminder_time)
        VALUES ($1, false, true, '08:15:00'),
               ($2, true, false, '09:30:00'),
               ($3, false, false, '10:45:00')`,
      [paused, optedOut, optedOutWithoutSocial],
    );
    await client.query(
      `INSERT INTO social_preferences (user_id, share_milestones)
        VALUES ($1, false), ($2, false)`,
      [paused, optedOut],
    );

    await client.query(sql);

    const { rows } = await client.query(
      `SELECT u.id, r.enabled, r.email_enabled, r.reminder_time::text,
              s.friend_invite_email, s.streak_buddy_email, s.nudge_email,
              s.share_milestones
       FROM users u
       LEFT JOIN reminder_preferences r ON r.user_id = u.id
       LEFT JOIN social_preferences s ON s.user_id = u.id
       WHERE u.id = ANY($1::uuid[])`,
      [ids],
    );
    const byId = new Map(rows.map((row) => [row.id, row]));
    for (const [id, enabled, email, time, social, milestones] of [
      [paused, false, true, "08:15:00", true, false],
      [optedOut, true, false, "09:30:00", false, false],
      [optedOutWithoutSocial, false, false, "10:45:00", false, true],
      [missing, true, true, "19:00:00", null, null],
    ]) {
      assert.deepEqual(
        byId.get(id),
        {
          id,
          enabled,
          email_enabled: email,
          reminder_time: time,
          friend_invite_email: social,
          streak_buddy_email: social,
          nudge_email: social,
          share_milestones: milestones,
        },
        `Notification preference migration changed fixture ${id}`,
      );
    }
    await client.query("DELETE FROM users WHERE id = ANY($1::uuid[])", [ids]);
    await client.query("COMMIT");
    console.log("Notification preference migration regression checks passed");
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  }
}

await client.connect();

try {
  for (const file of migrationFiles) {
    const sql = await readFile(path.join(migrationsDirectory, file), "utf8");
    console.log(`Applying ${file}`);
    if (file === "0028_independent_social_email_preferences.sql") {
      await applyAndVerifySocialEmailMigration(sql);
    } else {
      await client.query(sql);
    }
  }
} finally {
  await client.end();
}
