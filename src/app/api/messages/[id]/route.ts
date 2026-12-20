import { auth } from "@/lib/auth";
import { getDatabase } from "@/lib/mongodb";
import { ObjectId } from "mongodb";

type UserDocument = {
  _id: ObjectId;
  googleId: string;
  name: string;
  handle: string;
  image?: string;
};

export async function GET(
  _request: Request,
  context: { params: Promise<{ id: string }> },
) {
  const session = await auth();
  if (!session?.user?.id) {
    return Response.json({ error: "Sign in to open your messages." }, { status: 401 });
  }

  const { id } = await context.params;
  if (!ObjectId.isValid(id)) {
    return Response.json({ error: "This conversation could not be found." }, { status: 404 });
  }

  try {
    const db = await getDatabase();
    const threadId = new ObjectId(id);
    const threads = db.collection<{
      _id: ObjectId;
      participantIds: string[];
      unreadBy?: string[];
      lastMessage?: { text?: string };
      updatedAt: Date;
    }>("message_threads");
    const thread = await threads.findOne({
      _id: threadId,
      participantIds: session.user.id,
    });
    if (!thread) {
      return Response.json({ error: "This conversation could not be found." }, { status: 404 });
    }

    const otherId = thread.participantIds.find((participant) => participant !== session.user.id);
    if (!otherId) {
      return Response.json({ error: "This conversation could not be found." }, { status: 404 });
    }
    const users = db.collection<UserDocument>("users");
    const [artist, recentMessages] = await Promise.all([
      users.findOne({ googleId: otherId }),
      db
        .collection<{
          _id: ObjectId;
          senderId: string;
          senderName: string;
          senderHandle: string;
          senderImage?: string;
          text: string;
          sharedPostId?: string;
          createdAt: Date;
        }>("messages")
        .find({ threadId })
        .sort({ createdAt: -1 })
        .limit(100)
        .toArray(),
    ]);
    if (!artist) {
      return Response.json({ error: "This artist profile could not be found." }, { status: 404 });
    }

    await threads.updateOne(
      { _id: threadId },
      { $pull: { unreadBy: session.user.id } },
    );

    const sharedPostIds = [
      ...new Set(
        recentMessages
          .map((message) => message.sharedPostId)
          .filter((postId): postId is string => Boolean(postId && ObjectId.isValid(postId))),
      ),
    ];
    const sharedPosts = sharedPostIds.length
      ? await db
          .collection("posts")
          .find({ _id: { $in: sharedPostIds.map((postId) => new ObjectId(postId)) } })
          .toArray()
      : [];
    const sharedPostById = new Map(
      sharedPosts.map((post) => [
        post._id.toString(),
        {
          id: post._id.toString(),
          image: post.imageUrl ?? "",
          caption: post.caption ?? "",
          artistName: post.userName ?? "Artist",
          artistHandle: post.userHandle?.startsWith("@")
            ? post.userHandle
            : `@${post.userHandle ?? "artist"}`,
          artistAvatar: post.userImage ?? "",
          likes: post.likes ?? 0,
          comments: post.comments ?? 0,
        },
      ]),
    );

    return Response.json({
      conversation: {
        id: threadId.toString(),
        artistId: artist._id.toString(),
        name: artist.name,
        handle: `@${artist.handle}`,
        avatar: artist.image ?? "",
        lastMessage: thread.lastMessage?.text ?? "",
        updatedAt: thread.updatedAt.toISOString(),
        unread: false,
      },
      messages: recentMessages.reverse().map((message) => ({
        id: message._id.toString(),
        senderId: message.senderId,
        senderName: message.senderName,
        senderHandle: `@${message.senderHandle.replace(/^@/, "")}`,
        senderImage: message.senderImage ?? "",
        text: message.text,
        createdAt: message.createdAt.toISOString(),
        isOwn: message.senderId === session.user.id,
        ...(message.sharedPostId && sharedPostById.has(message.sharedPostId)
          ? { sharedArtwork: sharedPostById.get(message.sharedPostId) }
          : {}),
      })),
    });
  } catch (error) {
    console.error("GET /api/messages/[id] failed", error);
    return Response.json({ error: "Could not load this conversation." }, { status: 503 });
  }
}
