import express from "express";
import path from "path";
import { createServer as createViteServer } from "vite";

interface PlaybackState {
  videoUrl: string;
  playing: boolean;
  currentTime: number;
  lastUpdated: number;
  issuerId: string;
}

interface PlaylistItem {
  id: string;
  title: string;
  url: string;
  addedBy: string;
}

// In-memory single-session store for Ece and Baran
let currentState: PlaybackState = {
  videoUrl: "https://www.youtube.com/watch?v=2Vv-BfVoq4g", // A beautiful romantic melody or default song
  playing: false,
  currentTime: 0,
  lastUpdated: Date.now(),
  issuerId: "server",
};

let playlist: PlaylistItem[] = [
  {
    id: "default-1",
    title: "Ed Sheeran - Perfect (Official Music Video)",
    url: "https://www.youtube.com/watch?v=2Vv-BfVoq4g",
    addedBy: "Sistem",
  },
  {
    id: "default-2",
    title: "Taylor Swift - Lover",
    url: "https://www.youtube.com/watch?v=8KOg6g7uD-4",
    addedBy: "Sistem",
  }
];

async function startServer() {
  const app = express();
  const PORT = 3000;

  app.use(express.json());

  // CORS or Security headers
  app.use((req, res, next) => {
    res.header("Access-Control-Allow-Origin", "*");
    res.header("Access-Control-Allow-Headers", "Origin, X-Requested-With, Content-Type, Accept");
    res.header("Access-Control-Allow-Methods", "GET, POST, DELETE, OPTIONS");
    next();
  });

  // API: Get Sync State
  app.get("/api/state", (req, res) => {
    res.json(currentState);
  });

  // API: Explicit Video Link Change (Starts the video for both immediately)
  app.post("/api/change-video", (req, res) => {
    const { videoUrl, issuerId } = req.body;
    if (!videoUrl) {
      res.status(400).json({ error: "videoUrl gereklidir." });
      return;
    }

    currentState = {
      videoUrl: videoUrl,
      playing: true,
      currentTime: 0,
      lastUpdated: Date.now(),
      issuerId: issuerId || "unknown",
    };

    res.json({ success: true, state: currentState });
  });

  // API: Update Sync Playback State (Only for currently active video URL)
  app.post("/api/state", (req, res) => {
    const { videoUrl, playing, currentTime, issuerId } = req.body;

    // CRITICAL: If the update is for an older/different video URL, IGNORE it.
    // This stops leftover event handlers of old videos from corrupting the new video state.
    if (videoUrl && videoUrl !== currentState.videoUrl) {
      res.json({ success: false, reason: "Stale video URL update ignored", state: currentState });
      return;
    }

    currentState = {
      videoUrl: currentState.videoUrl, // Keep current active video
      playing: typeof playing === "boolean" ? playing : currentState.playing,
      currentTime: typeof currentTime === "number" ? currentTime : currentState.currentTime,
      lastUpdated: Date.now(),
      issuerId: typeof issuerId === "string" ? issuerId : currentState.issuerId,
    };

    res.json({ success: true, state: currentState });
  });

  // API: Get Playlist
  app.get("/api/playlist", (req, res) => {
    res.json(playlist);
  });

  // API: Add to Playlist
  app.post("/api/playlist", (req, res) => {
    const { title, url, addedBy } = req.body;
    if (!url) {
      res.status(400).json({ error: "URL gereklidir." });
      return;
    }

    const newItem: PlaylistItem = {
      id: Math.random().toString(36).substring(2, 9),
      title: title || url,
      url: url,
      addedBy: addedBy || "Misafir",
    };

    playlist.push(newItem);
    res.json({ success: true, item: newItem, playlist });
  });

  // API: Delete from Playlist
  app.delete("/api/playlist/:id", (req, res) => {
    const { id } = req.params;
    playlist = playlist.filter((item) => item.id !== id);
    res.json({ success: true, playlist });
  });

  // API: Healthcheck
  app.get("/api/health", (req, res) => {
    res.json({ status: "ok", time: new Date().toISOString() });
  });

  // Serve static assets or use Vite dev server
  if (process.env.NODE_ENV !== "production") {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(process.cwd(), "dist");
    app.use(express.static(distPath));
    // Support SPA router fallback
    app.get("*", (req, res) => {
      res.sendFile(path.join(distPath, "index.html"));
    });
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`Ece & Baran Cinema Server running on http://localhost:${PORT}`);
  });
}

startServer();
