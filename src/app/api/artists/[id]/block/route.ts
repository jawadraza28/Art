import { auth } from "@/lib/auth";
import { getDatabase } from "@/lib/mongodb";
import { ObjectId } from "mongodb";

async function getTargetArtist(id: string) {
  if (!ObjectId.isValid(id)) return null;
  const db = await getDatabase();
  const artist = await db.collection<{ googleId: string }>("users").findOne({
    _id: new ObjectId(id),
  });
  return artist ? { db, artist } : null;
}

export async function POST(
  _request: Request,
  context: { params: Promise<{ id: string }> },
) {
  const session = await auth();
  if (!session?.user?.id) {
    return Response.json({ error: "Sign in to block artists." }, { status: 401 });
  }
  const { id } = await context.params;

  try {
    const target = await getTargetArtist(id);
    if (!target) {
      return Response.json({ error: "Artist profile not found." }, { status: 404 });
    }
    if (target.artist.googleId === session.user.id) {
      return Response.json({ error: "You cannot block your own profile." }, { status: 400 });
    }
    const blocks = target.db.collection<{
      _id: string;
      blockerId: string;
      blockedId: string;
      createdAt: Date;
    }>("blocks");
    await blocks.updateOne(
      { _id: `${session.user.id}:${target.artist.googleId}` },
      {
        $setOnInsert: {
          blockerId: session.user.id,
          blockedId: target.artist.googleId,
          createdAt: new Date(),
        },
      },
      { upsert: true },
    );
    const users = target.db.collection<{
      googleId: string;
      followerIds?: string[];
    }>("users");
    await Promise.all([
      users.updateOne(
        { googleId: session.user.id },
        { $pull: { followerIds: target.artist.googleId } },
      ),
      users.updateOne(
        { googleId: target.artist.googleId },
        { $pull: { followerIds: session.user.id } },
      ),
    ]);
    return Response.json({ blocked: true });
  } catch (error) {
    console.error("POST /api/artists/[id]/block failed", error);
    return Response.json({ error: "Could not block this artist." }, { status: 503 });
  }
}

export async function DELETE(
  _request: Request,
  context: { params: Promise<{ id: string }> },
) {
  const session = await auth();
  if (!session?.user?.id) {
    return Response.json({ error: "Sign in to unblock artists." }, { status: 401 });
  }
  const { id } = await context.params;
  if (!ObjectId.isValid(id)) {
    return Response.json({ error: "Artist profile not found." }, { status: 404 });
  }

  try {
    const db = await getDatabase();
    const artist = await db.collection<{ googleId: string }>("users").findOne({
      _id: new ObjectId(id),
    });
    if (!artist) {
      return Response.json({ error: "Artist profile not found." }, { status: 404 });
    }
    await db.collection("blocks").deleteOne({
      blockerId: session.user.id,
      blockedId: artist.googleId,
    });
    return Response.json({ blocked: false });
  } catch (error) {
    console.error("DELETE /api/artists/[id]/block failed", error);
    return Response.json({ error: "Could not unblock this artist." }, { status: 503 });
  }
}
