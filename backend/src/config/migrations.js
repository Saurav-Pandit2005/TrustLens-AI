import { User } from "../models/User.js";
import { Transaction } from "../models/Transaction.js";

/** Idempotent one-time upgrades for databases created by older versions of the app. */
export async function runMigrations() {
  // Two-factor used to default to ON without doing anything. Now it is a real OTP step,
  // so legacy accounts are reset to OFF once (they can turn it on again from Profile).
  const tf = await User.updateMany(
    { twofa_migrated: { $exists: false } },
    { $set: { "settings.two_factor": false, twofa_migrated: true } }
  );

  // Transactions gain `occurred_at` (the form's date/time). Backfill from the analysis time.
  const oc = await Transaction.updateMany({ occurred_at: { $exists: false } }, [
    { $set: { occurred_at: "$created_at" } },
  ]);

  if (tf.modifiedCount || oc.modifiedCount) {
    console.log(`[migrate] two_factor reset: ${tf.modifiedCount} user(s), occurred_at backfilled: ${oc.modifiedCount} transaction(s)`);
  }
}
