import "dotenv/config";
import mongoose from "mongoose";
if (!process.env.MONGODB_URI?.trim()) {
  console.error("Set MONGODB_URI in the root .env before checking MongoDB.");
  process.exitCode = 1;
} else {
  try {
    await mongoose.connect(process.env.MONGODB_URI, {
      serverSelectionTimeoutMS: 7000,
      autoIndex: false,
      autoCreate: false,
    });
    await mongoose.connection.db.command({ ping: 1 });
    console.log(
      "MongoDB ping succeeded. This check does not test write access.",
    );
  } catch {
    console.error(
      "Connection failed. Check the URI, credentials and database network access.",
    );
    process.exitCode = 1;
  } finally {
    await mongoose.disconnect();
  }
}
