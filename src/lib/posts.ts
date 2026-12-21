import type { Db } from "mongodb";
import { ObjectId } from "mongodb";

export async function deletePostWithRelations(
  db: Db,
  postId: string,
  ownerId?: string,
) {
  if (!ObjectId.isValid(postId)) return false;
  const result = await db.collection("posts").deleteOne({
    _id: new ObjectId(postId),
    ...(ownerId ? { userId: ownerId } : {}),
  });
  if (!result.deletedCount) return false;

  await Promise.all([
    db.collection("saved_posts").deleteMany({ postId }),
    db.collection("comments").deleteMany({ postId }),
    db.collection("market_listings").deleteMany({ postId }),
    db.collection("notifications").deleteMany({ postId }),
  ]);
  return true;
}
