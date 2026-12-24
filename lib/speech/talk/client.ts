import { TALK_MODELS, talkKey, type TalkModelChoice } from './config';
import { parseReply, TALK_REPLY_SCHEMA } from './reply';
import type { TalkMessage, TalkSystemBlock } from './prompt';
import type { TalkReply } from './types';

export interface TalkUsage { input: number; output: number; cacheRead: number; cacheWrite: number }
export type TalkFail = 'offline' | 'auth' | 'limit' | 'busy' | 'timeout' | 'bad' | 'aborted';
export type JsonResult<T> = { ok: true; reply: T; usage: TalkUsage } | { ok: false; kind: TalkFail };
export type TalkResult = JsonResult<TalkReply>;
// One schema-forced call: what the answer must look like, how long it may be and how it is read (null = wrong shape).
export interface JsonRequest<T> extends TalkRequest { schema: object; maxTokens: number; parse: (raw: unknown) => T | null }
export interface TalkRequest { model: TalkModelChoice; system: TalkSystemBlock[]; messages: TalkMessage[] }

const URL = 'https://api.anthropic.com/v1/messages';
const VERSION = '2026-10-21';
const TIMEOUT_MS = 20000;
const BUSY = [500, 502, 503, 504, 529];

type One<T> = { kind: 'done'; reply: T; usage: TalkUsage } | { kind: 'shape'; usage?: TalkUsage } | { kind: TalkFail };

const num = (v: unknown): number => (typeof v === 'number' ? v : 0);

async function callOnce<T>(req: JsonRequest<T>, key: string, f: typeof fetch, outer?: AbortSignal): Promise<One<T>> {
  const ctrl = new AbortController();
  let timedOut = false;
  const onOuter = () => ctrl.abort();
  if (outer) {
    if (outer.aborted) return { kind: 'aborted' };
    outer.addEventListener('abort', onOuter);
  }
  const timer = setTimeout(() => {
    timedOut = true;
    ctrl.abort();
  }, TIMEOUT_MS);
  try {
    const body = {
      model: TALK_MODELS[req.model],
      max_tokens: req.maxTokens,
      system: req.system,
      messages: req.messages,
      thinking: req.model === 'fast' ? { type: 'disabled' } : { type: 'between_tools' },
      output_config: { effort: 'low', format: { type: 'json_schema', schema: req.schema } },
    };
    let res: Response;
    try {
      res = await f(URL, {
        method: 'POST',
        headers: { 'content-type': 'application/json', 'x-api-key': key, 'anthropic-version': VERSION },
        body: JSON.stringify(body),
        signal: ctrl.signal,
      });
    } catch {
      if (timedOut) return { kind: 'timeout' };
      if (outer?.aborted) return { kind: 'aborted' };
      return { kind: 'offline' };
    }
    if (res.status === 401 || res.status === 403) return { kind: 'auth' };
    if (res.status === 429) return { kind: 'limit' };
    if (res.status === 400) {
      let msg = '';
      try {
        const j = (await res.json()) as { error?: { message?: unknown } };
        msg = typeof j?.error?.message === 'string' ? j.error.message : '';
      } catch {
        msg = '';
      }
      return { kind: /credit/i.test(msg) ? 'limit' : 'bad' };
    }
    if (BUSY.includes(res.status)) return { kind: 'busy' };
    if (res.status !== 200) return { kind: 'bad' };
    let j: { content?: { type?: string; text?: unknown }[]; stop_reason?: string; usage?: Record<string, unknown> };
    try {
      j = await res.json();
    } catch {
      return { kind: 'shape' };
    }
    const u = j.usage ?? {};
    const usage: TalkUsage = {
      input: num(u.input_tokens),
      output: num(u.output_tokens),
      cacheRead: num(u.cache_read_input_tokens),
      cacheWrite: num(u.cache_creation_input_tokens),
    };
    if (j.stop_reason === 'refusal' || j.stop_reason === 'max_tokens') return { kind: 'shape', usage };
    const block = Array.isArray(j.content) ? j.content.find((c) => c?.type === 'text') : undefined;
    const reply = req.parse(block?.text);
    if (!reply) return { kind: 'shape', usage };
    return { kind: 'done', reply, usage };
  } finally {
    clearTimeout(timer);
    outer?.removeEventListener('abort', onOuter);
  }
}

type SendOpts = { signal?: AbortSignal; fetchImpl?: typeof fetch };

// One call to the model. A wrong-shaped answer gets one retry; the key never leaves this module.
export async function sendJson<T>(req: JsonRequest<T>, opts?: SendOpts): Promise<JsonResult<T>> {
  const key = talkKey();
  if (!key) return { ok: false, kind: 'auth' };
  const f = opts?.fetchImpl ?? fetch;
  const total: TalkUsage = { input: 0, output: 0, cacheRead: 0, cacheWrite: 0 };
  const add = (u?: TalkUsage) => {
    if (!u) return;
    total.input += u.input;
    total.output += u.output;
    total.cacheRead += u.cacheRead;
    total.cacheWrite += u.cacheWrite;
  };
  for (let attempt = 0; attempt < 2; attempt++) {
    const r = await callOnce(req, key, f, opts?.signal);
    if (r.kind === 'done') {
      add(r.usage);
      return { ok: true, reply: r.reply, usage: total };
    }
    if (r.kind === 'shape') add(r.usage);
    if (r.kind !== 'shape') return { ok: false, kind: r.kind };
  }
  return { ok: false, kind: 'bad' };
}

// One turn to the AI partner.
export function sendTalk(req: TalkRequest, opts?: SendOpts): Promise<TalkResult> {
  return sendJson({ ...req, schema: TALK_REPLY_SCHEMA, maxTokens: 300, parse: parseReply }, opts);
}
