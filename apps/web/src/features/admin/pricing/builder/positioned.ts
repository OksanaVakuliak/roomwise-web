export const positioned = <T>(items: readonly T[]) =>
  items.map((item, position) => ({ item, position }));
