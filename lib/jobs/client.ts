import { EventSchemas, Inngest } from "inngest";

type Events = {
  "devpulse/index.requested": { data: { runId: string; repoId: string } };
};

export const inngest = new Inngest({ id: "devpulse", schemas: new EventSchemas().fromRecord<Events>() });

// INNGEST_EVENT_KEY in production (set by the Inngest Vercel integration), INNGEST_DEV=1 with the local dev server.
export function isDurableJobsEnabled() {
  return Boolean(process.env.INNGEST_EVENT_KEY || process.env.INNGEST_DEV);
}
