/**
 * Who made the game: edit this file and the About and Crew pages follow.
 *
 * The maker is shown big. Everyone in `crew` is shown as a small round picture.
 * Photos live in client/public/about/ . Put a file there (for example ravi.webp) and name it in `photo`.
 * A missing picture shows the person's initial instead, so nothing ever looks broken.
 */
export interface Person {
  name: string;
  role: string;
  photo?: string;
  link?: string;
}

export const ABOUT = {
  maker: { name: 'Ashwarya Pradhan', role: '', photo: '/about/me.webp', link: 'https://github.com/ASHWARYA-ALTER-EGO/Caughtya' } as Person,
  /** Leave empty to hide the line under the name. */
  bio: '',
  /** Shown as a "Write to us" button. Leave empty to hide it. */
  email: 'pradhanashwarya2122@gmail.com',
  crew: [
    { name: 'Advita', role: 'Contributor', photo: '/about/advita.webp' },
    { name: 'Kasmya', role: 'Contributor', photo: '/about/kasmya.webp' },
    { name: 'Amisha', role: 'Contributor', photo: '/about/amisha.webp' },
  ] as Person[],
};
