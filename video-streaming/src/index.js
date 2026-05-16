import express from "express";
import http from "http";
import { MongoClient, ObjectId } from "mongodb"; // Import Mongo tools
import amqp from "amqplib";
import { connect } from "http2";

const app = express();

// 1. Validation Logic
const requiredEnv = [
  "PORT",
  "VIDEO_STORAGE_HOST",
  "VIDEO_STORAGE_PORT",
  "DBHOST",
  "DBNAME",
  "RABBIT",
];
requiredEnv.forEach((env) => {
  if (!process.env[env]) {
    throw new Error(`Please specify the environment variable ${env}.`);
  }
});

const { PORT, VIDEO_STORAGE_HOST, DBNAME, DBHOST, RABBIT } = process.env;
const VIDEO_STORAGE_PORT = parseInt(process.env.VIDEO_STORAGE_PORT);

async function connectRabbit() {
  console.log(`Connecting to RabbitMQ server at ${RABBIT}`);
  try {
    const connection = await amqp.connect(RABBIT);
    console.log("🐇Succesfully Connected to RabbitMQ server");

    const channel = await connection.createChannel();
    console.log("🐇Channel created successfully");

    return channel;
  } catch (err) {
    console.error("Error connecting to RabbitMQ");
    console.error(err.message);
    throw err;
  }
}

function sendViewedMessage(messageChannel, videoPath) {
  console.log(`🐇Publishing message on "viewed" exchange for ${videoPath}`);
  const msg = { videoPath: videoPath };
  const jsonMsg = JSON.stringify(msg);

  // Syntax: channel.publish(exchange, routingKey, content)
  messageChannel.publish("viewed", "", Buffer.from(jsonMsg));
  // We are now using the viewed exchange, and the empty string as the routing key to indicate a fanout pattern

  // ? Below is the Synchronous with HTTP, Above is Asynchronous with AMQP
  // const postOptions = {
  //   method: "POST",
  //   headers: { "Content-Type": "application/json" },
  // };

  // const req = http.request("http://history/viewed", postOptions);

  // req.on("close", () => console.log(`Notified history: viewed ${videoPath}`));
  // req.on("error", (err) =>
  //   console.log("Failed to notify history service", err.message),
  // );

  // req.write(JSON.stringify({ videoPath }));
  // req.end();
}

async function main() {
  const client = new MongoClient(DBHOST);
  await client.connect();
  const db = client.db(DBNAME);
  const videosCollection = db.collection("videos");
  console.log(`Connected to database: ${DBNAME}`);

  const messageChannel = await connectRabbit();
  await messageChannel.assertExchange("viewed", "fanout", { durable: true });
  // await messageChannel.assertQueue("viewed", { durable: true });
  console.log("🐇Ready! Connected to RabbitMQ");

  // ---------------- Routes ----------------

  app.use((req, res, next) => {
    console.log(`\n🔍 Incoming Route Detected: ${req.method} ${req.url}`);
    next();
  });

  app.get("/", (req, res) => {
    res.send("Hello from the Video Streaming Gateway!");
  });

  app.get("/favicon.ico", (req, res) => res.status(204).end());

  // 3. The New Database-Driven Route
  app.get("/video", async (req, res) => {
    try {
      const videoId = new ObjectId(req.query.id);
      if (!videoId) {
        return res.status(400).send("Please specify a video ID (?id=...).");
      }
      // 4. Look up video metadata in MongoDB
      const videoRecord = await videosCollection.findOne({
        _id: videoId,
      });
      if (!videoRecord) {
        return res.status(404).send("Video not found in database.");
      }
      console.log(`Translated id ${videoId} to path ${videoRecord.videoPath}.`);

      if (!req.headers.range) {
        // This now triggers the RabbitMQ Publish!
        sendViewedMessage(messageChannel, videoRecord.videoPath);
      }

      // 5. Use the path found in the DB to talk to r2-storage
      const forwardRequest = http.request(
        {
          host: VIDEO_STORAGE_HOST,
          port: VIDEO_STORAGE_PORT,
          path: `/video?path=${encodeURIComponent(videoRecord.videoPath)}`, // video path is now retrieved from database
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
