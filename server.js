require("dotenv").config();
const { createServer } = require("http");
const { parse } = require("url");
const next = require("next");
const { Server } = require("socket.io");
const cron = require("node-cron");
const { decode } = require("next-auth/jwt");
const { PrismaClient } = require("@prisma/client");
const { PrismaPg } = require("@prisma/adapter-pg");
const pg = require("pg");

const dev = process.env.NODE_ENV !== "production";
const hostname = process.env.HOST || "localhost";
const port = parseInt(process.env.PORT || "3000", 10);
const app = next({ dev, hostname, port });
const handle = app.getRequestHandler();

const allowedOrigin = process.env.NEXTAUTH_URL || `http://${hostname}:${port}`;

const pool = process.env.DATABASE_URL
  ? new pg.Pool({ connectionString: process.env.DATABASE_URL })
  : null;
const prisma = pool ? new PrismaClient({ adapter: new PrismaPg(pool) }) : null;

function parseCookies(cookieHeader) {
  const cookies = {};
  if (!cookieHeader) return cookies;
  for (const part of cookieHeader.split(";")) {
    const idx = part.indexOf("=");
    if (idx === -1) continue;
    const key = part.slice(0, idx).trim();
    const val = decodeURIComponent(part.slice(idx + 1).trim());
    cookies[key] = val;
  }
  return cookies;
}

app.prepare().then(() => {
  const httpServer = createServer((req, res) => {
    const parsedUrl = parse(req.url, true);
    handle(req, res, parsedUrl);
  });

  const io = new Server(httpServer, {
    cors: {
      origin: allowedOrigin,
      methods: ["GET", "POST"],
      credentials: true,
    },
  });

  // Authenticate Socket.IO connections using NextAuth JWT session cookie
  io.use(async (socket, nextMiddleware) => {
    try {
      const secret = process.env.NEXTAUTH_SECRET;
      if (!secret) {
        return nextMiddleware(new Error("Server authentication misconfigured"));
      }
      const cookies = parseCookies(socket.handshake.headers.cookie);
      const sessionToken =
        cookies["__Secure-next-auth.session-token"] ||
        cookies["next-auth.session-token"];

      if (!sessionToken) {
        return nextMiddleware(new Error("Unauthorized: Missing session token"));
      }

      const decoded = await decode({ token: sessionToken, secret });
      if (!decoded || !decoded.id || decoded.status === "DEACTIVATED") {
        return nextMiddleware(new Error("Unauthorized: Invalid session"));
      }

      socket.data.userId = decoded.id;
      return nextMiddleware();
    } catch (_err) {
      return nextMiddleware(new Error("Unauthorized"));
    }
  });

  io.on("connection", (socket) => {
    socket.on("join-room", async (roomId) => {
      if (typeof roomId !== "string" || !roomId.trim()) return;
      if (prisma) {
        const membership = await prisma.roomMember.findUnique({
          where: {
            roomId_userId: {
              roomId,
              userId: socket.data.userId,
            },
          },
        });
        if (!membership) return;
      }
      socket.join(roomId);
    });

    socket.on("expense-added", (data) => {
      if (!data || typeof data.roomId !== "string") return;
      if (!socket.rooms.has(data.roomId)) return;
      io.to(data.roomId).emit("expense-added", { roomId: data.roomId });
    });

    socket.on("disconnect", () => {});
  });

  httpServer
    .once("error", (err) => {
      console.error(err);
      process.exit(1);
    })
    .listen(port, () => {
      console.log(`> Ready on http://${hostname}:${port}`);

      // Keep-alive DB cron: runs every 4 minutes to prevent serverless DB idle/stale state (5-min timeout)
      if (prisma) {
        const keepDbAlive = async () => {
          try {
            await prisma.user.findFirst({ select: { id: true } });
          } catch (err) {
            console.error("[DB Keep-Alive] Query failed:", err.message);
          }
        };

        // Warm up on boot and schedule every 4 minutes
        keepDbAlive();
        const dbKeepAliveTask = cron.schedule("*/4 * * * *", keepDbAlive);

        const shutdown = async () => {
          dbKeepAliveTask.stop();
          if (pool) await pool.end().catch(() => {});
          process.exit(0);
        };
        process.once("SIGINT", shutdown);
        process.once("SIGTERM", shutdown);
      }
    });
});
