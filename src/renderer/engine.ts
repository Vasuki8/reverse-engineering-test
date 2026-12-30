import type { EngineReply, EngineRequest } from '../engine/engine.worker';
import type { BuildInput, InspectResult, PagePicture } from '../engine/model';
import { startWorker } from './embedded';

const worker = startWorker('engine.worker.js');
const waiting = new Map<number, { resolve(value: unknown): void; reject(error: Error): void }>();
let nextId = 1;

worker.onmessage = ({ data }: MessageEvent<EngineReply>) => {
  const entry = waiting.get(data.id);
  waiting.delete(data.id);
  if (data.ok) entry?.resolve(data.value);
  else entry?.reject(new Error(data.message));
};
worker.onerror = (event) => {
  for (const { reject } of waiting.values()) reject(new Error(event.message || 'The PDF engine stopped.'));
  waiting.clear();
};

type Job = EngineRequest extends infer R ? (R extends { id: number } ? Omit<R, 'id'> : never) : never;

const send = <T>(job: Job): Promise<T> =>
  new Promise<T>((resolve, reject) => {
    const id = nextId++;
    waiting.set(id, { resolve: resolve as (value: unknown) => void, reject });
    worker.postMessage({ ...job, id });
  });

export const inspect = (bytes: Uint8Array, password?: string): Promise<InspectResult> =>
  send({ job: 'inspect', bytes, password });

export const build = (input: BuildInput): Promise<Uint8Array> => send({ job: 'build', input });

export const picturesToPdf = (pictures: PagePicture[]): Promise<Uint8Array> => send({ job: 'pictures', pictures });
