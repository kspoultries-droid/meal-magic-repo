export function restaurantHoursError(opening: string, closing: string): boolean {
  const valid = (time: string) => /^([01]\d|2[0-3]):[0-5]\d(:00)?$/.test(time);
  return !valid(opening) || !valid(closing) || opening.slice(0, 5) === closing.slice(0, 5);
}
