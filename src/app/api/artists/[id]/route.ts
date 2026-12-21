import { auth } from "@/lib/auth";
import { getDatabase } from "@/lib/mongodb";
import { ObjectId } from "mongodb";

export async function GET(
  _request: Request,
  context: { params: Promise<{ id: string }> },
) {
  const { id } = await context.params;
  if (!ObjectId.isValid(id)) {
    return Response.json({ error: "Artist profile not found." }, { status: 404 });
  }

  try {
    const [session, db] = await Promise.all([auth(), getDatabase()]);
    const artist = await db.collection("users").findOne({ _id: new ObjectId(id) });
    if (!artist) {
      return Response.json({ error: "Artist profile not found." }, { status: 404 });
    }

    const blockedByViewer = session?.user?.id
      ? await db.collection("blocks").findOne({
          blockerId: session.user.id,
          blockedId: artist.googleId,
        })
      : null;
    if (
      session?.user?.id &&
      (await db.collection("blocks").findOne({
        blockerId: artist.googleId,
        blockedId: session.user.id,
      }))
    ) {
      return Response.json({ error: "Artist profile not found." }, { status: 404 });
    }

    const posts = blockedByViewer
      ? []
      : await db
      .collection("posts")
      .find({ userId: artist.googleId })
      .sort({ createdAt: -1 })
      .limit(50)
      .toArray();
    const savedIds = session?.user?.id
      ? await db
          .collection<{ postId: string }>("saved_posts")
          .find({ userId: session.user.id })
          .project<{ postId: string }>({ postId: 1, _id: 0 })
          .toArray()
      : [];
    const savedSet = new Set(savedIds.map((saved) => saved.postId));
    return Response.json({
      profile: {
        id: artist._id.toString(),
        name: artist.name,
        handle: `@${artist.handle}`,
        role: artist.headline || artist.skills?.[0] || "Artist",
        headline: artist.headline ?? "",
        pronouns: artist.pronouns ?? "",
        avatar: artist.image ?? "",
        bio: artist.bio ?? "",
        location: artist.location ?? "",
        website: artist.website ?? "",
        skills: artist.skills ?? [],
        availableForWork: Boolean(artist.availableForWork),
        followerCount: artist.followerIds?.length ?? 0,
        following: Boolean(
          session?.user?.id && artist.followerIds?.includes(session.user.id),
        ),
        blockedByMe: Boolean(blockedByViewer),
        isOwn: Boolean(session?.user?.id && artist.googleId === session.user.id),
      },
      posts: posts.map((post) => ({
        id: post._id.toString(),
        artistId: artist._id.toString(),
        userId: post.userId,
        name: artist.name,
        handle: `@${artist.handle}`,
        role: artist.headline || artist.skills?.[0] || "Artist",
        avatar: artist.image ?? "",
        time: "Published artwork",
        caption: post.caption,
        image: post.imageUrl,
        mediaUrl: post.mediaUrl ?? "",
        tags: post.tags ?? [],
        likes: post.likes ?? 0,
        comments: post.comments ?? 0,
        liked: Boolean(session?.user?.id && post.likedBy?.includes(session.user.id)),
        saved: savedSet.has(post._id.toString()),
        isOwn: Boolean(session?.user?.id && post.userId === session.user.id),
        shape: "square",
      })),
    });
  } catch (error) {
    console.error("GET /api/artists/[id] failed", error);
    return Response.json({ error: "Could not load artist profile." }, { status: 503 });
  }
}
