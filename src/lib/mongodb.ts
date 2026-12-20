import { MongoClient, type Db } from "mongodb";

type MongoGlobals = typeof globalThis & {
  mongoClient?: MongoClient;
  mongoClientPromise?: Promise<MongoClient>;
};

const globalForMongo = globalThis as MongoGlobals;

export function getMongoClientPromise(): Promise<MongoClient> {
  const uri = process.env.MONGODB_URI;
  if (!uri) {
    throw new Error("MongoDB is not configured. Add MONGODB_URI to .env.local.");
  }

  if (!globalForMongo.mongoClient) {
    globalForMongo.mongoClient = new MongoClient(uri, {
      serverSelectionTimeoutMS: 8000,
    });
  }
  if (!globalForMongo.mongoClientPromise) {
    const client = globalForMongo.mongoClient;
    globalForMongo.mongoClientPromise = client.connect().catch((error: unknown) => {
      if (globalForMongo.mongoClient === client) {
        globalForMongo.mongoClient = undefined;
        globalForMongo.mongoClientPromise = undefined;
      }
      throw error;
    });
  }

  return globalForMongo.mongoClientPromise;
}

export async function getDatabase(): Promise<Db> {
  const client = await getMongoClientPromise();
  return client.db(process.env.MONGODB_DB || "atelier");
}
