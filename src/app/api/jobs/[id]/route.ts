import { auth } from "@/lib/auth";
import { getDatabase } from "@/lib/mongodb";
import { ObjectId } from "mongodb";

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  const session = await auth();
  if (!session?.user?.id) {
    return Response.json({ error: "Sign in to manage your job listings." }, { status: 401 });
  }

  const { id } = await context.params;
  if (!ObjectId.isValid(id)) {
    return Response.json({ error: "Job not found." }, { status: 404 });
  }

  let status: unknown;
  try {
    status = ((await request.json()) as { status?: unknown }).status;
  } catch {
    return Response.json({ error: "Request body must be valid JSON." }, { status: 400 });
  }
  if (status !== "closed") {
    return Response.json({ error: "Only closing a job listing is supported." }, { status: 400 });
  }

  try {
    const result = await (await getDatabase())
      .collection("jobs")
      .updateOne(
        { _id: new ObjectId(id), userId: session.user.id, status: "open" },
        { $set: { status: "closed", closedAt: new Date() } },
      );
    if (!result.matchedCount) {
      return Response.json(
        { error: "Open job not found or you do not own it." },
        { status: 404 },
      );
    }
    return Response.json({ status: "closed" });
  } catch (error) {
    console.error("PATCH /api/jobs/[id] failed", error);
    return Response.json({ error: "Could not close this job listing." }, { status: 503 });
  }
}
