// rate limiting for the chat: how many messages has this student sent in the last minute?
// NOT a 'use server' file on purpose: 'use server' would let the BROWSER call recordChatMessage with ANY userId.
// Only server code (the /api/chat route) imports this, after it has checked who is signed in.
import { prisma } from '@/lib/prisma';

export const CHAT_LIMIT_PER_MINUTE = 10; // the max from the issue; this can be changed as we see fit
const WINDOW_MS = 60 * 1000;             // (JS time math uses ms)

// records this message, then returns true if the student is still within the limit, false if they're over it
export const recordChatMessage = async (userId: number): Promise<boolean> => {
  const now = new Date();                                      
  const windowStart = new Date(now.getTime() - WINDOW_MS);      // the moment exactly one minute ago

  await prisma.chatUsage.deleteMany({                           // housekeeping: old rows can never count again, so remove them
    where: { userId, createdAt: { lt: windowStart } },          // lt = "less than" = older than one minute ago
  });

  await prisma.chatUsage.create({                               // add a row for THIS message first...
    data: { userId, createdAt: now },                           // set createdAt ourselves so it uses the same clock as windowStart
  });

  const recent = await prisma.chatUsage.count({                 // ...THEN count, so this message is included in the count
    where: { userId, createdAt: { gte: windowStart } },         // gte = "greater than or equal" = within the last minute
  });                                                           // fast thanks to @@index([userId, createdAt]) in the schema

  return recent <= CHAT_LIMIT_PER_MINUTE;                       // 1st through 10th message → true; 11th+ → false
};