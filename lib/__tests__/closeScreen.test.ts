import { closeOrCourse } from '@/lib/closeScreen';

describe('closeOrCourse', () => {
  it('goes to the course tab when there is nothing to go back to', () => {
    const router = { back: jest.fn(), replace: jest.fn(), canGoBack: jest.fn(() => false) };
    closeOrCourse(router);
    expect(router.replace).toHaveBeenCalledTimes(1);
    expect(router.replace).toHaveBeenCalledWith('/(tabs)/course');
    expect(router.back).not.toHaveBeenCalled();
  });

  it('goes back when there is a history entry', () => {
    const router = { back: jest.fn(), replace: jest.fn(), canGoBack: jest.fn(() => true) };
    closeOrCourse(router);
    expect(router.back).toHaveBeenCalledTimes(1);
    expect(router.replace).not.toHaveBeenCalled();
  });

  it('goes back when the router has no canGoBack', () => {
    const router = { back: jest.fn(), replace: jest.fn() };
    closeOrCourse(router);
    expect(router.back).toHaveBeenCalledTimes(1);
    expect(router.replace).not.toHaveBeenCalled();
  });
});
