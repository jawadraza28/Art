import { auth } from "@/lib/auth";
import { isAdminEmail } from "@/lib/admin";
import {
  isConfiguredCloudinaryImageUrl,
  isValidWebsiteUrl,
  normalizeArtistHandle,
} from "@/lib/content-validation";
import { getDatabase } from "@/lib/mongodb";
import { ObjectId } from "mongodb";

type ArtistProfile = {
  _id: ObjectId;
  googleId: string;
  name: string;
  email: string;
  image?: string;
  googleImage?: string;
  handle: string;
  headline?: string;
  pronouns?: string;
  bio?: string;
  location?: string;
  website?: string;
  skills?: string[];
  availableForWork?: boolean;
  followerIds?: string[];
  welcomePending?: boolean;
};

function presentProfile(
  profile: ArtistProfile,
  isNewUser = false,
  isAdmin = false,
) {
  return {
    id: profile._id.toString(),
    name: profile.name,
    handle: profile.handle,
    email: profile.email,
    avatar: profile.image ?? "",
    googleAvatar: profile.googleImage ?? profile.image ?? "",
    bio: profile.bio ?? "",
    location: profile.location ?? "",
    website: profile.website ?? "",
    headline: profile.headline ?? "",
    pronouns: profile.pronouns ?? "",
    skills: profile.skills ?? [],
    availableForWork: Boolean(profile.availableForWork),
    followerCount: profile.followerIds?.length ?? 0,
    isNewUser,
    isAdmin,
  };
}

export async function GET() {
  const session = await auth();
  if (!session?.user?.id) {
    return Response.json({ error: "Sign in to view your artist profile." }, { status: 401 });
  }

  try {
    const users = (await getDatabase()).collection<ArtistProfile>("users");
    const firstVisit = await users.findOneAndUpdate(
      { googleId: session.user.id, welcomePending: true },
      { $set: { welcomePending: false } },
      { returnDocument: "before" },
    );
    const profile =
      firstVisit ?? (await users.findOne({ googleId: session.user.id }));
    if (!profile) {
      return Response.json({ error: "Artist profile not found." }, { status: 404 });
    }
    return Response.json(
      presentProfile(
        profile,
        firstVisit?.welcomePending === true,
        isAdminEmail(session.user.email),
      ),
    );
  } catch (error) {
    console.error("GET /api/profile failed", error);
    return Response.json({ error: "Could not load your profile." }, { status: 503 });
  }
}

export async function PATCH(request: Request) {
  const session = await auth();
  if (!session?.user?.id) {
    return Response.json({ error: "Sign in to edit your artist profile." }, { status: 401 });
  }

  let input: Record<string, unknown>;
  try {
    input = (await request.json()) as Record<string, unknown>;
  } catch {
    return Response.json({ error: "Request body must be valid JSON." }, { status: 400 });
  }

  const name = typeof input.name === "string" ? input.name.trim() : undefined;
  const headline = typeof input.headline === "string" ? input.headline.trim() : "";
  const pronouns = typeof input.pronouns === "string" ? input.pronouns.trim() : "";
  const bio = typeof input.bio === "string" ? input.bio.trim() : "";
  const location = typeof input.location === "string" ? input.location.trim() : "";
  const website = typeof input.website === "string" ? input.website.trim() : "";
  const handle = normalizeArtistHandle(input.handle);
  const skills = Array.isArray(input.skills)
    ? input.skills
        .filter((skill): skill is string => typeof skill === "string")
        .map((skill) => skill.trim().slice(0, 40))
        .filter(Boolean)
        .slice(0, 10)
    : [];
  const availableForWork = input.availableForWork === true;

  if (!handle) {
    return Response.json(
      { error: "Your handle must be 3–24 letters, numbers, underscores, or hyphens." },
      { status: 400 },
    );
  }
  if (name !== undefined && (name.length < 2 || name.length > 60)) {
    return Response.json({ error: "Display name must contain 2–60 characters." }, { status: 400 });
  }
  if (
    headline.length > 100 ||
    pronouns.length > 40 ||
    bio.length > 280 ||
    location.length > 80 ||
    website.length > 200
  ) {
    return Response.json(
      { error: "Headline, pronouns, bio, location, or website exceeds its character limit." },
      { status: 400 },
    );
  }
  if (!isValidWebsiteUrl(website)) {
    return Response.json({ error: "Website must be a valid http or https URL." }, { status: 400 });
  }

  try {
    const db = await getDatabase();
    const users = db.collection<ArtistProfile>("users");
    const currentProfile = await users.findOne({ googleId: session.user.id });
    if (!currentProfile) {
      return Response.json({ error: "Artist profile not found." }, { status: 404 });
    }

    if (input.avatar !== undefined && typeof input.avatar !== "string") {
      return Response.json({ error: "Profile image must be a valid image URL." }, { status: 400 });
    }
    const avatar =
      typeof input.avatar === "string"
        ? input.avatar.trim()
        : currentProfile.image ?? "";
    if (avatar.length > 2048) {
      return Response.json({ error: "Profile image URL is too long." }, { status: 400 });
    }
    const isGoogleImage =
      avatar === (currentProfile.googleImage ?? currentProfile.image ?? "");
    if (
      !isGoogleImage &&
      !isConfiguredCloudinaryImageUrl(avatar, process.env.CLOUDINARY_CLOUD_NAME)
    ) {
      return Response.json(
        { error: "Upload a profile image to the configured Cloudinary account or use your Google photo." },
        { status: 400 },
      );
    }

    const nextName = name ?? currentProfile.name;
    const result = await users.updateOne(
      { googleId: session.user.id },
      {
        $set: {
          name: nextName,
          handle,
          headline,
          pronouns,
          bio,
          location,
          website,
          skills,
          availableForWork,
          image: avatar,
          updatedAt: new Date(),
        },
      },
    );
    if (!result.matchedCount) {
      return Response.json({ error: "Artist profile not found." }, { status: 404 });
    }
    const profile = await users.findOne({ googleId: session.user.id });
    if (!profile) throw new Error("Profile was updated but could not be loaded.");

    const publicIdentityChanged =
      currentProfile.name !== nextName ||
      currentProfile.handle !== handle ||
      (currentProfile.image ?? "") !== avatar;
    if (publicIdentityChanged) {
      await Promise.all([
        db.collection("posts").updateMany(
          { userId: session.user.id },
          {
            $set: {
              userName: nextName,
              userHandle: handle,
              userImage: avatar,
            },
          },
        ),
        db.collection("comments").updateMany(
          { userId: session.user.id },
          {
            $set: {
              userName: nextName,
              userHandle: handle,
              userImage: avatar,
            },
          },
        ),
        db.collection("messages").updateMany(
          { senderId: session.user.id },
          {
            $set: {
              senderName: nextName,
              senderHandle: handle,
              senderImage: avatar,
            },
          },
        ),
      ]);
    }
    return Response.json(
      presentProfile(profile, false, isAdminEmail(session.user.email)),
    );
  } catch (error) {
    if (
      error &&
      typeof error === "object" &&
      "code" in error &&
      error.code === 11000
    ) {
      return Response.json({ error: "That artist handle is already taken." }, { status: 409 });
    }
    console.error("PATCH /api/profile failed", error);
    return Response.json({ error: "Could not update your profile." }, { status: 503 });
  }
}
