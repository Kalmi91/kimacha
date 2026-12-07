describe('English card 5818 (perdón)', () => {
  it('shows "sorry" first, "pardon" stays as a further form', () => {
    const card = (require('@/data/words/en/a0.json') as { id: number; en: string }[]).find((c) => c.id === 5818);
    expect(card?.en).toBe('sorry / pardon');
  });
});
