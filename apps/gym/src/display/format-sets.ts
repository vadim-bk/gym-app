import type { Prescription, Quantity } from "@gym/core";

function formatQuantity(value: Quantity): string {
  if (value === null) return "—";
  if (typeof value === "number") return String(value);
  if (value.min === value.max) return String(value.min);
  return `${value.min}–${value.max}`;
}

function formatSet(weight: Quantity, reps: Quantity): string {
  return `${formatQuantity(weight)} × ${formatQuantity(reps)}`;
}

export function formatWorkingSetsLine(prescription: Prescription): string {
  const parts: string[] = [];
  for (const group of prescription.setGroups) {
    if (group.role !== "working") continue;
    const piece = formatSet(group.weight, group.reps);
    for (let index = 0; index < group.count; index += 1) {
      parts.push(piece);
    }
  }
  return parts.join(", ");
}