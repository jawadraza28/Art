import { auth } from "@/lib/auth";
import {
  isAllowedMediaUrl,
  isConfiguredCloudinaryImageUrl,
  normalizePostTags,
} from "@/lib/content-validation";
import { getBlockedUserIds, usersBlockEachOther } from "@/lib/blocking";
import { getDatabase } from "@/lib/mongodb";
import { ObjectId } from "mongodb";

type PostDocument = {
  _id?: ObjectId;
  artistId?: string;
  userId: string;
  userName: string;
  userHandle: string;
  userImage?: string;
  caption: string;
  imageUrl: string;
  mediaUrl?: string;
  tags: string[];
  likes: number;
  likedBy: string[];
  comments: number;
  createdAt: Date;
};

type ArtistDocument = {
  _id: ObjectId;
  googleId: string;
  name: string;
  handle: string;
  image?: string;
  headline?: string;
  skills?: string[];
};

type PostInput = {
  caption?: unknown;
  imageUrl?: unknown;
  mediaUrl?: unknown;
  tags?: unknown;
};

function escapeRegex(value: string) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function serializePost(
  post: PostDocument,
  userId?: string,
  savedPostIds = new Set<string>(),
  artist?: ArtistDocument,
) {
  if (!post._id) throw new Error("Post document is missing its ID.");
  const seconds = Math.max(
    0,
    Math.floor((Date.now() - new Date(post.createdAt).getTime()) / 1000),
  );
  const time =
    seconds < 60
      ? "just now"
      : seconds < 3600
        ? `${Math.floor(seconds / 60)}m ago`
        : seconds < 86400
          ? `${Math.floor(seconds / 3600)}h ago`
          : `${Math.floor(seconds / 86400)}d ago`;

  return {
    id: post._id.toString(),
    artistId: artist?._id.toString() ?? post.artistId,
    userId: post.userId,
    name: artist?.name ?? post.userName,
    handle: artist?.handle
      ? `@${artist.handle}`
      : post.userHandle.startsWith("@")
        ? post.userHandle
        : `@${post.userHandle}`,
    role: artist?.headline || artist?.skills?.[0] || "Artist",
    avatar: artist?.image ?? post.userImage ?? "",
    time,
    caption: post.caption,
    image: post.imageUrl,
    mediaUrl: post.mediaUrl ?? "",
    tags: post.tags ?? [],
    likes: post.likes ?? 0,
    comments: post.comments ?? 0,
    liked: Boolean(userId && post.likedBy?.includes(userId)),
    saved: savedPostIds.has(post._id.toString()),
    isOwn: Boolean(userId && post.userId === userId),
    shape: "square" as const,
  };
}

