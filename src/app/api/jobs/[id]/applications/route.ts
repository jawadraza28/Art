import { auth } from "@/lib/auth";
import { getDatabase } from "@/lib/mongodb";
import { ObjectId } from "mongodb";

export async function GET(
  _request: Request,
  context: { params: Promise<{ id: string }> },
) {
  const session = await auth();
  if (!session?.user?.id) {
    return Response.json({ error: "Sign in to view applications." }, { status: 401 });
  }
  const { id } = await context.params;
  if (!ObjectId.isValid(id)) {
    return Response.json({ error: "Job not found." }, { status: 404 });
  }

  try {
    const db = await getDatabase();
    const job = await db.collection("jobs").findOne({
      _id: new ObjectId(id),
      userId: session.user.id,
    });
    if (!job) {
      return Response.json({ error: "You can only view applications for your own jobs." }, { status: 403 });
    }
    const applications = await db
      .collection("job_applications")
      .find({ jobId: id })
      .sort({ createdAt: -1 })
      .limit(100)
      .toArray();
    const applicantIds = applications.map((application) => application.userId);
    const profiles = applicantIds.length
      ? await db
          .collection("users")
          .find({ googleId: { $in: applicantIds } })
          .project<{
            _id: ObjectId;
            googleId: string;
            name?: string;
            handle: string;
            image?: string;
          }>({
            googleId: 1,
            name: 1,
            handle: 1,
            image: 1,
          })
          .toArray()
      : [];
    const profileById = new Map(profiles.map((profile) => [profile.googleId, profile]));
    return Response.json(
      applications.map((application) => {
        const profile = profileById.get(application.userId);
        return {
          id: application._id.toString(),
          userId: application.userId,
          artistId: profile?._id.toString() ?? "",
          name: profile?.name ?? application.applicantName,
          email: application.applicantEmail,
          handle: profile?.handle ?? "",
          avatar: profile?.image ?? "",
          createdAt: new Date(application.createdAt).toISOString(),
        };
      }),
    );
  } catch (error) {
    console.error("GET /api/jobs/[id]/applications failed", error);
    return Response.json({ error: "Could not load job applications." }, { status: 503 });
  }
}
