import { auth } from "@/lib/auth";
import { getBlockedUserIds } from "@/lib/blocking";
import { getDatabase } from "@/lib/mongodb";
import { type Filter, ObjectId } from "mongodb";

type JobDocument = {
  _id?: ObjectId;
  userId: string;
  userName: string;
  title: string;
  client: string;
  budget: string;
  type: string;
  skills: string[];
  description?: string;
  status: "open" | "closed";
  createdAt: Date;
};

type JobInput = {
  title?: unknown;
  client?: unknown;
  budget?: unknown;
  type?: unknown;
  skills?: unknown;
  description?: unknown;
};

function escapeRegex(value: string) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function serializeJob(
  job: JobDocument,
  userId?: string,
  applicationCount = 0,
  applied = false,
) {
  if (!job._id) throw new Error("Job document is missing its ID.");
  const hours = Math.max(
    1,
    Math.floor((Date.now() - new Date(job.createdAt).getTime()) / 3_600_000),
  );
  return {
    id: job._id.toString(),
    userId: job.userId,
    title: job.title,
    client: job.client,
    budget: job.budget,
    type: job.type,
    skills: job.skills ?? [],
    description: job.description ?? "",
    posted: hours < 24 ? `${hours}h ago` : `${Math.floor(hours / 24)}d ago`,
    isOwn: Boolean(userId && job.userId === userId),
    applicationCount,
    applied,
  };
}

export async function GET(request: Request) {
  const query = new URL(request.url).searchParams.get("q")?.trim().slice(0, 80);

  try {
    const [session, db] = await Promise.all([auth(), getDatabase()]);
    const filter: Filter<JobDocument> = { status: "open" };
    if (session?.user?.id) {
      const blockedUserIds = await getBlockedUserIds(db, session.user.id);
      if (blockedUserIds.length) filter.userId = { $nin: blockedUserIds };
    }
    if (query) {
      filter.$or = [
        { title: { $regex: escapeRegex(query), $options: "i" } },
        { client: { $regex: escapeRegex(query), $options: "i" } },
        { skills: { $regex: escapeRegex(query), $options: "i" } },
        { type: { $regex: escapeRegex(query), $options: "i" } },
      ];
    }
    const jobs = await db
      .collection<JobDocument>("jobs")
      .find(filter)
      .sort({ createdAt: -1 })
      .limit(50)
      .toArray();
    const ids = jobs.map((job) => job._id.toString());
    const [counts, appliedDocuments] = await Promise.all([
      ids.length
      ? await db
          .collection("job_applications")
          .aggregate<{ _id: string; count: number }>([
            { $match: { jobId: { $in: ids } } },
            { $group: { _id: "$jobId", count: { $sum: 1 } } },
          ])
          .toArray()
      : Promise.resolve([]),
      session?.user?.id
        ? db
            .collection<{ jobId: string }>("job_applications")
            .find({ userId: session.user.id })
            .project<{ jobId: string }>({ jobId: 1, _id: 0 })
            .toArray()
        : Promise.resolve([]),
    ]);
    const countByJob = new Map(counts.map(({ _id, count }) => [_id, count]));
    const appliedIds = new Set(appliedDocuments.map(({ jobId }) => jobId));
    return Response.json(
      jobs.map((job) =>
        serializeJob(
          job,
          session?.user?.id,
          countByJob.get(job._id.toString()) ?? 0,
          appliedIds.has(job._id.toString()),
        ),
      ),
    );
  } catch (error) {
    console.error("GET /api/jobs failed", error);
    return Response.json(
      { error: "Could not load jobs. Check the MongoDB connection." },
      { status: 503 },
    );
  }
}

export async function POST(request: Request) {
  const session = await auth();
  if (!session?.user?.id) {
    return Response.json({ error: "Sign in with Google to post a job." }, { status: 401 });
  }

  let input: JobInput;
  try {
    input = (await request.json()) as JobInput;
  } catch {
    return Response.json({ error: "Request body must be valid JSON." }, { status: 400 });
  }

  const title = typeof input.title === "string" ? input.title.trim() : "";
  const client = typeof input.client === "string" ? input.client.trim() : "";
  const budget = typeof input.budget === "string" ? input.budget.trim() : "";
  const type =
    typeof input.type === "string" && input.type.trim()
      ? input.type.trim().slice(0, 30)
      : "Freelance";
  const description =
    typeof input.description === "string" ? input.description.trim().slice(0, 1200) : "";
  const skills = Array.isArray(input.skills)
    ? input.skills
        .filter((skill): skill is string => typeof skill === "string")
        .map((skill) => skill.trim().slice(0, 40))
        .filter(Boolean)
        .slice(0, 6)
    : [];

  if (!title || !client || !budget) {
    return Response.json(
      { error: "A project title, client name, and budget are required." },
      { status: 400 },
    );
  }
  if (title.length > 100 || client.length > 80 || budget.length > 40) {
    return Response.json({ error: "One or more job fields are too long." }, { status: 400 });
  }

  try {
    const db = await getDatabase();
    const profile = await db
      .collection<{ name: string }>("users")
      .findOne({ googleId: session.user.id });
    if (!profile) {
      return Response.json({ error: "Artist profile not found." }, { status: 404 });
    }

    const jobs = db.collection<JobDocument>("jobs");
    const inserted = await jobs.insertOne({
      userId: session.user.id,
      userName: profile.name,
      title,
      client,
      budget,
      type,
      skills,
      description,
      status: "open",
      createdAt: new Date(),
    });
    const job = await jobs.findOne({ _id: inserted.insertedId });
    if (!job) throw new Error("Job was saved but could not be read back.");
    return Response.json(serializeJob(job, session.user.id), { status: 201 });
  } catch (error) {
    console.error("POST /api/jobs failed", error);
    return Response.json(
      { error: "Could not post this job. Check the MongoDB connection." },
      { status: 503 },
    );
  }
}
