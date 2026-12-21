import { auth } from "@/lib/auth";
import { usersBlockEachOther } from "@/lib/blocking";
import { getDatabase } from "@/lib/mongodb";
import { createActivityNotification } from "@/lib/notifications";
import { ObjectId } from "mongodb";

export async function GET(
  _request: Request,
  context: { params: Promise<{ id: string }> },
) {
  const { id } = await context.params;
  if (!ObjectId.isValid(id)) {
    return Response.json({ error: "Artwork not found." }, { status: 404 });
  }

  try {
    const [session, db] = await Promise.all([auth(), getDatabase()]);
    if (session?.user?.id) {
      const post = await db.collection<{ userId: string }>("posts").findOne({
        _id: new ObjectId(id),
      });
      if (!post) return Response.json({ error: "Artwork not found." }, { status: 404 });
      if (await usersBlockEachOther(db, session.user.id, post.userId)) {
        return Response.json({ error: "Artwork not found." }, { status: 404 });
      }
    }
    const comments = await db
      .collection("comments")
      .find({ postId: id })
      .sort({ createdAt: -1 })
      .limit(100)
      .toArray();
    const authorIds = [
      ...new Set(
        comments
          .map((comment) => comment.userId)
          .filter((userId): userId is string => typeof userId === "string"),
      ),
    ];
    const authors = authorIds.length
      ? await db
          .collection<{
            googleId: string;
            name?: string;
            handle?: string;
            image?: string;
          }>("users")
          .find({ googleId: { $in: authorIds } })
          .toArray()
      : [];
    const authorById = new Map(authors.map((author) => [author.googleId, author]));
    return Response.json(
      comments.map((comment) => {
        const author =
          typeof comment.userId === "string"
            ? authorById.get(comment.userId)
            : undefined;
        return {
          id: comment._id.toString(),
          userId: comment.userId,
          name: author?.name ?? comment.userName,
          handle: author?.handle ? `@${author.handle}` : comment.userHandle,
          avatar: author?.image ?? comment.userImage ?? "",
          text: comment.text,
          createdAt:
            comment.createdAt instanceof Date
              ? comment.createdAt.toISOString()
              : new Date(comment.createdAt).toISOString(),
        };
      }),
    );
  } catch (error) {
    console.error("GET /api/posts/[id]/comments failed", error);
    return Response.json({ error: "Could not load comments." }, { status: 503 });
  }
}

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  const session = await auth();
  if (!session?.user?.id) {
    return Response.json({ error: "Sign in to comment." }, { status: 401 });
  }
  const { id } = await context.params;
  if (!ObjectId.isValid(id)) {
    return Response.json({ error: "Artwork not found." }, { status: 404 });
  }

  let text: unknown;
  try {
    const body = (await request.json()) as { text?: unknown };
    text = body.text;
  } catch {
    return Response.json({ error: "Request body must be valid JSON." }, { status: 400 });
  }
  if (typeof text !== "string" || !text.trim() || text.trim().length > 500) {
    return Response.json(
      { error: "Comments must contain 1–500 characters." },
      { status: 400 },
    );
  }

  try {
    const db = await getDatabase();
    const post = await db
      .collection<{ userId: string }>("posts")
      .findOne({ _id: new ObjectId(id) });
    if (!post) return Response.json({ error: "Artwork not found." }, { status: 404 });
    if (await usersBlockEachOther(db, session.user.id, post.userId)) {
      return Response.json({ error: "You cannot comment on this artwork." }, { status: 403 });
    }

    const profile = await db
      .collection("users")
      .findOne<{ name?: string; handle?: string; image?: string }>({
        googleId: session.user.id,
      });
    if (!profile?.handle) {
      return Response.json({ error: "Artist profile not found." }, { status: 404 });
    }

    const result = await db.collection("comments").insertOne({
      postId: id,
      userId: session.user.id,
      userName: profile.name ?? "Artist",
      userHandle: profile.handle,
      userImage: profile.image ?? "",
      text: text.trim(),
      createdAt: new Date(),
    });
    await db.collection("posts").updateOne(
      { _id: new ObjectId(id) },
      { $inc: { comments: 1 } },
    );
    if (typeof post.userId === "string") {
      await createActivityNotification(db, {
        type: "comment",
        recipientId: post.userId,
        actorId: session.user.id,
        subjectId: result.insertedId.toString(),
        postId: id,
      });
    }
    return Response.json(
      {
        id: result.insertedId.toString(),
        userId: session.user.id,
        name: profile.name ?? "Artist",
        handle: `@${profile.handle}`,
        avatar: profile.image ?? "",
        text: text.trim(),
        createdAt: new Date().toISOString(),
      },
      { status: 201 },
    );
  } catch (error) {
    console.error("POST /api/posts/[id]/comments failed", error);
    return Response.json({ error: "Could not save your comment." }, { status: 503 });
  }
}
