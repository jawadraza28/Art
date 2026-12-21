import { auth } from "@/lib/auth";
import { getDatabase } from "@/lib/mongodb";
import { ObjectId } from "mongodb";

const reportReasons = ["spam", "inappropriate", "harassment", "copyright", "other"] as const;
type ReportReason = (typeof reportReasons)[number];

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  const session = await auth();
  if (!session?.user?.id) {
    return Response.json({ error: "Sign in to report artwork." }, { status: 401 });
  }

  const { id } = await context.params;
  if (!ObjectId.isValid(id)) {
    return Response.json({ error: "Artwork not found." }, { status: 404 });
  }

  let reason: unknown;
  try {
    reason = ((await request.json()) as { reason?: unknown }).reason;
  } catch {
    return Response.json({ error: "Request body must be valid JSON." }, { status: 400 });
  }
  if (
    typeof reason !== "string" ||
    !reportReasons.includes(reason as ReportReason)
  ) {
    return Response.json({ error: "Choose a valid reason for this report." }, { status: 400 });
  }
  const validReason = reason as ReportReason;

  try {
    const db = await getDatabase();
    const post = await db.collection<{ userId: string }>("posts").findOne({
      _id: new ObjectId(id),
    });
    if (!post) {
      return Response.json({ error: "Artwork not found." }, { status: 404 });
    }
    if (post.userId === session.user.id) {
      return Response.json({ error: "You cannot report your own artwork." }, { status: 400 });
    }

    await db
      .collection<{
        _id: string;
        reporterId: string;
        postId: string;
        reason: ReportReason;
        status: string;
        createdAt: Date;
        updatedAt: Date;
      }>("content_reports")
      .updateOne(
      { _id: `${session.user.id}:${id}` },
      {
        $set: { reason: validReason, updatedAt: new Date() },
        $setOnInsert: {
          reporterId: session.user.id,
          postId: id,
          createdAt: new Date(),
          status: "open",
        },
      },
      { upsert: true },
      );
    return Response.json({ reported: true });
  } catch (error) {
    console.error("POST /api/posts/[id]/report failed", error);
    return Response.json({ error: "Could not submit this report." }, { status: 503 });
  }
}
