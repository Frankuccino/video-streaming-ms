# Video Streaming Microservices 🎥

## Project Overview

This project is a high-performance, containerized video streaming architecture built to demonstrate the power of decoupled microservices. By separating video metadata management from binary data streaming, the system achieves a scalable and maintainable foundation.

⚙️ Configuration
The entire environment is orchestrated via Docker. You can view the full configuration here:
[docker-compose.yml](docker-compose.yml)

## 🎯 Evolution & Goals

- This repository is an ongoing project dedicated to mastering the microservice ecosystem. It serves as a practical sandbox for:

- Microservice Bootstrapping: Automating the "day-zero" setup of services, databases, and storage.

- Container Orchestration: Currently managing 3 distinct microservices—each packaged as a standalone image and running as a unified stack via Docker Compose; handling video metadata in **MongoDB** and streaming binary data from **Cloudflare R2 Storage**.

- Future-Proofing: Architected with a roadmap to migrate from local orchestration to a Kubernetes (K8s) cluster to handle production-grade scaling and service discovery.

## 🏗️ Current Milestone: Event-Driven Pub/Sub Architecture

We have evolved our system from a tightly coupled dual-service setup into a decoupled, asynchronous microservices mesh orchestrated by a message broker:

1. **Video Streaming Service (Gateway, Metadata Logic & Event Publisher)**
   - **The Brain:** Acts as the primary entry point for user requests and plays video metadata from MongoDB.
   - **The Publisher:** No longer triggers downstream services synchronously. Instead, the moment a video is successfully requested, it publishes a `viewed` event payload to the RabbitMQ Fanout Exchange and immediately finishes its job.

2. **R2-Storage Service (Blob Interface)**
   - **The Muscle:** A dedicated interface for Cloudflare R2 (S3-compatible blob storage). It accepts a filename/path from the Streaming Service, connects to the R2 bucket, and streams the binary video buffer back through the pipeline.

3. **History Service (Asynchronous AMQP Consumer)**
   - **The Auditor:** Subscribes to its own dedicated `history-queue` bound to the `viewed` exchange. It independently processes incoming event payloads to log a chronological playback history for users in its database.

4. **Recommendation Service (Asynchronous AMQP Consumer)**
   - **The Analyst:** Subscribes to its own dedicated `recommendations-queue` bound to the `viewed` exchange. It processes the exact same events simultaneously to update tracking metrics used for recommendation algorithms.

5. **RabbitMQ (Message Broker / Exchange Topology)**
   - **The Router:** Acts as the central nervous system. Its `viewed` fanout exchange receives a single message from the Streaming Service, duplicates it instantly, and broadcasts a copy to every bound service queue.

6. **MongoDB (Metadata Database)**
   - **The Ledger:** Stores documents containing video titles, descriptions, and—crucially—the mapping of IDs to their storage paths in the cloud.

---

## 🔄 The Decoupled "Request-to-Stream" & Event Lifecycle

1. **Client Request:** A user hits the streaming endpoint with a metadata ID: `GET /video?id=5d9e...`
2. **Metadata Resolution:** The Video Streaming Service queries MongoDB: _"Who is 5d9e...?"_
3. **Path Retrieval:** MongoDB returns the document containing the storage path: `{ "videoPath": "sample-movie.mp4" }`.
4. **Internal Handshake & Cloud Fetch:** The Video Streaming Service requests the bytes from the R2-Storage Service, which streams the binary data from the Cloudflare R2 Bucket back to the user's browser.
5. **Event Broadcast (Async):** Simultaneously, the Video Streaming Service fires an asynchronous payload to the RabbitMQ `viewed` exchange containing `{ "videoPath": "sample-movie.mp4" }`.
6. **Parallel Consumption:** The RabbitMQ fanout exchange duplicates the message and pushes it into both the `history-queue` and `recommendations-queue` at the exact same time. The History and Recommendation services ingest and process their respective copies concurrently without blocking the core video playback stream.

---

### 📡 New Feature: Event-Driven Communication

The system has been upgraded from synchronous HTTP calls to an **Asynchronous Message-Driven** architecture using **RabbitMQ**.

How it works:

1. **Video-Streaming (Producer)**: When a user requests a video, the service publishes a `viewed` message to a RabbitMQ exchange.

2. **RabbitMQ (Message Broker)**: Acts as the intermediary, holding messages in a durable queue named `viewed`.

3. **History Service (Consumer)**: Listens to the `viewed` queue and records the event in MongoDB at its own pace.

Benefits of this change:

- **Resilience**: The Video service no longer crashes if the History service is down.

