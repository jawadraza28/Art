import { auth } from "@/lib/auth";
import { getBlockedUserIds } from "@/lib/blocking";
import { getDatabase } from "@/lib/mongodb";

function escapeRegex(value: string) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

export async function GET(request: Request) {
  const params = new URL(request.url).searchParams;
  const query = params.get("q")?.trim().replace(/^#+/, "").slice(0, 80);

  if (!process.env.MONGODB_URI) {
    return Response.json(
      { error: "MongoDB is not configured. Add MONGODB_URI to .env.local." },
      { status: 503 },
    );
  }

  try {
    const [session, db] = await Promise.all([auth(), getDatabase()]);
    const blockedUserIds = session?.user?.id
      ? await getBlockedUserIds(db, session.user.id)
      : [];
    const excludedUserIds = [
      ...blockedUserIds,
      ...(session?.user?.id ? [session.user.id] : []),
    ];
    const searchTerms = query
      ? [
          ...new Set([
            query,
            query.replace(/\s+/g, "-"),
            query.replace(/-/g, " "),
          ]),
        ]
      : [];
    const filter = searchTerms.length
      ? {
          $or: searchTerms.flatMap((term) => {
            const pattern = { $regex: escapeRegex(term), $options: "i" };
            return [
              { name: pattern },
              { handle: pattern },
              { bio: pattern },
              { location: pattern },
              { skills: pattern },
            ];
          }),
        }
      : {};
    const users = await db
      .collection<{
        _id: import("mongodb").ObjectId;
        googleId: string;
        name: string;
        handle: string;
        image?: string;
        headline?: string;
        pronouns?: string;
        website?: string;
        bio?: string;
        location?: string;
        skills?: string[];
        availableForWork?: boolean;
        followerIds?: string[];
        email?: string;
        createdAt?: Date;
        updatedAt?: Date;
      }>("users")
      .find({
        ...filter,
        ...(excludedUserIds.length ? { googleId: { $nin: excludedUserIds } } : {}),
      })
      .sort({ createdAt: 1, _id: 1 })
      .limit(200)
      .toArray();
    const seenEmails = new Set(
      session?.user?.email ? [session.user.email.trim().toLowerCase()] : [],
    );
    const uniqueUsers = users.filter((artist) => {
      const email = artist.email?.trim().toLowerCase();
      if (!email) return true;
      if (seenEmails.has(email)) return false;
      seenEmails.add(email);
      return true;
    });
    uniqueUsers.sort(
      (left, right) =>
        (right.updatedAt?.getTime() ?? 0) - (left.updatedAt?.getTime() ?? 0),
    );
    return Response.json(
      uniqueUsers.slice(0, 40).map((artist) => ({
        id: artist._id.toString(),
        name: artist.name,
        handle: `@${artist.handle}`,
        role: artist.headline || artist.skills?.[0] || "Artist",
        headline: artist.headline ?? "",
        pronouns: artist.pronouns ?? "",
        avatar: artist.image ?? "",
        bio: artist.bio ?? "",
        location: artist.location ?? "",
        website: artist.website ?? "",
        skills: artist.skills ?? [],
        availableForWork: Boolean(artist.availableForWork),
        followerCount: artist.followerIds?.length ?? 0,
        following: Boolean(
          session?.user?.id && artist.followerIds?.includes(session.user.id),
        ),
      })),
    );
  } catch (error) {
    console.error("GET /api/artists failed", error);
    return Response.json({ error: "Could not load artist profiles." }, { status: 503 });
  }
}
