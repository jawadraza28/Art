import { auth } from "@/lib/auth";
import { getDatabase } from "@/lib/mongodb";

type BlockDocument = {
  blockerId: string;
  blockedId: string;
};

type ArtistDocument = {
  _id: import("mongodb").ObjectId;
  googleId: string;
  name: string;
  handle: string;
  image?: string;
};

export async function GET() {
  const session = await auth();
  if (!session?.user?.id) {
    return Response.json({ error: "Sign in to manage blocked artists." }, { status: 401 });
  }

  try {
    const db = await getDatabase();
    const blocks = await db
      .collection<BlockDocument>("blocks")
      .find({ blockerId: session.user.id })
      .toArray();
    const blockedIds = blocks.map((block) => block.blockedId);
    const artists = blockedIds.length
      ? await db
          .collection<ArtistDocument>("users")
          .find({ googleId: { $in: blockedIds } })
          .toArray()
      : [];
    return Response.json(
      artists.map((artist) => ({
        id: artist._id.toString(),
        name: artist.name,
        handle: `@${artist.handle}`,
        avatar: artist.image ?? "",
      })),
    );
  } catch (error) {
    console.error("GET /api/blocks failed", error);
    return Response.json({ error: "Could not load blocked artists." }, { status: 503 });
  }
}
