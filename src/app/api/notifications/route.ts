import { auth } from "@/lib/auth";
import { getDatabase } from "@/lib/mongodb";
import { ObjectId } from "mongodb";
import type { ActivityNotificationType } from "@/lib/notifications";

type NotificationDocument = {
  _id: string;
  recipientId: string;
  actorId: string;
  type: ActivityNotificationType;
  subjectId: string;
  postId?: string;
  jobId?: string;
  createdAt: Date;
  readAt?: Date | null;
};

export async function GET() {
  const session = await auth();
  if (!session?.user?.id) {
    return Response.json({ error: "Sign in to view notifications." }, { status: 401 });
  }

  try {
    const db = await getDatabase();
    const collection = db.collection<NotificationDocument>("notifications");
    const [notifications, unreadCount] = await Promise.all([
      collection
        .find({ recipientId: session.user.id })
        .sort({ createdAt: -1 })
        .limit(40)
        .toArray(),
      collection.countDocuments({ recipientId: session.user.id, readAt: null }),
    ]);
    const actorIds = [...new Set(notifications.map((item) => item.actorId))];
    const postIds = [
      ...new Set(
        notifications
          .map((item) => item.postId)
          .filter((id): id is string => Boolean(id && ObjectId.isValid(id))),
      ),
    ].map((id) => new ObjectId(id));
    const jobIds = [
      ...new Set(
        notifications
          .map((item) => item.jobId)
          .filter((id): id is string => Boolean(id && ObjectId.isValid(id))),
      ),
    ].map((id) => new ObjectId(id));
    const [actors, posts, jobs] = await Promise.all([
      actorIds.length
        ? db
            .collection<{ googleId: string; _id: ObjectId; name?: string; handle?: string; image?: string }>("users")
            .find({ googleId: { $in: actorIds } })
            .toArray()
        : Promise.resolve([]),
      postIds.length
        ? db
            .collection<{ _id: ObjectId; caption?: string }>("posts")
            .find({ _id: { $in: postIds } })
            .toArray()
        : Promise.resolve([]),
      jobIds.length
        ? db
            .collection<{ _id: ObjectId; title?: string }>("jobs")
            .find({ _id: { $in: jobIds } })
            .toArray()
        : Promise.resolve([]),
    ]);
    const actorById = new Map(actors.map((actor) => [actor.googleId, actor]));
    const captionById = new Map(posts.map((post) => [post._id.toString(), post.caption ?? ""]));
    const titleById = new Map(jobs.map((job) => [job._id.toString(), job.title ?? "your job"]));

    return Response.json({
      unreadCount,
      notifications: notifications.map((notification) => {
        const actor = actorById.get(notification.actorId);
        const postCaption = notification.postId
          ? captionById.get(notification.postId)
          : undefined;
        const jobTitle = notification.jobId
          ? titleById.get(notification.jobId)
          : undefined;
        const message =
          notification.type === "like"
            ? `liked your artwork${postCaption ? `: ${postCaption}` : ""}`
            : notification.type === "comment"
              ? `commented on your artwork${postCaption ? `: ${postCaption}` : ""}`
              : notification.type === "follow"
                ? "started following you"
                : `applied to your job${jobTitle ? `: ${jobTitle}` : ""}`;
        return {
          id: notification._id,
          type: notification.type,
          actorId: notification.actorId,
          actorArtistId: actor?._id.toString() ?? "",
          actorName: actor?.name ?? "An artist",
          actorHandle: actor?.handle ? `@${actor.handle}` : "@artist",
          actorAvatar: actor?.image ?? "",
          postId: notification.postId ?? "",
          jobId: notification.jobId ?? "",
          message,
          createdAt: notification.createdAt.toISOString(),
          read: Boolean(notification.readAt),
        };
      }),
    });
  } catch (error) {
    console.error("GET /api/notifications failed", error);
    return Response.json({ error: "Could not load notifications." }, { status: 503 });
  }
}
