import express from "express";

const message = "So what do you see, when you change this message";

function setupHandlers(app) {
  // 1. Create a "watch" endpoint
  app.get("/reload-watch", (req, res) => {
    res.setHeader("Content-Type", "text/event-stream");
    res.setHeader("Cache-Control", "no-cache");
    res.setHeader("Connection", "keep-alive");
    // We don't send anything; we just keep the connection open.
  });

  app.get("/", (req, res) => {
    res.send(`
      <h1>Action Testing</h1>
      <p>This page only reloads when the server restarts!</p>
      <h1>${message}</h1>
      
      <script>
        // Connect to the watch endpoint
        const source = new EventSource('/reload-watch');
        
        // If the connection drops (server restart), reload the page
        source.onerror = () => {
          setTimeout(() => {
            location.reload();
          }, 200); // Short delay to let the server finish booting
        };
      </script>
    `);
  });
}

//
// Start the HTTP server.
//
function startHttpServer() {
  return new Promise((resolve) => {
    // Wrap in a promise so we can be notified when the server has started.
    const app = express();
    setupHandlers(app);

    const port = (process.env.PORT && parseInt(process.env.PORT)) || 3000;
    app.listen(port, () => {
      resolve(); // HTTP server is listening, resolve the promise.
    });
  });
}

//
// Application entry point.
//
function main() {
  console.log(`Sending this to browser: ${message}`);

  return startHttpServer();
}

main()
  .then(() => console.log("Microservice online."))
  .catch((err) => {
    console.error("Microservice failed to start.");
    console.error((err && err.stack) || err);
  });
