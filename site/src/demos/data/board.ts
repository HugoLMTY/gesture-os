import type { MastokLocale } from 'mastok'

/** The made-up view that travels between the screens of the scene. */
export function board(locale: MastokLocale) {
  const fr = locale === 'fr'
  return {
    title: fr ? 'Week-end à Lisbonne' : 'Weekend in Lisbon',
    dates: fr ? '14 – 16 mai · 4 personnes' : 'May 14 – 16 · 4 people',
    days: [
      {
        name: fr ? 'Vendredi' : 'Friday',
        items: fr
          ? [['09:40', 'Arrivée à l’aéroport'], ['12:30', 'Déjeuner à Alfama'], ['17:00', 'Tram 28'], ['20:00', 'Dîner au Bairro Alto']]
          : [['09:40', 'Land at the airport'], ['12:30', 'Lunch in Alfama'], ['17:00', 'Tram 28'], ['20:00', 'Dinner in Bairro Alto']],
      },
      {
        name: fr ? 'Samedi' : 'Saturday',
        items: fr
          ? [['10:00', 'Tour de Belém'], ['13:00', 'Marché de Ribeira'], ['16:00', 'LX Factory'], ['20:30', 'Soirée fado']]
          : [['10:00', 'Belém Tower'], ['13:00', 'Ribeira market'], ['16:00', 'LX Factory'], ['20:30', 'Fado night']],
      },
      {
        name: fr ? 'Dimanche' : 'Sunday',
        items: fr
          ? [['09:30', 'Train pour Sintra'], ['12:30', 'Déjeuner à Sintra'], ['15:00', 'Palais de Pena'], ['21:10', 'Vol retour']]
          : [['09:30', 'Train to Sintra'], ['12:30', 'Lunch in Sintra'], ['15:00', 'Pena Palace'], ['21:10', 'Flight home']],
      },
    ],
  }
}

/** A thumbnail of the board, as the sender of a real app would make one: the other screen shows it while the card comes in. */
export function boardThumbnail(style: CSSStyleDeclaration): string {
  const v = (name: string) => style.getPropertyValue(name).trim()
  const columns = [0, 1, 2]
    .map((i) => {
      const x = 18 + i * 98
      const chart = v(`--chart-${i + 1}`)
      return (
        `<rect x="${x}" y="62" width="88" height="8" rx="4" fill="${chart}"/>` +
        [0, 1, 2, 3].map((j) => `<rect x="${x}" y="${80 + j * 38}" width="88" height="30" rx="8" fill="${v('--muted')}"/>`).join('')
      )
    })
    .join('')
  const svg =
    `<svg xmlns="http://www.w3.org/2000/svg" width="320" height="240" viewBox="0 0 320 240">` +
    `<rect width="320" height="240" fill="${v('--card')}"/><rect x="18" y="22" width="170" height="16" rx="8" fill="${v('--foreground')}"/>` +
    `${columns}</svg>`
  return `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`
}
