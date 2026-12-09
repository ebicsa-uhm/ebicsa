// Issue 39: the EBICSA logo, used by the launcher and both chat headers.
// TO SWAP THE LOGO: put your file in public/ and change CHAT_LOGO_SRC below (.png and .svg both work).
// If you save it as public/ebicsa-logo.svg, you don't need to change anything here.
import Image from 'next/image'; // Next.js's <img>: loads files from public/ and keeps the layout from jumping while it loads

export const CHAT_LOGO_SRC = '/ebicsa-logo.svg'; // "/" = the public/ folder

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