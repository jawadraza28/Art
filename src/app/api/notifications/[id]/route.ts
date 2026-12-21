import { auth } from "@/lib/auth";
import { getDatabase } from "@/lib/mongodb";

export async function PATCH(
  _request: Request,
  context: { params: Promise<{ id: string }> },
) {
  const session = await auth();
  if (!session?.user?.id) {
    return Response.json({ error: "Sign in to update notifications." }, { status: 401 });
  }

  const { id } = await context.params;
  if (!id || id.length > 300) {
    return Response.json({ error: "Notification not found." }, { status: 404 });
  }

  try {
    const notifications = (await getDatabase()).collection<{
      _id: string;
      recipientId: string;
      readAt?: Date | null;
    }>("notifications");
    const result = await notifications.updateOne(
      { _id: id, recipientId: session.user.id, readAt: null },
      { $set: { readAt: new Date() } },
    );
    if (!result.matchedCount) {
      const exists = await notifications.findOne({
        _id: id,
        recipientId: session.user.id,
      });
      if (!exists) {
        return Response.json({ error: "Notification not found." }, { status: 404 });
      }
    }
    return Response.json({ read: true });
  } catch (error) {
    console.error("PATCH /api/notifications/[id] failed", error);
    return Response.json({ error: "Could not update this notification." }, { status: 503 });
  }
}
