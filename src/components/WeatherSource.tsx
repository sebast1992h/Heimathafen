/** Pflichtangabe von Open-Meteo (CC BY 4.0). Am Wanddisplay ohne Link, damit niemand die App verlässt. */
export function WeatherSource({ link }: { link: boolean }) {
  return <>Wetterdaten: {link ? <a href="https://open-meteo.com/" target="_blank" rel="noreferrer">Open-Meteo.com</a> : "Open-Meteo.com"} (CC BY 4.0)</>;
}
