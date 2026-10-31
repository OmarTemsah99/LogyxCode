import { useFokeraStore } from './useFokeraStore';

describe('useFokeraStore', () => {
  beforeEach(() => {
    useFokeraStore.setState({ activeFokeraId: null });
  });

  it('should have initial activeFokeraId as null', () => {
    const state = useFokeraStore.getState();
    expect(state.activeFokeraId).toBeNull();
  });

  it('should set activeFokeraId to a string identifier', () => {
    useFokeraStore.getState().setActiveFokeraId('fokera-node-1');
    expect(useFokeraStore.getState().activeFokeraId).toBe('fokera-node-1');
  });

  it('should reset activeFokeraId when set to null', () => {
    useFokeraStore.getState().setActiveFokeraId('fokera-node-1');
    expect(useFokeraStore.getState().activeFokeraId).toBe('fokera-node-1');

    useFokeraStore.getState().setActiveFokeraId(null);
    expect(useFokeraStore.getState().activeFokeraId).toBeNull();
  });

  it('should update activeFokeraId when switched to another node', () => {
    useFokeraStore.getState().setActiveFokeraId('fokera-1');
    useFokeraStore.getState().setActiveFokeraId('fokera-2');
    expect(useFokeraStore.getState().activeFokeraId).toBe('fokera-2');
  });
});
