/** Work that runs by itself, with nobody waiting for it. */
export type Job = () => Promise<void>;

/**
 * Runs work on a schedule. Inject this class and call `everyHour` in
 * `onModuleInit`. A job must be safe to run twice and to run late (API-14).
 * Tests use a fake that runs nothing by itself.
 */
export abstract class ScheduledJobs {
  /** `name` is the job's name in the database. Keep it once it is in use. */
  abstract everyHour(name: string, job: Job): void;
}
