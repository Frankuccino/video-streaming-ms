import express from "express";
import { MongoClient } from "mongodb";
import amqp from "amqplib";

// 1. Configuration & Validation
const { DBHOST, DBNAME, PORT = 3000, RABBIT } = process.env;

if (!DBHOST || !DBNAME) {
  console.error(
    "❌ Critical Error: DBHOST or DBNAME not provided in environment.",
  );
  process.exit(1);
}

// 2. Database Connection Helper
async function getDatabase() {
  try {
    const client = await MongoClient.connect(DBHOST);
    console.log("✅ Connected to MongoDB");
    return client.db(DBNAME);
  } catch (err) {
    console.error("❌ Failed to connect to MongoDB:", err.message);
    throw err;
  }
}

// RabbitMQ Conection Helper
async function connectRabbit() {
  console.log(`Connecting to RabbitMQ server at ${RABBIT}`);
  try {
    const connection = await amqp.connect(RABBIT);
    console.log("🐇Succesfully Connected to RabbitMQ server");
    const channel = await connection.createChannel();
    console.log("Channel created successfully");
    return channel;
  } catch (err) {
    console.error("Error connecting to RabbitMQ");
    console.error(err.message);
    throw err;
  }
}

// 3. Application Setup
async function startServer() {
  const db = await getDatabase();
  const videosCollection = db.collection("videos");
  const messageChannel = await connectRabbit();

  await messageChannel.assertExchange("viewed", "fanout", { durable: true });
  const historyQueue = await messageChannel.assertQueue("history-queue", {
    durable: true,
  });
  await messageChannel.bindQueue(historyQueue.queue, "viewed", "");

  // --- CONSUMER LOGIC ---
  // This replaces the logic that used to be in the  POST /viewed route
  messageChannel.consume(historyQueue.queue, async (msg) => {
    if (msg !== null) {
      console.log("🐇 Received message from 'viewed' exchange");

      try {
        const parsedMsg = JSON.parse(msg.content.toString());

        // Save to Database
        await videosCollection.insertOne({
          videoPath: parsedMsg.videoPath,
          viewedAt: new Date(),
        });
        console.log(`🐇 History recorded via RabbitMQ: ${parsedMsg}`);

        // TELL RABBITMQ: "I got it, you can delete it now."
        messageChannel.ack(msg);
      } catch (error) {
        console.error("Failed to process message", err);
      }
    }
  });

  // --- END OF CONSUMER LOGIC ---

  const app = express();
  app.use(express.json());

  app.use((req, res, next) => {
    console.log(`\n🔍 Incoming Route Detected: ${req.method} ${req.url}`);
    next();
  });

  // --- Routes ---
  app.get("/", (req, res) => {
    res.send("Hello from the History Service!");
  });

  // Health check for Docker/Kubernetes
  app.get("/health", (req, res) => res.sendStatus(200));

  // ? Below is the route used for Synchronous Communication
  // app.post("/viewed", async (req, res) => {
  //   const { videoPath } = req.body;

  //   if (!videoPath) {
  //     return res.status(400).send("videoPath is required.");
  //   }

  //   try {
  //     await videosCollection.insertOne({ videoPath, viewedAt: new Date() });
  //     console.log(`🎬 History recorded: ${videoPath}`);
  //     res.sendStatus(201); // 201 Created is more semantic for POST
  //   } catch (err) {
  //     console.error(`Failed to record history for ${videoPath}`, err);
  //     res.sendStatus(500);
  //   }
  // });

  // Retrieve history
  app.get("/history", async (req, res) => {
    const skip = parseInt(req.query.skip) || 0;
    const limit = Math.min(parseInt(req.query.limit) || 10, 100); // Cap at 100 for safety

    try {
      const history = await videosCollection
        .find()
        .sort({ viewedAt: -1 }) // Show newest first
        .skip(skip)
        .limit(limit)
        .toArray();

      res.json({ history });
    } catch (err) {
      console.error("Error fetching history:", err);
      res.sendStatus(500);
    }
  });

  // --- Start Listening ---
  app.listen(PORT, () => {
    console.log(
      `🚀 History service online at http://localhost:${PORT}, do you see this live reload? I do, it's cool`,
    );
  });
}

// 4. Entry Point
startServer().catch((err) => {
  console.error("💀 Service startup failed:", err);
  process.exit(1);
});
