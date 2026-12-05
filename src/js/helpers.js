// Browser ESM that Node also imports: no browser globals at module top level.
export function mapsLinks(address) {
  const q = encodeURIComponent(address);
  return {
    google: 'https://www.google.com/maps/search/?api=1&query=' + q,
    apple: 'https://maps.apple.com/?q=' + q,
  };
}
