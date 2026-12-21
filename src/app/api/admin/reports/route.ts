import { auth } from "@/lib/auth";
import { isAdminEmail } from "@/lib/admin";
import { getDatabase } from "@/lib/mongodb";
import { ObjectId } from "mongodb";

type ReportDocument = {
  _id: string;
  reporterId: string;
  postId: string;
  reason: string;
  status: string;
  createdAt: Date;
};

type ArtistDocument = {
  _id: ObjectId;
  googleId: string;
  name: string;
  handle: string;
  image?: string;
};

export async function GET() {
  const session = await auth();
  if (!session?.user?.id) {
    return Response.json({ error: "Sign in to review reports." }, { status: 401 });
  }
  if (!isAdminEmail(session.user.email)) {
    return Response.json({ error: "Moderator access is required." }, { status: 403 });
  }

  try {
    const db = await getDatabase();
    const reports = await db
      .collection<ReportDocument>("content_reports")
      .find({ status: "open" })
      .sort({ createdAt: -1 })
      .limit(100)
      .toArray();
    const postIds = reports
      .map((report) => report.postId)
      .filter(ObjectId.isValid)
      .map((id) => new ObjectId(id));
    const posts = postIds.length
      ? await db
          .collection("posts")
          .find({ _id: { $in: postIds } })
          .toArray()
      : [];
    const artistIds = [
      ...new Set(
        posts
          .map((post) => post.userId)
          .filter((userId): userId is string => typeof userId === "string"),
      ),
    ];
    const reporterIds = [...new Set(reports.map((report) => report.reporterId))];
    const profiles = artistIds.length || reporterIds.length
      ? await db
          .collection<ArtistDocument>("users")
          .find({ googleId: { $in: [...new Set([...artistIds, ...reporterIds])] } })
          .toArray()
      : [];
    const profileById = new Map(profiles.map((profile) => [profile.googleId, profile]));
    const postById = new Map(posts.map((post) => [post._id.toString(), post]));

    return Response.json(
      reports.map((report) => {
        const post = postById.get(report.postId);
        const artist =
          typeof post?.userId === "string" ? profileById.get(post.userId) : undefined;
        const reporter = profileById.get(report.reporterId);
        return {
          id: report._id,
          postId: report.postId,
          reason: report.reason,
          createdAt: report.createdAt.toISOString(),
          reporter: reporter?.name ?? "An artist",
          artist: artist?.name ?? post?.userName ?? "Artist unavailable",
          artistHandle: artist?.handle
            ? `@${artist.handle}`
            : post?.userHandle ?? "",
          image: post?.imageUrl ?? "",
          caption: post?.caption ?? "",
          postAvailable: Boolean(post),
        };
      }),
    );
  } catch (error) {
    console.error("GET /api/admin/reports failed", error);
    return Response.json({ error: "Could not load content reports." }, { status: 503 });
  }
}
