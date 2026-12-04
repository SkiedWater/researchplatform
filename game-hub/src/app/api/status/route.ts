import { aiAvailable } from "@/lib/ai";

/** Lets the create screen know whether AI pools are switched on. */
export function GET() {
  return Response.json({ ai: aiAvailable() });
}
