import { auth } from "@/lib/auth";
import { getBlockedUserIds, usersBlockEachOther } from "@/lib/blocking";
import { getDatabase } from "@/lib/mongodb";
import { ObjectId } from "mongodb";

type UserDocument = {
  _id: ObjectId;
  googleId: string;
  name: string;
  handle: string;
  image?: string;
};

type LastMessage = {
  senderId: string;
  text: string;
  sharedPostId?: string;
  createdAt: Date;
};

type ThreadDocument = {
  _id?: ObjectId;
  participantKey: string;
  participantIds: string[];
  unreadBy: string[];
  lastMessage?: LastMessage;
  createdAt: Date;
  updatedAt: Date;
};

function toIsoDate(value: Date | string) {
  return value instanceof Date ? value.toISOString() : new Date(value).toISOString();
}

export async function GET() {
  const session = await auth();
  if (!session?.user?.id) {
    return Response.json({ error: "Sign in to open your messages." }, { status: 401 });
  }

  try {
    const db = await getDatabase();
    const threads = await db
      .collection<ThreadDocument>("message_threads")
      .find({ participantIds: session.user.id })
      .sort({ updatedAt: -1 })
      .limit(50)
      .toArray();
    const blockedUserIds = await getBlockedUserIds(db, session.user.id);
    const otherIds = threads
      .map((thread) => thread.participantIds.find((id) => id !== session.user.id))
      .filter(
        (id): id is string => Boolean(id && !blockedUserIds.includes(id)),
      );
    const profiles = otherIds.length
      ? await db
          .collection<UserDocument>("users")
          .find({ googleId: { $in: otherIds } })
          .toArray()
      : [];
    const profileByGoogleId = new Map(
      profiles.map((profile) => [profile.googleId, profile]),
    );

    return Response.json(
      threads.flatMap((thread) => {
        if (!thread._id) throw new Error("Message thread is missing its ID.");
        const otherId = thread.participantIds.find((id) => id !== session.user.id);
        if (otherId && blockedUserIds.includes(otherId)) return [];
        const artist = otherId ? profileByGoogleId.get(otherId) : undefined;
        if (!artist) return [];
        return [
          {
            id: thread._id.toString(),
            artistId: artist._id.toString(),
            name: artist.name,
            handle: `@${artist.handle}`,
            avatar: artist.image ?? "",
            lastMessage: thread.lastMessage?.text ?? "",
            updatedAt: toIsoDate(thread.updatedAt),
            unread: thread.unreadBy?.includes(session.user.id) ?? false,
          },
        ];
      }),
    );
  } catch (error) {
    console.error("GET /api/messages failed", error);
    return Response.json({ error: "Could not load your messages." }, { status: 503 });
  }
}

