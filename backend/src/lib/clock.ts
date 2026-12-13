/** Source of "now". Injected so tests can control time instead of waiting for it. */
export type Clock = () => Date;

export const systemClock: Clock = () => new Date();
