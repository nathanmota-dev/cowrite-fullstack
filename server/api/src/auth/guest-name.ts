import { randomInt } from 'node:crypto'

/** Masculine nouns only, so every one agrees with "Anônimo". */
export const VGuestAnimals = [
  'Canguru',
  'Coelho',
  'Esquilo',
  'Falcão',
  'Gato',
  'Golfinho',
  'Jacaré',
  'Leão',
  'Lobo',
  'Macaco',
  'Ouriço',
  'Panda',
  'Pinguim',
  'Polvo',
  'Sapo',
  'Tatu',
  'Tigre',
  'Tucano',
  'Urso',
] as const

/**
 * Name of a guest who enters by a share link: "Coelho Anônimo".
 */
export function FGuestName(): string {
  return `${VGuestAnimals[randomInt(VGuestAnimals.length)]} Anônimo`
}
