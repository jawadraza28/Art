import { auth } from "@/lib/auth";
import { normalizePostTags } from "@/lib/content-validation";
import { getDatabase } from "@/lib/mongodb";
import { ObjectId } from "mongodb";

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  const session = await auth();
  if (!session?.user?.id) {
    return Response.json({ error: "Sign in to edit artwork." }, { status: 401 });
  }
  const { id } = await context.params;
  if (!ObjectId.isValid(id)) {
    return Response.json({ error: "Artwork not found." }, { status: 404 });
  }

  let input: { caption?: unknown; tags?: unknown };
  try {
    input = (await request.json()) as typeof input;
  } catch {
    return Response.json({ error: "Request body must be valid JSON." }, { status: 400 });
  }
  if (typeof input.caption !== "string" || !Array.isArray(input.tags)) {
    return Response.json({ error: "Add a caption and valid artwork tags." }, { status: 400 });
  }
  const caption = input.caption.trim();
  const tags = normalizePostTags(input.tags);
  if (caption.length > 700) {
    return Response.json({ error: "Captions must be 700 characters or fewer." }, { status: 400 });
  }

  try {
    const db = await getDatabase();
    const updated = await db.collection("posts").findOneAndUpdate(
      { _id: new ObjectId(id), userId: session.user.id },
      { $set: { caption, tags, updatedAt: new Date() } },
      { returnDocument: "after", projection: { caption: 1, tags: 1 } },
    );
    if (!updated) {
      return Response.json(
        { error: "Artwork not found or you do not own it." },
        { status: 404 },
      );
    }
    return Response.json({ caption: updated.caption, tags: updated.tags ?? [] });
  } catch (error) {
    console.error("PATCH /api/posts/[id] failed", error);
    return Response.json({ error: "Could not update this artwork." }, { status: 503 });
  }
}

export async function DELETE(
  _request: Request,
  context: { params: Promise<{ id: string }> },
) {
  const session = await auth();
  if (!session?.user?.id) {
    return Response.json({ error: "Sign in to delete artwork." }, { status: 401 });
  }
  const { id } = await context.params;
  if (!ObjectId.isValid(id)) {
    return Response.json({ error: "Artwork not found." }, { status: 404 });
  }

  try {
    const db = await getDatabase();
    const result = await db.collection("posts").deleteOne({
      _id: new ObjectId(id),
      userId: session.user.id,
    });
    if (!result.deletedCount) {
      return Response.json(
        { error: "Artwork not found or you do not own it." },
        { status: 404 },
      );
    }

    await Promise.all([
      db.collection("saved_posts").deleteMany({ postId: id }),
      db.collection("comments").deleteMany({ postId: id }),
      db.collection("market_listings").deleteMany({ postId: id }),
      db.collection("notifications").deleteMany({ postId: id }),
    ]);
    return Response.json({ deleted: true });
  } catch (error) {
    console.error("DELETE /api/posts/[id] failed", error);
    return Response.json({ error: "Could not delete this artwork." }, { status: 503 });
  }
}