export async function GET(request: Request) {
  const params = new URL(request.url).searchParams;
  const query = params.get("q")?.trim().replace(/^#+/, "").slice(0, 80);
  const mode = params.get("mode") ?? "For you";
  const postId = params.get("postId");

  if (postId && !ObjectId.isValid(postId)) {
    return Response.json({ error: "Artwork not found." }, { status: 404 });
  }

  try {
    const [session, db] = await Promise.all([auth(), getDatabase()]);
    if (postId) {
      const post = await db.collection<PostDocument>("posts").findOne({
        _id: new ObjectId(postId),
      });
      if (!post) return Response.json({ error: "Artwork not found." }, { status: 404 });
      if (
        session?.user?.id &&
        (await usersBlockEachOther(db, session.user.id, post.userId))
      ) {
        return Response.json({ error: "Artwork not found." }, { status: 404 });
      }
      const [saved, artist] = await Promise.all([
        session?.user?.id
          ? db.collection<{ postId: string }>("saved_posts").findOne({
              userId: session.user.id,
              postId,
            })
          : null,
        db.collection<ArtistDocument>("users").findOne({ googleId: post.userId }),
      ]);
      return Response.json(
        serializePost(
          post,
          session?.user?.id,
          saved ? new Set([postId]) : new Set(),
          artist ?? undefined,
        ),
      );
    }
    if (
      (mode === "Following" || mode === "Saved" || mode === "Mine") &&
      !session?.user?.id
    ) {
      return Response.json({ error: "Sign in to view this feed." }, { status: 401 });
    }

    const filters: Record<string, unknown>[] = [];
    if (session?.user?.id) {
      const blockedUserIds = await getBlockedUserIds(db, session.user.id);
      if (blockedUserIds.length) {
        filters.push({ userId: { $nin: blockedUserIds } });
      }
    }
    if (query) {
      const searchTerms = [
        ...new Set([
          query,
          query.replace(/\s+/g, "-"),
          query.replace(/-/g, " "),
        ]),
      ];
      filters.push({
        $or: searchTerms.flatMap((term) => {
          const pattern = { $regex: escapeRegex(term), $options: "i" };
          return [
            { caption: pattern },
            { tags: pattern },
            { userName: pattern },
            { userHandle: pattern },
          ];
        }),
      });
    }
    if (mode === "Following" && session?.user?.id) {
      const followedArtists = await db
        .collection<{ googleId: string }>("users")
        .find({ followerIds: session.user.id })
        .project<{ googleId: string }>({ googleId: 1, _id: 0 })
        .toArray();
      filters.push({ userId: { $in: followedArtists.map((artist) => artist.googleId) } });
    }
    if (mode === "Saved" && session?.user?.id) {
      const saved = await db
        .collection<{ postId: string }>("saved_posts")
        .find({ userId: session.user.id })
        .project<{ postId: string }>({ postId: 1, _id: 0 })
        .toArray();
      const ids = saved
        .map((item) => item.postId)
        .filter((id) => ObjectId.isValid(id))
        .map((id) => new ObjectId(id));
      filters.push({ _id: { $in: ids } });
    }
    if (mode === "Mine" && session?.user?.id) {
      filters.push({ userId: session.user.id });
    }
    const filter = filters.length ? { $and: filters } : {};
    const posts = db.collection<PostDocument>("posts");
    const [documents, savedDocuments] = await Promise.all([
      posts
        .find(filter)
        .sort(mode === "For you" ? { likes: -1, createdAt: -1 } : { createdAt: -1 })
        .limit(50)
        .toArray(),
      session?.user?.id
        ? db
            .collection<{ postId: string }>("saved_posts")
            .find({ userId: session.user.id })
            .project<{ postId: string }>({ postId: 1, _id: 0 })
            .toArray()
        : Promise.resolve([]),
    ]);
    const savedPostIds = new Set(savedDocuments.map((item) => item.postId));
    const artists = documents.length
      ? await db
          .collection<ArtistDocument>("users")
          .find({ googleId: { $in: [...new Set(documents.map((post) => post.userId))] } })
          .toArray()
      : [];
    const artistsByGoogleId = new Map(
      artists.map((artist) => [artist.googleId, artist]),
    );
    return Response.json(
      documents.map((post) =>
        serializePost(
          post,
          session?.user?.id,
          savedPostIds,
          artistsByGoogleId.get(post.userId),
        ),
      ),
    );
  } catch (error) {
    console.error("GET /api/posts failed", error);
    return Response.json(
      { error: "Could not load artwork. Check the MongoDB connection." },
      { status: 503 },
    );
  }
}

export async function POST(request: Request) {
  const session = await auth();
  if (!session?.user?.id) {
    return Response.json({ error: "Sign in with Google to publish artwork." }, { status: 401 });
  }

  let input: PostInput;
  try {
    input = (await request.json()) as PostInput;
  } catch {
    return Response.json({ error: "Request body must be valid JSON." }, { status: 400 });
  }

  const caption = typeof input.caption === "string" ? input.caption.trim() : "";
  const imageUrl = typeof input.imageUrl === "string" ? input.imageUrl.trim() : "";
  const mediaUrl = typeof input.mediaUrl === "string" ? input.mediaUrl.trim() : "";
  const tags = normalizePostTags(input.tags);

  if (caption.length > 700) {
    return Response.json({ error: "Captions must be 700 characters or fewer." }, { status: 400 });
  }
  if (
    imageUrl &&
    !isConfiguredCloudinaryImageUrl(
      imageUrl,
      process.env.CLOUDINARY_CLOUD_NAME,
    )
  ) {
    return Response.json(
      { error: "Artwork images must be uploaded to the configured Cloudinary account." },
      { status: 400 },
    );
  }
  if (mediaUrl && !isAllowedMediaUrl(mediaUrl)) {
    return Response.json(
      { error: "Use a secure YouTube or Instagram link for external videos." },
      { status: 400 },
    );
  }
  if (!caption && !imageUrl && !mediaUrl) {
    return Response.json({ error: "Add artwork, a video link, or a caption." }, { status: 400 });
  }

  try {
    const db = await getDatabase();
    const user = await db
      .collection("users")
      .findOne<{ _id: ObjectId; name?: string; handle?: string; image?: string }>({
        googleId: session.user.id,
      });
    if (!user?.handle) {
      return Response.json(
        { error: "Your artist profile is not ready. Sign out and sign in again." },
        { status: 409 },
      );
    }

    const posts = db.collection<PostDocument>("posts");
    const result = await posts.insertOne({
      userId: session.user.id,
      artistId: user._id.toString(),
      userName: user.name ?? "Artist",
      userHandle: user.handle,
      userImage: user.image ?? "",
      caption,
      imageUrl,
      mediaUrl,
      tags,
      likes: 0,
      likedBy: [],
      comments: 0,
      createdAt: new Date(),
    });
    const post = await posts.findOne({ _id: result.insertedId });
    if (!post) throw new Error("Post was saved but could not be read back.");
    return Response.json(serializePost(post, session.user.id), { status: 201 });
  } catch (error) {
    console.error("POST /api/posts failed", error);
    return Response.json(
      { error: "Could not publish artwork. Check the MongoDB connection." },
      { status: 503 },
    );
  }
}
