/** Restaurant delivery estimate stored as text like "25-35 min" in restaurants.delivery_time. */
export const parseDeliveryWindow = (value: string | null | undefined) => {
  const m = (value || "").match(/(\d+)\s*[-–]\s*(\d+)/);
  return m ? { min: Number(m[1]), max: Number(m[2]) } : { min: 30, max: 45 };
};
export const deliveryWindowLabel = (min: number, max: number): string | null =>
  Number.isInteger(min) && Number.isInteger(max) && min >= 5 && max <= 120 && max > min ? `${min}-${max} min` : null;
