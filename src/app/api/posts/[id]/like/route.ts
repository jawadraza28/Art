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
    return Response.json({ error: "Sign in to like artwork." }, { status: 401 });
  }

  const { id } = await context.params;
  if (!ObjectId.isValid(id)) {
    return Response.json({ error: "This artwork could not be found." }, { status: 404 });
  }

  try {
    const db = await getDatabase();
    const posts = db.collection<{
      likedBy?: string[];
      likes?: number;
      userId?: string;
    }>("posts");
    const postId = new ObjectId(id);
    const post = await posts.findOne({ _id: postId }, { projection: { userId: 1 } });
    if (!post) {
      return Response.json({ error: "This artwork could not be found." }, { status: 404 });
    }
    if (post.userId && await usersBlockEachOther(db, session.user.id, post.userId)) {
      return Response.json({ error: "You cannot react to this artwork." }, { status: 403 });
    }
    const liked = await posts.updateOne(
      { _id: postId, likedBy: { $ne: session.user.id } },
      {
        $addToSet: { likedBy: session.user.id },
        $inc: { likes: 1 },
      },
    );
    if (liked.matchedCount) {
      if (post?.userId) {
        await createActivityNotification(db, {
          type: "like",
          recipientId: post.userId,
          actorId: session.user.id,
          subjectId: id,
          postId: id,
        });
      }
      return Response.json({ liked: true });
    }

    const unliked = await posts.updateOne(
      { _id: postId, likedBy: session.user.id },
      {
        $pull: { likedBy: session.user.id },
        $inc: { likes: -1 },
      },
    );
    if (unliked.matchedCount) return Response.json({ liked: false });

    const postExists = await posts.findOne({ _id: postId }, { projection: { _id: 1 } });
    if (!postExists) {
      return Response.json({ error: "This artwork could not be found." }, { status: 404 });
    }
    return Response.json({ liked: false });
  } catch (error) {
    console.error("POST /api/posts/[id]/like failed", error);
    return Response.json({ error: "Could not update this reaction." }, { status: 503 });
  }
}
