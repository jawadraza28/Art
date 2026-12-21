import { auth } from "@/lib/auth";
import { getBlockedUserIds } from "@/lib/blocking";
import { getDatabase } from "@/lib/mongodb";
import { type Filter, ObjectId } from "mongodb";

const listingKinds = [
  "Original",
  "Print",
  "Digital download",
  "Commission",
  "License",
] as const;

type ListingKind = (typeof listingKinds)[number];

type ListingDocument = {
  _id?: ObjectId;
  sellerId: string;
  postId: string;
  title: string;
  price: string;
  kind: ListingKind;
  description: string;
  status: "active" | "closed";
  createdAt: Date;
  updatedAt: Date;
};

function escapeRegex(value: string) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function isListingKind(value: unknown): value is ListingKind {
  return typeof value === "string" && listingKinds.includes(value as ListingKind);
}

export async function GET(request: Request) {
  const query = new URL(request.url).searchParams.get("q")?.trim().slice(0, 80);

  try {
    const [session, db] = await Promise.all([auth(), getDatabase()]);
    const filter: Filter<ListingDocument> = { status: "active" };
    if (session?.user?.id) {
      const blockedUserIds = await getBlockedUserIds(db, session.user.id);
      if (blockedUserIds.length) filter.sellerId = { $nin: blockedUserIds };
    }
    if (query) {
      filter.$or = [
        { title: { $regex: escapeRegex(query), $options: "i" } },
        { description: { $regex: escapeRegex(query), $options: "i" } },
        { kind: { $regex: escapeRegex(query), $options: "i" } },
      ];
    }

    const listings = await db
      .collection<ListingDocument>("market_listings")
      .find(filter)
      .sort({ updatedAt: -1 })
      .limit(60)
      .toArray();
    const postIds = listings
      .map((listing) => listing.postId)
      .filter(ObjectId.isValid)
      .map((id) => new ObjectId(id));
    const sellerIds = [...new Set(listings.map((listing) => listing.sellerId))];
    const [posts, sellers] = await Promise.all([
      postIds.length
        ? db.collection("posts").find({ _id: { $in: postIds } }).toArray()
        : Promise.resolve([]),
      sellerIds.length
        ? db.collection<{
            _id: ObjectId;
            googleId: string;
            name: string;
            handle: string;
            image?: string;
          }>("users")
            .find({ googleId: { $in: sellerIds } })
            .toArray()
        : Promise.resolve([]),
    ]);
    const postById = new Map(posts.map((post) => [post._id.toString(), post]));
    const sellerById = new Map(sellers.map((seller) => [seller.googleId, seller]));

    return Response.json(
      listings.flatMap((listing) => {
        if (!listing._id) throw new Error("Market listing is missing its ID.");
        const post = postById.get(listing.postId);
        const seller = sellerById.get(listing.sellerId);
        if (!post?.imageUrl || !seller) return [];
        return [
          {
            id: listing._id.toString(),
            postId: listing.postId,
            image: post.imageUrl,
            artworkCaption: post.caption ?? "",
            title: listing.title,
            price: listing.price,
            kind: listing.kind,
            description: listing.description,
            createdAt: listing.createdAt.toISOString(),
            isOwn: Boolean(session?.user?.id && listing.sellerId === session.user.id),
            seller: {
              id: seller._id.toString(),
              name: seller.name,
              handle: `@${seller.handle}`,
              avatar: seller.image ?? "",
            },
          },
        ];
      }),
    );
  } catch (error) {
    console.error("GET /api/market failed", error);
    return Response.json({ error: "Could not load the art market." }, { status: 503 });
  }
}

export async function POST(request: Request) {
  const session = await auth();
  if (!session?.user?.id) {
    return Response.json({ error: "Sign in to list artwork in the market." }, { status: 401 });
  }

  let input: {
    postId?: unknown;
    title?: unknown;
    price?: unknown;
    kind?: unknown;
    description?: unknown;
  };
  try {
    input = (await request.json()) as typeof input;
  } catch {
    return Response.json({ error: "Request body must be valid JSON." }, { status: 400 });
  }

  const postId = typeof input.postId === "string" ? input.postId : "";
  const title = typeof input.title === "string" ? input.title.trim() : "";
  const price = typeof input.price === "string" ? input.price.trim() : "";
  const description =
    typeof input.description === "string" ? input.description.trim() : "";
  if (!ObjectId.isValid(postId)) {
    return Response.json({ error: "Choose an artwork from your portfolio." }, { status: 400 });
  }
  if (!title || title.length > 100 || !price || price.length > 40) {
    return Response.json(
      { error: "Add a title (up to 100 characters) and a price (up to 40 characters)." },
      { status: 400 },
    );
  }
  if (!isListingKind(input.kind)) {
    return Response.json({ error: "Choose a valid listing type." }, { status: 400 });
  }
  if (description.length > 500) {
    return Response.json({ error: "Listing details must be 500 characters or fewer." }, { status: 400 });
  }

  try {
    const db = await getDatabase();
    const post = await db.collection("posts").findOne({
      _id: new ObjectId(postId),
      userId: session.user.id,
    });
    if (!post?.imageUrl) {
      return Response.json(
        { error: "Only artwork images from your own portfolio can be listed." },
        { status: 404 },
      );
    }

    const listings = db.collection<ListingDocument>("market_listings");
    await listings.createIndex({ sellerId: 1, postId: 1 }, { unique: true });
    await listings.updateOne(
      { sellerId: session.user.id, postId },
      {
        $set: {
          title,
          price,
          kind: input.kind,
          description,
          status: "active",
          updatedAt: new Date(),
        },
        $setOnInsert: { createdAt: new Date() },
      },
      { upsert: true },
    );
    const listing = await listings.findOne({
      sellerId: session.user.id,
      postId,
    });
    if (!listing?._id) throw new Error("Market listing was saved but could not be read back.");

    const seller = await db.collection("users").findOne({
      googleId: session.user.id,
    });
    if (!seller) throw new Error("Artist profile could not be loaded.");
    return Response.json(
      {
        id: listing._id.toString(),
        postId,
        image: post.imageUrl,
        artworkCaption: post.caption ?? "",
        title: listing.title,
        price: listing.price,
        kind: listing.kind,
        description: listing.description,
        createdAt: listing.createdAt.toISOString(),
        isOwn: true,
        seller: {
          id: seller._id.toString(),
          name: seller.name,
          handle: `@${seller.handle}`,
          avatar: seller.image ?? "",
        },
      },
      { status: 201 },
    );
  } catch (error) {
    console.error("POST /api/market failed", error);
    return Response.json({ error: "Could not publish this market listing." }, { status: 503 });
  }
}
