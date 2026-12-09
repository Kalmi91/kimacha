import { parseReply, TALK_REPLY_SCHEMA } from '../reply';

const good = { say: 'Bien. Ahora tú.', verdict: 'ok', done: false, newWords: [], err: null, memo: null };

describe('parseReply', () => {
  it('accepts a good shape, as object or JSON text', () => {
    expect(parseReply(good)).toEqual({ say: 'Bien. Ahora tú.', verdict: 'ok', done: false, newWords: [] });
    expect(parseReply(JSON.stringify(good))?.say).toBe('Bien. Ahora tú.');
  });
  it('rejects a missing or empty say', () => {
    expect(parseReply({ ...good, say: undefined })).toBeNull();
    expect(parseReply({ ...good, say: '   ' })).toBeNull();
  });
  it('rejects a bad verdict', () => {
    expect(parseReply({ ...good, verdict: 'great' })).toBeNull();
  });
  it('cuts a 401 character say to 400', () => {
    expect(parseReply({ ...good, say: 'a'.repeat(401) })?.say).toHaveLength(400);
  });
  it('keeps at most 3 valid newWords', () => {
    const w = { word: 'casa', gloss: 'house' };
    const r = parseReply({ ...good, newWords: [w, w, w, w, { word: '', gloss: 'x' }, null] });
    expect(r?.newWords).toHaveLength(3);
  });
  it('treats a missing done as false and a non-array newWords as empty', () => {
    const r = parseReply({ say: 'Hola', verdict: 'info', newWords: 'x' });
    expect(r?.done).toBe(false);
    expect(r?.newWords).toEqual([]);
  });
  it('accepts fix without err and gives no err', () => {
    const r = parseReply({ ...good, verdict: 'fix', err: null });
    expect(r?.verdict).toBe('fix');
    expect(r?.err).toBeUndefined();
  });
  it('keeps a complete err on fix, drops an incomplete one and one on ok', () => {
    const err = { wrong: 'yo es', meant: 'I am', correct: 'yo soy', why: 'ser' };
    expect(parseReply({ ...good, verdict: 'fix', err })?.err).toEqual(err);
    expect(parseReply({ ...good, verdict: 'fix', err: { ...err, why: '' } })?.err).toBeUndefined();
    expect(parseReply({ ...good, verdict: 'ok', err })?.err).toBeUndefined();
  });
  it('cuts the memo to 300 characters and ignores a non-string memo', () => {
    expect(parseReply({ ...good, verdict: 'info', memo: 'm'.repeat(350) })?.memo).toHaveLength(300);
    expect(parseReply({ ...good, memo: 5 })?.memo).toBeUndefined();
  });
  it('returns null for non-JSON text and non-objects', () => {
    expect(parseReply('not json')).toBeNull();
    expect(parseReply(42)).toBeNull();
    expect(parseReply(null)).toBeNull();
  });
  it('has a schema that closes every object', () => {
    expect(TALK_REPLY_SCHEMA.additionalProperties).toBe(false);
    expect(TALK_REPLY_SCHEMA.required).toContain('memo');
  });
});
