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
  const recommendationsQueue = await messageChannel.assertQueue(
    "recommendations-queue",
    { durable: true },
  );
  await messageChannel.bindQueue(recommendationsQueue.queue, "viewed", "");

  // --- CONSUMER LOGIC ---
  // This replaces the logic that used to be in the  POST /viewed route
  messageChannel.consume(recommendationsQueue.queue, async (msg) => {
    if (msg !== null) {
      console.log("🐇 Received message from 'viewed' exchange");

      try {
        const parsedMsg = JSON.parse(msg.content.toString());

        // Save to Database
        await videosCollection.insertOne({
          videoPath: parsedMsg.videoPath,
          watchedAt: new Date(),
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
    console.log(`\n🔍 Incoming Request Detected: ${req.method} ${req.url}`);
    next();
  });

  // --- Routes ---
  app.get("/", (req, res) => {
    res.send("Hello from the Recommendation Service!");
  });

  // Health check for Docker/Kubernetes
  app.get("/health", (req, res) => res.sendStatus(200));

  // --- Start Listening ---
  app.listen(PORT, () => {
    console.log(`🚀 Recommendation service online at http://localhost:${PORT}`);
  });
}

// 4. Entry Point
startServer().catch((err) => {
  console.error("💀 Service startup failed:", err);
  process.exit(1);
});