- **Performance**: Faster response times for users as database writes are handled in the background.

- **Scalability**: We can easily add more services (like "Recommendations" or "Analytics") to listen to the same event without changing existing code.

---

## 🚀 Tech Stack

- **Runtime:** Node.js (Express)
- **Message Broker:** RabbitMQ (with `amqplib` client driver)
- **Database:** MongoDB (Official Image)
- **Database Driver:** Native MongoDB Driver
- **Storage:** Cloudflare R2 (S3-compatible)
- **Containerization:** Docker & Docker Compose (Targeted Dev/Prod Multi-stage builds)

---

## 🛠️ Key Features

- **Automated DB Seeding:** No manual setup required. Uses a "Magic Path" volume mapping to `/docker-entrypoint-initdb.d/` to initialize video metadata instantly on container startup.
- **Quiet Infrastructure:** Configured with the `--quiet` flag to keep your terminal focused on application logic rather than database connection heartbeats.
- **Decoupled Storage:** Application logic fetches video buffers on-demand from Cloudflare R2, ensuring the local containers remain lightweight.
- **Type-Safe Handling:** Implements consistent `ObjectId` conversion between the URL query parameters and the database layer.

---

## ⚙️ Setup & Installation

### 1. Environment Configuration

Create a `.env` file in the root directory and populate it with your Cloudflare R2 credentials:

```env
R2_ENDPOINT=your_cloudflare_endpoint
R2_ACCESS_KEY_ID=your_access_key
R2_SECRET_ACCESS_KEY=your_secret_key
R2_BUCKET_NAME=your-bucket-name
```

### 2. Launch the Stack

This project uses a custom automation script to ensure a clean state (wiping old volumes and rebuilding). Run:

```
docker compose up --build
```

or

```
zsh reboot.sh
```

in the root `/main` directory with the `docker-compose.yml`.

## 📖 How to Use

Once the services are healthy, the database is automatically populated with a test video record via the seed.js fixture.

Stream the Sample Video:
Open your browser and navigate to:
`http://localhost:4002/video?id=5d9e690ad76fe06a3d7ae416`

The system looks up the ID in MongoDB, retrieve the associated path, and stream the video buffer directly from R2 to your browser.

### Updated Logic Flow

The system looks up the video ID in MongoDB, retrieves the associated storage path, and performs two actions:

1. **Streaming**: It streams the video buffer directly from Cloudflare R2 to your browser.

2. **Event Emission**: It publishes a viewed message to RabbitMQ via the AMQP protocol. This allows the History Service to record the view asynchronously without slowing down the video playback.

## 📂 Project Structure

```
├── db-fixtures/           # Automated DB initialization scripts
│   └── seed.js            # MongoDB seed data
├── video-streaming/       # Gateway/Metadata service (Publishes events)
│   ├── src/
│   │   └── index.js       # Publishes 'viewed' exchange
│   ├── package.json       # Includes amqplib, nodemon --legacy-watch
│   ├── Dockerfile-dev
│   └── Dockerfile-prod
├── r2-storage/            # The R2 Interface Service
│   ├── src/
│   │   └── index.js       # Logic for S3/R2 GetObject requests
│   ├── package.json       # Includes amqplib, nodemon --legacy-watch
│   ├── Dockerfile-dev
│   └── Dockerfile-prod
├── history/               # The History Service (RabbitMQ Consumer)
│   ├── src/
│   │   └── index.js       # Consumes 'viewed' exchange, stores to DB
│   ├── package.json       # Includes amqplib, nodemon --legacy-watch
│   ├── Dockerfile-dev
│   └── Dockerfile-prod
├── recommendations/       # The Recommendation Service (RabbitMQ Consumer)
│   ├── src/
│   │   └── index.js       # Consumes 'viewed' exchange, updates videos log
│   ├── package.json       # Includes amqplib, nodemon --legacy-watch
│   ├── Dockerfile-dev
│   └── Dockerfile-prod
├── docker-compose.yml     # Service orchestration (Includes RabbitMQ broker)
├── reboot.sh              # Automation script (down -v && up)
└── .gitignore             # Protection for .env
```

## 🛡️ Development Tips

Resetting the Database: Because of the way `seed.js works`, it only runs on an empty database. The `reboot.sh` script handles this by running `docker compose down` , which wipes the volume and forces a fresh seed on the next start.

Terminal Cleanliness: All "connection ended" logs from MongoDB are suppressed. If you need to debug the database specifically, remove the `command: ["mongod", "--quiet"]` line from the docker-compose.yml.
