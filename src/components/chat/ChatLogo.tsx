// Issue 39: the EBICSA logo, used by the launcher and both chat headers.
// TO SWAP THE LOGO: replace public/ebicsa-logo-on-dark.svg (same name = no code change), or point CHAT_LOGO_SRC
// below at a different file in public/ (.png and .svg both work).
import Image from 'next/image'; // Next.js's <img>: loads files from public/ and keeps the layout from jumping while it loads

// the "on-dark" version (light green capsule): the widget only shows the logo on its dark green launcher and header.
// (public/ebicsa-logo.svg is the dark-capsule version, for light backgrounds like the Navbar or site icon)
export const CHAT_LOGO_SRC = '/ebicsa-logo-on-dark.svg'; // "/" = the public/ folder

type Props = {
  size: number; // width and height in pixels
};

const ChatLogo = ({ size }: Props) => (
  <Image
    src={CHAT_LOGO_SRC}
    width={size}
    height={size}
    alt=""                         // decorative: the buttons have aria-labels and the headers have text, so screen readers skip the image
    draggable={false}              // stop the browser's own "drag this picture" behavior, which stole presses on the launcher
    style={{
      objectFit: 'contain',        // a logo that isn't square still fits inside the box without being stretched
      pointerEvents: 'none',       // clicks and drags pass straight through the image to the button underneath
    }}
  />
);

export default ChatLogo;