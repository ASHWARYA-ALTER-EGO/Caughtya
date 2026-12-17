/**
 * Who made the game. Edit this file to change the About page: put your photo at client/public/about/me.webp
 * and each contributor's small picture at client/public/about/<name>.webp (a missing picture shows initials).
 */
export const ABOUT = {
  name: 'Ashwarya',
  role: 'Creator of Caughtya',
  bio: 'Caughtya began as a board game night that needed a way to play across a city. It is a hidden-movement chase for 2 to 12 players, made with care in London colours.',
  photo: '/about/me.webp',
  link: 'https://github.com/ASHWARYA-ALTER-EGO/Caughtya',
  contributors: [
    { name: 'Claude', role: 'Pair programmer', photo: '/about/claude.webp' },
  ] as Array<{ name: string; role: string; photo: string }>,
};
