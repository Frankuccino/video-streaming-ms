import express from "express";
import {
  S3Client,
  GetObjectCommand,
  HeadObjectCommand,
} from "@aws-sdk/client-s3";

const app = express();

// Use the PORT provided by Docker (80), or fallback to 4001 for local testing
const PORT = process.env.PORT || 4000;
const R2_BUCKET_NAME = process.env.R2_BUCKET_NAME;
const R2_BUCKET_SAMPLE_FILE = process.env.R2_BUCKET_SAMPLE_FILE;

// Configure the R2 Client (S3 Compatible)
const s3 = new S3Client({
  region: "auto",
  endpoint: process.env.R2_ENDPOINT,
  credentials: {
    accessKeyId: process.env.R2_ACCESS_KEY_ID,
    secretAccessKey: process.env.R2_SECRET_ACCESS_KEY,
  },
  // Add this to handle DNS blips
  maxAttempts: 5, // The "Try again" count
  retryMode: "adaptive", // The "Smart timing" logic
});

app.use((req, res, next) => {
  console.log(`\n🔍 Incoming Route Detected: ${req.method} ${req.url}`);
  next();
});

app.get("/", (req, res) => {
  res.send("Hello from the R2 Cloud Storage");
});

app.get("/video", async (req, res) => {
  const videoPath = req.query.path;
  // Refactor the  R2_BUCKET_SAMPLE_FILE into the actual filename path, later will refactor to a MongoDB for id instead

  console.log(`Fetching video: ${videoPath} from bucket: ${R2_BUCKET_NAME}`);

  try {
    // 1. Fetch metadata first (to get Content-Length and Content-Type)
    const headCommand = new HeadObjectCommand({
      Bucket: R2_BUCKET_NAME,
      Key: videoPath,
    });
    const metadata = await s3.send(headCommand);

    // 2. Set the headers so the browser knows how to handle the stream
    res.writeHead(200, {
      "Content-Length": metadata.ContentLength,
      "Content-Type": metadata.ContentType || "video/mp4",
    });

    // 3. Fetch the actual video stream
    const getCommand = new GetObjectCommand({
      Bucket: R2_BUCKET_NAME,
      Key: videoPath,
    });

    const response = await s3.send(getCommand);

    // 4. Pipe the R2 stream directly to the Express response
    response.Body.pipe(res);
  } catch (err) {
    console.error("Error fetching from R2:", err);
    // If the file isn't found, R2 returns a 404. We pass that or a 500 to the user.
    res
      .status(err.$metadata?.httpStatusCode || 500)
      .send("Error fetching video.");
  }
});

app.listen(PORT, () => {
  console.log(
    `R2 Storage service (ESM) online on port ${PORT}, oopsie hello, hi`,
  );
});
