import { auth } from "@/lib/auth";
import { usersBlockEachOther } from "@/lib/blocking";
import { getDatabase } from "@/lib/mongodb";
import { createActivityNotification } from "@/lib/notifications";
import { ObjectId } from "mongodb";

export async function POST(
  _request: Request,
  context: { params: Promise<{ id: string }> },
) {
  const session = await auth();
  if (!session?.user?.id) {
    return Response.json({ error: "Sign in to follow artists." }, { status: 401 });
  }

  const { id } = await context.params;
  if (!ObjectId.isValid(id)) {
    return Response.json({ error: "Artist profile not found." }, { status: 404 });
  }

  try {
    const db = await getDatabase();
    const users = db.collection<{
      googleId: string;
      followerIds?: string[];
    }>("users");
    const artistId = new ObjectId(id);
    const target = await users.findOne({ _id: artistId });
    if (!target) {
      return Response.json({ error: "Artist profile not found." }, { status: 404 });
    }
    if (target.googleId === session.user.id) {
      return Response.json({ error: "You cannot follow your own profile." }, { status: 400 });
    }
    if (await usersBlockEachOther(db, session.user.id, target.googleId)) {
      return Response.json({ error: "You cannot follow this artist." }, { status: 403 });
    }

    const followed = await users.updateOne(
      { _id: artistId, followerIds: { $ne: session.user.id } },
      { $addToSet: { followerIds: session.user.id } },
    );
    if (followed.matchedCount) {
      await createActivityNotification(db, {
        type: "follow",
        recipientId: target.googleId,
        actorId: session.user.id,
        subjectId: id,
      });
      return Response.json({ following: true });
    }

    const unfollowed = await users.updateOne(
      { _id: artistId, followerIds: session.user.id },
      { $pull: { followerIds: session.user.id } },
    );
    if (unfollowed.matchedCount) return Response.json({ following: false });

    const current = await users.findOne(
      { _id: artistId },
      { projection: { followerIds: 1 } },
    );
    return Response.json({
      following: current?.followerIds?.includes(session.user.id) ?? false,
    });
  } catch (error) {
    console.error("POST /api/artists/[id]/follow failed", error);
    return Response.json({ error: "Could not update this follow." }, { status: 503 });
  }
}
