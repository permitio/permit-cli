// Replays canned responses and records all I/O for tests and local previews.
import type { Fetch, Io, SlackPayload } from './slack.ts';

export const WEBHOOK = 'https://hooks.slack.com/services/T000/B000/planted';

export const RUNNER_ENV = {
  GITHUB_SERVER_URL: 'https://github.com',
  GITHUB_REPOSITORY: 'permitio/permit-cli',
  GITHUB_RUN_ID: '42',
  GITHUB_SHA: '0123456789abcdef0123456789abcdef01234567',
  GITHUB_REF_NAME: 'main',
};

export interface Recorded {
  readonly calls: { url: string; init: RequestInit }[];
  readonly sleeps: number[];
  readonly lines: string[];
}

/** An Io whose fetch answers each call with the next of `answers`, and records it all. */
export function recordingIo(
  env: Readonly<Record<string, string>>,
  answers: readonly (Response | Error)[] = [new Response('ok')],
): { io: Io; recorded: Recorded } {
  const recorded: Recorded = { calls: [], sleeps: [], lines: [] };
  let next = 0;
  const fetch: Fetch = (url, init) => {
    recorded.calls.push({ url: url.href, init });
    const answer = answers[Math.min(next, answers.length - 1)];
    next += 1;
    if (answer instanceof Error) {
      return Promise.reject(answer);
    }
    return Promise.resolve(answer ?? new Response('ok'));
  };
  return {
    io: {
      env,
      fetch,
      sleep: ms => {
        recorded.sleeps.push(ms);
        return Promise.resolve();
      },
      log: line => {
        recorded.lines.push(line);
      },
    },
    recorded,
  };
}

/** The JSON body of each post `recorded` saw. */
export function posted(recorded: Recorded): SlackPayload[] {
  return recorded.calls.map(call => JSON.parse(String(call.init.body)) as SlackPayload);
}
