import type { Db } from "mongodb";

type BlockDocument = {
  blockerId: string;
  blockedId: string;
};

export async function getBlockedUserIds(db: Db, userId: string) {
  const blocks = await db
    .collection<BlockDocument>("blocks")
    .find({ $or: [{ blockerId: userId }, { blockedId: userId }] })
    .toArray();
  return [
    ...new Set(
      blocks.map((block) =>
        block.blockerId === userId ? block.blockedId : block.blockerId,
      ),
    ),
  ];
}

export async function usersBlockEachOther(db: Db, firstId: string, secondId: string) {
  return Boolean(
    await db.collection<BlockDocument>("blocks").findOne({
      $or: [
        { blockerId: firstId, blockedId: secondId },
        { blockerId: secondId, blockedId: firstId },
      ],
    }),
  );
}
