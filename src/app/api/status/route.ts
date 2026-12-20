import { connection } from "next/server";
import { getDatabase } from "@/lib/mongodb";

export async function GET() {
  await connection();

  const databaseConfigured = Boolean(process.env.MONGODB_URI);
  let database = false;
  if (databaseConfigured) {
    try {
      await (await getDatabase()).command({ ping: 1 });
      database = true;
    } catch (error) {
      console.error(
        "GET /api/status could not verify MongoDB connectivity",
        error instanceof Error ? error.name : "UnknownError",
      );
    }
  }

  const googleAuth = Boolean(
    database &&
      process.env.AUTH_GOOGLE_ID &&
      process.env.AUTH_GOOGLE_SECRET &&
      process.env.AUTH_SECRET &&
      (process.env.AUTH_URL ||
        process.env.AUTH_TRUST_HOST ||
        process.env.VERCEL ||
        process.env.CF_PAGES ||
        process.env.NODE_ENV !== "production"),
  );
  const cloudinary = Boolean(
    process.env.CLOUDINARY_CLOUD_NAME &&
      process.env.CLOUDINARY_API_KEY &&
      process.env.CLOUDINARY_API_SECRET &&
      process.env.CLOUDINARY_UPLOAD_PRESET,
  );

  return Response.json({ database, databaseConfigured, googleAuth, cloudinary });
}
