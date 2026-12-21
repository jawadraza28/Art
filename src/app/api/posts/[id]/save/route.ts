import { auth } from "@/lib/auth";
import { usersBlockEachOther } from "@/lib/blocking";
import { getDatabase } from "@/lib/mongodb";
import { ObjectId } from "mongodb";

export async function POST(
  _request: Request,
  context: { params: Promise<{ id: string }> },
) {
  const session = await auth();
  if (!session?.user?.id) {
    return Response.json({ error: "Sign in to save artwork." }, { status: 401 });
  }

  const { id } = await context.params;
  if (!ObjectId.isValid(id)) {
    return Response.json({ error: "Artwork not found." }, { status: 404 });
  }

  try {
    const db = await getDatabase();
    const post = await db.collection("posts").findOne({ _id: new ObjectId(id) });
    if (!post) return Response.json({ error: "Artwork not found." }, { status: 404 });
    if (
      typeof post.userId === "string" &&
      await usersBlockEachOther(db, session.user.id, post.userId)
    ) {
      return Response.json({ error: "Artwork not found." }, { status: 404 });
    }

    const savedPosts = db.collection("saved_posts");
    await savedPosts.createIndex({ userId: 1, postId: 1 }, { unique: true });
    try {
      const result = await savedPosts.updateOne(
        { userId: session.user.id, postId: id },
        {
          $setOnInsert: {
            userId: session.user.id,
            postId: id,
            createdAt: new Date(),
          },
        },
        { upsert: true },
      );
      if (result.upsertedCount) return Response.json({ saved: true });
    } catch (error) {
      if (
        !error ||
        typeof error !== "object" ||
        !("code" in error) ||
        error.code !== 11000
      ) {
        throw error;
      }
    }
    await savedPosts.deleteOne({ userId: session.user.id, postId: id });
    return Response.json({ saved: false });
  } catch (error) {
    console.error("POST /api/posts/[id]/save failed", error);
    return Response.json({ error: "Could not update your saved artwork." }, { status: 503 });
  }
}
