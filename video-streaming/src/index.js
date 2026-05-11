import express from "express";
import http from "http";
import { MongoClient, ObjectId } from "mongodb"; // Import Mongo tools

const app = express();

// 1. Validation Logic
const requiredEnv = [
  "PORT",
  "VIDEO_STORAGE_HOST",
  "VIDEO_STORAGE_PORT",
  "DBHOST",
  "DBNAME",
];
requiredEnv.forEach((env) => {
  if (!process.env[env]) {
    throw new Error(`Please specify the environment variable ${env}.`);
  }
});

const { PORT, VIDEO_STORAGE_HOST, DBNAME, DBHOST } = process.env;
const VIDEO_STORAGE_PORT = parseInt(process.env.VIDEO_STORAGE_PORT);

async function main() {
  // 2. Connect to MongoDB
  const client = new MongoClient(DBHOST);
  await client.connect();
  const db = client.db(DBNAME);
  const videosCollection = db.collection("videos");

  console.log(`Connected to database: ${DBNAME}`);

  app.get("/", (req, res) => {
    res.send("Hello from the Video Streaming Gateway!");
  });

  app.get("/favicon.ico", (req, res) => res.status(204).end());

  // 3. The New Database-Driven Route
  app.get("/video", async (req, res) => {
    const videoId = new ObjectId(req.query.id);

    if (!videoId) {
      return res.status(400).send("Please specify a video ID (?id=...).");
    }

    try {
      // 4. Look up video metadata in MongoDB
      const videoRecord = await videosCollection.findOne({
        _id: videoId,
      });

      if (!videoRecord) {
        return res.status(404).send("Video not found in database.");
      }

      console.log(`Translated id ${videoId} to path ${videoRecord.videoPath}.`);

      // 5. Use the path found in the DB to talk to r2-storage
      const forwardRequest = http.request(
        {
          host: VIDEO_STORAGE_HOST,
          port: VIDEO_STORAGE_PORT,
          path: `/video?path=${videoRecord.videoPath}`, // video path is now retrieved from database
          method: "GET",
          headers: req.headers,
        },
        (forwardResponse) => {
          res.writeHead(forwardResponse.statusCode, forwardResponse.headers);
          forwardResponse.pipe(res);
        },
      );

      forwardRequest.on("error", (err) => {
        res.status(500).send("Storage service unavailable.");
      });

      req.pipe(forwardRequest);
    } catch (err) {
      console.error("Database error:", err);
      res.status(500).send("Error retrieving video metadata.");
    }
  });

  app.listen(PORT, () => {
    console.log(
      `Gateway Online. Connected to ${VIDEO_STORAGE_HOST}:${VIDEO_STORAGE_PORT}, how about here hmm? It's working, it really is`,
    );
  });
}

main().catch(console.error);
