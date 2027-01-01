/**
 * Entry point of the server: configures Express and Socket.IO, registers all
 * routes, connects to MongoDB and starts listening.
 */

import cookieParser from "cookie-parser";
import dotenv from "dotenv";
import express from "express";
import path from "node:path";
import cors from "cors";
import { fileURLToPath } from "node:url";

import { createServer } from "node:http";
import { connectDB } from "./lib/db.js";
import { startMediaJobs } from "./lib/media_jobs.js";
import { initializeSocket } from "./lib/socket.js";
import { getAllowedOrigins } from "./lib/cors.js";

import routeAuth from "./route/auth.js";
import profileRoutes from "./route/profile.js";
import mediaRoutes from "./route/media.js";
import routesMessages from "./route/messages.js";
import routesGroups from "./route/groups.js";
import routesFriends from "./route/friends.js";
import shopRoutes from "./route/shop.js";

// --- CONFIGURATIONS ---
dotenv.config();

const app = express();
const server = createServer(app);

// Node stops requests after 5 minutes by default. Large videos need longer on slow
// connections, so uploads may take up to 2 hours.
server.requestTimeout = 2 * 60 * 60 * 1000;

// __dirname does not exist in ES modules, so it is rebuilt here
const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Parse JSON bodies, cookies and form data
app.use(express.json());
app.use(cookieParser());
app.use(express.urlencoded({ extended: true }));

// Only known websites may call the API with the login cookie.
// Requests without an origin (same site, native tools) are allowed.
const allowedOrigins = getAllowedOrigins().filter(Boolean);

app.use(cors({
    origin: (origin, callback) => {
        if (!origin || allowedOrigins.includes(origin)) {
            return callback(null, true);
        }

        return callback(
            new Error(`Origin ${origin} not allowed by CORS`)
        );
    },
    credentials: true,
}));

// --- SOCKET.IO ---
initializeSocket(server);

// --- VARIABLES ---
const PORT = Number(process.env.PORT || 2205);
const HOST = process.env.HOST || "0.0.0.0";

// --- ROUTES ---
app.use("/api/auth", routeAuth);
app.use("/api/profile", profileRoutes);
app.use("/api/media", mediaRoutes);
app.use("/api/messages", routesMessages);
app.use("/api/groups", routesGroups);
app.use("/api/friends", routesFriends);
app.use("/api/shop", shopRoutes);

// --- HEALTH CHECK ---
app.get("/api/health", (_req, res) => {
    res.json({ status: "ok" });
});

// --- PRODUCTION FRONTEND ---
// In production this server also delivers the built client
if (process.env.NODE_ENV === "production") {
    const clientDist = path.resolve(__dirname, "../../client/dist");

    app.use(express.static(clientDist));

    // All other paths are handled by the React router.
    // Express 5 requires a name for wildcards, a plain "*" crashes on startup.
    app.get("/{*path}", (req, res, next) => {
        if (req.path.startsWith("/api/")) {
            return next();
        }

        res.sendFile(path.join(clientDist, "index.html"));
    });
}

// --- START SERVER ---
/** Connect to the database first, then accept requests. Exits if anything fails. */
async function startServer() {
    try {
        await connectDB();

        server.listen(PORT, HOST, () => {
            console.log(`Server listening on http://${HOST}:${PORT}`);
        });

        startMediaJobs();
    } catch (error) {
        console.error("Server startup failed:", error);
        process.exit(1);
    }
}

startServer();
