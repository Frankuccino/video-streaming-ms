// seed.js
db = db.getSiblingDB("video-streaming"); // Ensure we are in the right DB
db.videos.drop(); // Clear old data

db.videos.insertOne({
  _id: ObjectId("5d9e690ad76fe06a3d7ae416"),
  videoPath: "SampleVideo_1280x720_1mb.mp4",
});

print(" FIXTURE: Database seeded successfully!");
