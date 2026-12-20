import { auth } from "@/lib/auth";
import { v2 as cloudinary } from "cloudinary";

export async function POST(request: Request) {
  const session = await auth();
  if (!session?.user?.id) {
    return Response.json({ error: "Sign in with Google before uploading artwork." }, { status: 401 });
  }

  let purpose: "artwork" | "profile" = "artwork";
  const body = await request.text();
  if (body.trim()) {
    let input: unknown;
    try {
      input = JSON.parse(body);
    } catch {
      return Response.json({ error: "Request body must be valid JSON." }, { status: 400 });
    }
    if (
      !input ||
      typeof input !== "object" ||
      !("purpose" in input) ||
      (input.purpose !== "artwork" && input.purpose !== "profile")
    ) {
      return Response.json({ error: "Choose a supported image upload purpose." }, { status: 400 });
    }
    purpose = input.purpose;
  }

  const cloudName = process.env.CLOUDINARY_CLOUD_NAME;
  const apiKey = process.env.CLOUDINARY_API_KEY;
  const apiSecret = process.env.CLOUDINARY_API_SECRET;
  const uploadPreset = process.env.CLOUDINARY_UPLOAD_PRESET;
  if (!cloudName || !apiKey || !apiSecret || !uploadPreset) {
    return Response.json(
      {
        error:
          "Cloudinary is not fully configured. Add its credentials and signed upload preset to .env.local.",
      },
      { status: 503 },
    );
  }

  cloudinary.config({ cloud_name: cloudName, api_key: apiKey, api_secret: apiSecret });
  const timestamp = Math.floor(Date.now() / 1000);
  const folder = purpose === "profile" ? "atelier/profiles" : "atelier/artworks";
  const signature = cloudinary.utils.api_sign_request(
    { folder, timestamp, upload_preset: uploadPreset },
    apiSecret,
  );
  return Response.json({
    cloudName,
    apiKey,
    timestamp,
    signature,
    folder,
    uploadPreset,
  });
}
