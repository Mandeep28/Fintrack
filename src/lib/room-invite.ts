import crypto from "crypto";

function getInviteSecret(): string {
  const secret = process.env.NEXTAUTH_SECRET;
  if (!secret) {
    throw new Error("NEXTAUTH_SECRET must be configured for room invite tokens");
  }
  return secret;
}

export function generateRoomInviteToken(roomId: string): string {
  return crypto
    .createHmac("sha256", getInviteSecret())
    .update(`room-invite:${roomId}`)
    .digest("hex");
}

export function verifyRoomInviteToken(roomId: string, token: unknown): boolean {
  if (typeof token !== "string" || !token) return false;
  const expected = generateRoomInviteToken(roomId);
  const actualBuf = Buffer.from(token);
  const expectedBuf = Buffer.from(expected);
  if (actualBuf.length !== expectedBuf.length) return false;
  return crypto.timingSafeEqual(actualBuf, expectedBuf);
}
