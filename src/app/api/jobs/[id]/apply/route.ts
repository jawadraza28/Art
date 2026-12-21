import { auth } from "@/lib/auth";
import { usersBlockEachOther } from "@/lib/blocking";
import { getDatabase } from "@/lib/mongodb";
import { createActivityNotification } from "@/lib/notifications";
import { ObjectId } from "mongodb";

export async function POST(
  _request: Request,
  context: { params: Promise<{ id: string }> },
) {
  const session = await auth();
  if (!session?.user?.id) {
    return Response.json({ error: "Sign in with Google to apply for a job." }, { status: 401 });
  }

  const { id } = await context.params;
  if (!ObjectId.isValid(id)) {
    return Response.json({ error: "This job could not be found." }, { status: 404 });
  }

  try {
    const db = await getDatabase();
    const job = await db.collection("jobs").findOne({ _id: new ObjectId(id), status: "open" });
    if (!job) {
      return Response.json({ error: "This job is no longer available." }, { status: 404 });
    }
    if (await usersBlockEachOther(db, session.user.id, job.userId)) {
      return Response.json({ error: "You cannot apply to this job." }, { status: 403 });
    }
    const profile = await db
      .collection<{ name?: string }>("users")
      .findOne({ googleId: session.user.id });
    if (!profile) {
      return Response.json({ error: "Artist profile not found." }, { status: 404 });
    }

    const applications = db.collection("job_applications");
    await applications.createIndex({ jobId: 1, userId: 1 }, { unique: true });
    try {
      const application = await applications.insertOne({
        jobId: id,
        userId: session.user.id,
        applicantName: profile.name ?? "Artist",
        applicantEmail: session.user.email ?? "",
        createdAt: new Date(),
      });
      await createActivityNotification(db, {
        type: "job_application",
        recipientId: job.userId,
        actorId: session.user.id,
        subjectId: application.insertedId.toString(),
        jobId: id,
      });
    } catch (error) {
      if (
        error &&
        typeof error === "object" &&
        "code" in error &&
        error.code === 11000
      ) {
        return Response.json({ error: "You have already applied for this job." }, { status: 409 });
      }
      throw error;
    }
    return Response.json({ message: "Your application has been sent." }, { status: 201 });
  } catch (error) {
    console.error("POST /api/jobs/[id]/apply failed", error);
    return Response.json({ error: "Could not send your application." }, { status: 503 });
  }
}
