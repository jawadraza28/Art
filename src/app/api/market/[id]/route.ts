import { auth } from "@/lib/auth";
import { getDatabase } from "@/lib/mongodb";
import { ObjectId } from "mongodb";

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  const session = await auth();
  if (!session?.user?.id) {
    return Response.json({ error: "Sign in to manage your listings." }, { status: 401 });
  }

  const { id } = await context.params;
  if (!ObjectId.isValid(id)) {
    return Response.json({ error: "Market listing not found." }, { status: 404 });
  }

  let status: unknown;
  try {
    status = ((await request.json()) as { status?: unknown }).status;
  } catch {
    return Response.json({ error: "Request body must be valid JSON." }, { status: 400 });
  }
  if (status !== "active" && status !== "closed") {
    return Response.json({ error: "Choose an active or closed listing status." }, { status: 400 });
  }

  try {
    const result = await (await getDatabase())
      .collection("market_listings")
      .updateOne(
        { _id: new ObjectId(id), sellerId: session.user.id },
        { $set: { status, updatedAt: new Date() } },
      );
    if (!result.matchedCount) {
      return Response.json(
        { error: "Market listing not found or you do not own it." },
        { status: 404 },
      );
    }
    return Response.json({ status });
  } catch (error) {
    console.error("PATCH /api/market/[id] failed", error);
    return Response.json({ error: "Could not update this market listing." }, { status: 503 });
  }
}