export async function POST(request: Request) {
  const session = await auth();
  if (!session?.user?.id) {
    return Response.json({ error: "Sign in to send messages." }, { status: 401 });
  }

  let input: {
    threadId?: unknown;
    recipientId?: unknown;
    text?: unknown;
    sharedPostId?: unknown;
  };
  try {
    input = (await request.json()) as typeof input;
  } catch {
    return Response.json({ error: "Request body must be valid JSON." }, { status: 400 });
  }

  const text = typeof input.text === "string" ? input.text.trim() : "";
  const threadId = typeof input.threadId === "string" ? input.threadId : "";
  const recipientId = typeof input.recipientId === "string" ? input.recipientId : "";
  const sharedPostId =
    typeof input.sharedPostId === "string" ? input.sharedPostId : "";
  if (!text || text.length > 2000) {
    return Response.json(
      { error: "Messages must contain 1–2,000 characters." },
      { status: 400 },
    );
  }
  if (Boolean(threadId) === Boolean(recipientId)) {
    return Response.json(
      { error: "Choose an existing conversation or one artist to message." },
      { status: 400 },
    );
  }
  if (
    (threadId && !ObjectId.isValid(threadId)) ||
    (sharedPostId && !ObjectId.isValid(sharedPostId))
  ) {
    return Response.json({ error: "The conversation or artwork could not be found." }, { status: 404 });
  }

  try {
    const db = await getDatabase();
    let sharedPost: {
      userName?: string;
      userHandle?: string;
      userImage?: string;
      imageUrl?: string;
      caption?: string;
      likes?: number;
      comments?: number;
    } | null = null;
    if (sharedPostId) {
      sharedPost = await db
        .collection<{
          userName?: string;
          userHandle?: string;
          userImage?: string;
          imageUrl?: string;
          caption?: string;
          likes?: number;
          comments?: number;
        }>("posts")
        .findOne({ _id: new ObjectId(sharedPostId) });
      if (!sharedPost) {
        return Response.json({ error: "The shared artwork could not be found." }, { status: 404 });
      }
    }
    const users = db.collection<UserDocument>("users");
    const sender = await users.findOne({ googleId: session.user.id });
    if (!sender?.handle) {
      return Response.json({ error: "Your artist profile is not ready." }, { status: 409 });
    }

    const threads = db.collection<ThreadDocument>("message_threads");
    let thread: ThreadDocument | null;
    let recipient: UserDocument | null;
    if (threadId) {
      thread = await threads.findOne({
        _id: new ObjectId(threadId),
        participantIds: session.user.id,
      });
      if (!thread) {
        return Response.json({ error: "This conversation could not be found." }, { status: 404 });
      }
      const otherId = thread.participantIds.find((id) => id !== session.user.id);
      recipient = otherId ? await users.findOne({ googleId: otherId }) : null;
    } else {
      recipient = ObjectId.isValid(recipientId)
        ? await users.findOne({ _id: new ObjectId(recipientId) })
        : await users.findOne({ googleId: recipientId });
      if (!recipient?.googleId || recipient.googleId === session.user.id) {
        return Response.json({ error: "Choose another artist to message." }, { status: 400 });
      }

      const participantIds = [session.user.id, recipient.googleId].sort();
      const participantKey = participantIds.join(":");
      await threads.createIndex({ participantKey: 1 }, { unique: true });
      try {
        await threads.updateOne(
          { participantKey },
          {
            $setOnInsert: {
              participantKey,
              participantIds,
              unreadBy: [],
              createdAt: new Date(),
              updatedAt: new Date(),
            },
          },
          { upsert: true },
        );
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
      thread = await threads.findOne({ participantKey });
    }

    if (!thread?._id || !recipient?.googleId) {
      return Response.json({ error: "This conversation could not be found." }, { status: 404 });
    }
    if (await usersBlockEachOther(db, session.user.id, recipient.googleId)) {
      return Response.json(
        { error: "Messaging is unavailable between these accounts." },
        { status: 403 },
      );
    }
    const createdAt = new Date();
    const message = {
      threadId: thread._id,
      senderId: session.user.id,
      senderName: sender.name ?? "Artist",
      senderHandle: sender.handle,
      senderImage: sender.image ?? "",
      text,
      ...(sharedPostId ? { sharedPostId } : {}),
      createdAt,
    };
    const messages = db.collection("messages");
    await messages.createIndex({ threadId: 1, createdAt: -1 });
    const inserted = await messages.insertOne(message);
    await threads.updateOne(
      { _id: thread._id },
      {
        $set: {
          lastMessage: {
            senderId: session.user.id,
            text,
            ...(sharedPostId ? { sharedPostId } : {}),
            createdAt,
          },
          updatedAt: createdAt,
        },
        $addToSet: { unreadBy: recipient.googleId },
      },
    );

    const sharedArtwork =
      sharedPostId && sharedPost
        ? {
            id: sharedPostId,
            image: sharedPost.imageUrl ?? "",
            caption: sharedPost.caption ?? "",
            artistName: sharedPost.userName ?? "Artist",
            artistHandle: sharedPost.userHandle?.startsWith("@")
              ? sharedPost.userHandle
              : `@${sharedPost.userHandle ?? "artist"}`,
            artistAvatar: sharedPost.userImage ?? "",
            likes: sharedPost.likes ?? 0,
            comments: sharedPost.comments ?? 0,
          }
        : undefined;

    return Response.json(
      {
        threadId: thread._id.toString(),
        message: {
          id: inserted.insertedId.toString(),
          senderId: session.user.id,
          senderName: sender.name ?? "Artist",
          senderHandle: `@${sender.handle}`,
          senderImage: sender.image ?? "",
          text,
          createdAt: createdAt.toISOString(),
          isOwn: true,
          ...(sharedArtwork ? { sharedArtwork } : {}),
        },
      },
      { status: 201 },
    );
  } catch (error) {
    console.error("POST /api/messages failed", error);
    return Response.json({ error: "Could not send this message." }, { status: 503 });
  }
}
