/** Runs the PDF engine off the interface thread, so saving a big file never freezes it. */
import { buildPdf } from './build';
import { inspectPdf } from './inspect';
import type { BuildInput } from './model';

export type EngineRequest =
  | { id: number; job: 'inspect'; bytes: Uint8Array; password?: string }
  | { id: number; job: 'build'; input: BuildInput };

export type EngineReply = { id: number; ok: true; value: unknown } | { id: number; ok: false; message: string };

self.onmessage = async (event: MessageEvent<EngineRequest>) => {
  const request = event.data;
  let reply: EngineReply;
  try {
    const value =
      request.job === 'inspect'
        ? await inspectPdf(request.bytes, request.password)
        : await buildPdf(request.input);
    reply = { id: request.id, ok: true, value };
  } catch (error) {
    reply = { id: request.id, ok: false, message: error instanceof Error ? error.message : String(error) };
  }
  self.postMessage(reply);
};
