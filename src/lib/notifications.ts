import type { Db } from "mongodb";

export type ActivityNotificationType =
  | "like"
  | "comment"
  | "follow"
  | "job_application";

export async function createActivityNotification(
  db: Db,
  notification: {
    type: ActivityNotificationType;
    recipientId: string;
    actorId: string;
    subjectId: string;
    postId?: string;
    jobId?: string;
  },
) {
  if (notification.recipientId === notification.actorId) return;

  const id = [
    notification.type,
    notification.actorId,
    notification.subjectId,
  ].join(":");
  try {
    await db
      .collection<{
        _id: string;
        type: ActivityNotificationType;
        recipientId: string;
        actorId: string;
        subjectId: string;
        postId?: string;
        jobId?: string;
        createdAt: Date;
        readAt: Date | null;
      }>("notifications")
      .updateOne(
        { _id: id },
        {
          $setOnInsert: {
            ...notification,
            _id: id,
            createdAt: new Date(),
            readAt: null,
          },
        },
        { upsert: true },
      );
  } catch (error) {
    console.error("Could not save activity notification", error);
  }
}
