import app from "./app.js";
import "./queues/githubWebhookWorker.js";

const PORT = 5000;

app.listen(PORT, () => {
    console.log(`DevCollab server running at http://localhost:${PORT}`);
    console.log("GitHub webhook worker is running.");
});