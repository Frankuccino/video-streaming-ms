# Video Streaming Microservices 🎥

## Project Overview

This project is a high-performance, containerized video streaming architecture built to demonstrate the power of decoupled microservices. By separating video metadata management from binary data streaming, the system achieves a scalable and maintainable foundation.

## 🎯 Evolution & Goals

- This repository is an ongoing project dedicated to mastering the microservice ecosystem. It serves as a practical sandbox for:

- Microservice Bootstrapping: Automating the "day-zero" setup of services, databases, and storage.

- Container Orchestration: Currently managing 3 distinct microservices—each packaged as a standalone image and running as a unified stack via Docker Compose; handling video metadata in **MongoDB** and streaming binary data from **Cloudflare R2 Storage**.

- Future-Proofing: Architected with a roadmap to migrate from local orchestration to a Kubernetes (K8s) cluster to handle production-grade scaling and service discovery.

## 🏗️ Current Milestone: The "Triple-Threat" Stack

We have successfully implemented and synchronized three core services:

1. Streaming Gateway (Node.js): A service that handles logic, ID validation, and metadata retrieval.

2. Storage Interface (R2-Storage): A dedicated layer for streaming binary video buffers directly from Cloudflare R2 (S3-compatible storage).

3. Metadata Service (MongoDB): An automated database that seeds itself on startup.

---

## 🚀 Tech Stack

- **Runtime:** Node.js (Express)
- **Database:** MongoDB (Official Image)
- **Storage:** Cloudflare R2 (S3-compatible)
- **Containerization:** Docker & Docker Compose
- **Database Driver:** Native MongoDB Driver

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
zsh reboot.sh
```

## 📖 How to Use

Once the services are healthy, the database is automatically populated with a test video record via the seed.js fixture.

Stream the Sample Video:
Open your browser and navigate to:
`http://localhost:4002/video?id=5d9e690ad76fe06a3d7ae416`

The system looks up the ID in MongoDB, retrieve the associated path, and stream the video buffer directly from R2 to your browser.

## 📂 Project Structure

```
├── db-fixtures/           # Automated DB initialization scripts
│   └── seed.js            # MongoDB seed data
├── video-streaming/       # Gateway/Metadata service
│   ├── Dockerfile
│   └── index.js
├── r2-storage/            # The R2 Interface Service
│   ├── Dockerfile
│   └── index.js           # Logic for S3/R2 GetObject requests
├── docker-compose.yml     # Service orchestration
├── reboot.sh              # Automation script (down -v && up)
└── .gitignore             # Protection for .env
```

## 🛡️ Development Tips

Resetting the Database: Because of the way `seed.js works`, it only runs on an empty database. The `reboot.sh` script handles this by running `docker compose down` , which wipes the volume and forces a fresh seed on the next start.

Terminal Cleanliness: All "connection ended" logs from MongoDB are suppressed. If you need to debug the database specifically, remove the `command: ["mongod", "--quiet"]` line from the docker-compose.yml.
