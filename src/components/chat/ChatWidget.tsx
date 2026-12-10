// This component will be the *widget* itself, we will implement the real circular launcher, mini popup, then expanded view
'use client';

import { Button, Card, Form, InputGroup, Offcanvas } from "react-bootstrap";
import ChatMessage from "./ChatMessage";
import type { Message } from "./types"; //import type means this is only used for type checking; not importing something like a component or function
import { useEffect, useRef, useState } from "react"; // useRef = handle to a real page element, useEffect = run code after the page updates
import { ArrowDown, ArrowRight, ArrowsAngleContract, ArrowsAngleExpand, DashLg, XLg } from "react-bootstrap-icons";
import { getAssistantReply } from "./placeholderReplies";
import { MAX_USER_CHARS } from "./limits";
import { useSession } from "next-auth/react"; // Issue 39: tells the widget whether someone is signed in
import ChatLogo from "./ChatLogo"; // Issue 39: the EBICSA logo (launcher + both headers)
import styles from "./ChatWidget.module.css"; // the "Manoa green" theme + Issue 39 resize/drag styles


type ChatView = 'closed' | 'mini' | 'expanded'; // the only 3 views the widget can be in


const sampleMessages: Message[] = [
  { id: 1, role: 'assistant', text:"Aloha! Ask about a course or prerequisite whenever you're ready."},
]; //hmmm this is just an array version that simplifies the process of mapping messages

// makes a unique id for a new message (the current time in ms).
// outside the component so that the impure error doesn't pop up
const makeId = () => Date.now();

// how far (px) above the newest message the student must scroll before the "jump to latest" button appears
const JUMP_THRESHOLD = 80;

// Issue 39: which edge of the screen the chat sits on. The launcher decides (drag it to the other side to switch)
type Side = 'left' | 'right';

// Issue 39: expanded panel width limits, and where the chosen width is remembered between visits
const DEFAULT_PANEL_WIDTH = 400;                  // px: Bootstrap's normal panel width, used until the student drags it
const MIN_PANEL_WIDTH = 360;                      // px: narrower than this and the messages get cramped
const PANEL_WIDTH_KEY = 'ebicsa.chat.panelWidth'; // localStorage key; "ebicsa." prefix so it can't clash with other saved data
const RESIZE_STEP = 24;                           // px per arrow-key press on the resize handle

// keeps a width between the minimum and the window's width (the max), rounded to whole pixels
const clampWidth = (width: number) => Math.round(Math.min(Math.max(width, MIN_PANEL_WIDTH), window.innerWidth));

// the saved width, or the default when nothing valid is saved
const loadPanelWidth = (): number => {
  if (typeof window === 'undefined') return DEFAULT_PANEL_WIDTH;    // on the server there is no window/localStorage
  const saved = Number(window.localStorage.getItem(PANEL_WIDTH_KEY)); // getItem gives text or null; Number(null) is 0
  return saved >= MIN_PANEL_WIDTH ? saved : DEFAULT_PANEL_WIDTH;     // 0, NaN or a too-small value -> default
};

// Issue 39: the draggable launcher. It always rests on the left or right edge, some distance up from the bottom
type LauncherSpot = { side: Side; bottom: number };    // bottom = px from the bottom of the window
const LAUNCHER_SIZE = 58;                               // px: the leaf-shaped launcher is 3.625rem wide and tall
const EDGE_GAP = 16;                                    // px: space between the launcher/popup and the window's edges
const POPUP_GAP = 16;                                   // px: space between the launcher and the mini popup
const DRAG_THRESHOLD = 5;                               // px: moving less than this still counts as a click
const LAUNCHER_KEY = 'ebicsa.chat.launcher';            // localStorage key for the saved spot
const DEFAULT_SPOT: LauncherSpot = { side: 'right', bottom: EDGE_GAP }; // bottom-right corner, like before

// keeps the launcher fully on screen vertically, for a window that's `height` px tall
const clampBottom = (bottom: number, height: number) =>
  Math.round(Math.max(EDGE_GAP, Math.min(bottom, height - LAUNCHER_SIZE - EDGE_GAP)));

// the saved spot, or the default when nothing valid is saved
const loadLauncherSpot = (): LauncherSpot => {
  if (typeof window === 'undefined') return DEFAULT_SPOT;
  try {
    const saved: unknown = JSON.parse(window.localStorage.getItem(LAUNCHER_KEY) ?? 'null'); // text -> object; throws on junk text
    if (typeof saved === 'object' && saved !== null && 'side' in saved && 'bottom' in saved
      && (saved.side === 'left' || saved.side === 'right') && typeof saved.bottom === 'number') {
      return { side: saved.side, bottom: saved.bottom };
    }
  } catch {
    // junk in localStorage: ignore it and use the default
  }
  return DEFAULT_SPOT;
};




// one leaf shape (decoration only), reused at different sizes/rotations through the className
const Leaf = ({ className }: { className: string }) => (
  <svg aria-hidden="true" viewBox="0 0 40 40" className={`${styles.leaf} ${className}`}>
    <path d="M4 36C4 16 16 4 36 4c0 20-12 32-32 32z" />
  </svg>
);

// block body => { } instead of => ( ) because we need to run code (useState, messageList) before returning
const ChatWidget = () => {
  // Issue 39: 'loading' while Auth.js checks the cookie, then 'authenticated' or 'unauthenticated'
  const { status } = useSession();
  // view = the current value, setView = the function that changes it. starts as 'closed'
  // dont write view = 'mini' directly; React dont like that
  const [view, setView] = useState<ChatView>('closed');
  // Making changes that allow added messages to live in state
  const [messages, setMessages] = useState<Message[]>(sampleMessages); // the conversation which starts w/ current sample messsages
  const [draft, setDraft] = useState(''); // whatever is typed into our input box
  const [isTyping, setIsTyping] = useState(false); // true iff waiting for assistant to reply back (modify later when implementing real AI)
  // Issue 39: true while the expanded panel is sliding closed BECAUSE the student clicked "Shrink".
  // When the slide finishes (Offcanvas onExited below), we open the mini popup, so the two never overlap
  const [miniAfterClose, setMiniAfterClose] = useState(false);
  // Issue 39: where the launcher rests (left/right edge + px from the bottom). The mini popup and the
  // expanded panel open on the same side, so `side` comes from here
  const [launcherSpot, setLauncherSpot] = useState(loadLauncherSpot);
  const side = launcherSpot.side;
  // Issue 39: the launcher's position WHILE it's being dragged (px from the window's top-left), or null when it isn't
  const [dragPos, setDragPos] = useState<{ x: number; y: number } | null>(null);
  // Issue 39: the window's height, kept up to date so the launcher stays on screen after the window is resized
  const [viewportHeight, setViewportHeight] = useState(() => (typeof window === 'undefined' ? 0 : window.innerHeight));
  // Issue 39: the window's width, kept up to date so the expanded panel never ends up wider than the window
  const [viewportWidth, setViewportWidth] = useState(() => (typeof window === 'undefined' ? 0 : window.innerWidth));
  // Issue 39: the drag in progress: where the pointer went down, where inside the button it grabbed, and whether it really moved
  // x/y = the latest dragged position, kept HERE (not only in dragPos state) because state may not have redrawn yet when the pointer is released
  const launcherDrag = useRef<{ startX: number; startY: number; grabX: number; grabY: number; moved: boolean; x: number; y: number } | null>(null);
  // Issue 39: true right after a drag, so the click the browser fires on release doesn't also open/close the chat
  const suppressClick = useRef(false);
  // Issue 39: the expanded panel's width in px. Passing the FUNCTION loadPanelWidth (no ()) means React calls it once, on the first render
  const [panelWidth, setPanelWidth] = useState(loadPanelWidth);
  // the width actually shown: the saved width, but never wider than the window. panelWidth itself is left alone, so a
  // wide saved width comes back once the window is big again (the phone layout still uses the CSS full-width override)
  const shownWidth = Math.min(panelWidth, viewportWidth);
  // Issue 39: where a resize drag started. A ref, not state: it changes on every drag but shouldn't redraw anything by itself
  const dragStart = useRef<{ x: number; width: number } | null>(null);
  // which view's message list is scrolled up away from the newest message (shows the "jump to latest" button there),
  // or null. Remembering the VIEW (not just true/false) means switching views never leaves a stale button behind
  const [jumpView, setJumpView] = useState<ChatView | null>(null);
  // forget the jump button whenever the view changes (open, close, expand, shrink). Without this, a list that was scrolled
  // up when the chat closed shows the button for a split second on reopen, until the auto-scroll catches up.
  // Setting state DURING render like this is React's recommended way to reset state when something changes
  const [lastView, setLastView] = useState<ChatView>(view);
  if (view !== lastView) {
    setLastView(view);
    setJumpView(null);
  }


  // invisible divs at the very bottom of each conversation, so we can scroll to them. ONE PER VIEW: the mini popup now
  // stays on the page (hidden) to animate, so both can exist at once; a shared ref would point at whichever rendered last
  const miniBottomRef = useRef<HTMLDivElement>(null);
  const expandedBottomRef = useRef<HTMLDivElement>(null);

  // after React draws a new message / typing bubble / chips, or switches views, scroll the VISIBLE view to the bottom
  useEffect(() => {
    if (view === 'closed') return; // nothing visible to scroll
    const target = view === 'expanded' ? expandedBottomRef : miniBottomRef;
    target.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  }, [messages, isTyping, view]);


  //open mini popup whenever a link on the site points to "#chat"
  useEffect(() => {
    const openFromLink = () => {
      if (window.location.hash === '#chat') {
        setView('mini');
          // remove "#chat" from the address bar so clicking the same link again still works
          window.history.replaceState(null, '', window.location.pathname + window.location.search); // rewrites address bar w/o reloading the page. matters bc hashchange only runs when the hash *changes*. if #chat stayed in the URL, clicking the link a 2nd time would do nothing. 
      }
    };

    window.addEventListener('hashchange', openFromLink); //tells browser call openFromLink when hash changes
    return () => window.removeEventListener('hashchange', openFromLink); //cleanup function. react runs this if the widget is ever removed
  }, []); // the empty [] means to run the event once when the widget first shows up. it sets up the listener once instead of every re-render

  // Issue 39: re-check the launcher's position and the panel's width whenever the window is resized, so neither can end up off screen
  useEffect(() => {
    const onResize = () => {
      setViewportHeight(window.innerHeight);
      setViewportWidth(window.innerWidth);
    };
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize); // cleanup, same idea as the hashchange listener above
  }, []);

  //adds a user msg to the chat, then async allows us to put await inside which waits for the reply, then adds it to the arr
  const sendMessage = async (text: string) => {
    const trimmed = text.trim(); //removes spaces at the start/end, so "  " counts as empty
    if (trimmed === '' || isTyping) return; //ignore empty messages and don't send inputs when assistant is formulating reply

    const newMessage: Message = {id: makeId(), role: 'user', text: trimmed };
    const history = [...messages, newMessage]; //full conversation to send to AI

    setMessages((prev) => [...prev, newMessage]); //show user's message asap
    setIsTyping(true); //show the "typing..." message

    // try runs the code
    try { 
      const replyData = await getAssistantReply(history) //{ text, courses?, suggestions? }
      const reply: Message = {id: makeId(), role: 'assistant', ...replyData };  // ...replyData copies text/courses/suggestions in
      setMessages((prev) => [...prev, reply]); //show assisstant's reply asap
    } catch { //runs only if something in *try*, in this case getAssistantReply, throws an error... like no wifi or AI API is down
      const errReply: Message = {id: makeId(), role: 'assistant', text: "Sorry, we ran into an issue. Please wait and try again later." };
      setMessages((prev) => [...prev, errReply]);
    } finally { //always runs 
      setIsTyping(false); //this is so that "typing..." never gets stuck 
    }
  };

  // for above; why not messages.push(newMessage)? this is bc push modifies the existing array 
  // React decides whether to re-render by checking "is this a different array than before?" 
  // with push it's still the same array, so React thinks nothing changed and doesn't remake it


    // runs when the form is submitted (Enter key or clicking the send button)
  const handleSubmit = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault(); // stop the browser from reloading the page (default form behavior)
    sendMessage(draft);
    setDraft(''); // clear the input box
  };



  // JSX can be stored in a variable; built once here so both the mini popup and expanded panel can show {messageList}
  const messageList = messages.map((message) => (
    <ChatMessage key={message.id} role={message.role} text={message.text} courses={message.courses}/>
  ));

  const lastMessage = messages[messages.length - 1];
  const suggestionChips = !isTyping && lastMessage.suggestions && (
    <div className={styles.chips}>
      {lastMessage.suggestions.map((suggestion) => (
        <Button key={suggestion} variant="outline-success" className={styles.chip} onClick={() => sendMessage(suggestion)}>
          {suggestion}
        </Button>
      ))}
    </div>
  );

  // runs on every scroll of a message list: shows the "jump to latest" button once the student is more than
  // JUMP_THRESHOLD px above the newest message. scrollHeight = full list height, scrollTop = how far down it's scrolled,
  // clientHeight = the visible part; so the difference is the distance left to the bottom
  const handleConversationScroll = (event: React.UIEvent<HTMLElement>) => {
    const list = event.currentTarget;
    const awayFromBottom = list.scrollHeight - list.scrollTop - list.clientHeight > JUMP_THRESHOLD;
    setJumpView(awayFromBottom ? view : null); // React skips the re-render when the value didn't change
  };

  //adding up existing messages & "typing..." bubble while waiting for reply, then the little suggestion blobs after.
  // a function (not a variable) so each view gets its OWN bottom marker ref
  const conversation = (bottomRef: React.RefObject<HTMLDivElement | null>) => (
    <>
      {messageList}
      {isTyping && <ChatMessage role="assistant" text="EBICSA is typing..."></ChatMessage>}
      {suggestionChips}
      {/* "jump to latest": pinned (sticky) to the bottom of the visible messages while the student has scrolled up */}
      {jumpView === view && (
        <div className={styles.jumpWrap}>
          <button
            type="button"
            className={styles.jumpBtn}
            aria-label="Jump to the latest messages"
            onClick={() => bottomRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' })} // the scroll event then hides it
          >
            <ArrowDown size={18}/>
          </button>
        </div>
      )}
      <div ref={bottomRef}/>  {/* invisible marker at the bottom; we scroll this into view */}
    </>
  );


  // this is the input box & send button, stored in a var so both the mini popup and expanded view can use it
  const inputBox = (
    <Form onSubmit ={handleSubmit}>
      <InputGroup className={styles.inputBar}> {/* the dark green pill holding the text box and the send button */}
        <Form.Control
          className={styles.input}
          placeholder="Ask about a course or prerequisite..." 
          aria-label="Message the chat assistant" 
          value={draft} 
          maxLength={MAX_USER_CHARS} // the browser itself stops typing/pasting past this many characters
          onChange={(event) => setDraft(event.target.value)} // onChange={. . .} means that on every keystroke, draft is updated to what's in the box. event.target is the input element, and .value is its current text
        />
        <Button type="submit" variant="success" className={styles.sendBtn} aria-label="Send message" disabled={draft.trim() === '' || isTyping}> {/* the disabled={} greys out button when box is empty AND when assistant is typing a response*/}
          <ArrowRight/>
        </Button>
      </InputGroup>
      {/* only show the counter once they're 80% of the way to the limit, so it doesn't clutter normal use */}
      {draft.length > MAX_USER_CHARS * 0.8 && (
        <Form.Text className={`${styles.counter} ${draft.length >= MAX_USER_CHARS ? 'text-danger' : 'text-muted'}`}>
          {draft.length}/{MAX_USER_CHARS} characters
        </Form.Text>
      )}

    </Form>
  );

  // the gradient header, shared by the mini popup and the expanded panel. Only the first button differs between views
  const headerContent = (sizeButton: React.ReactNode) => (
    <>
      <Leaf className={styles.leafHeaderA} />
      <Leaf className={styles.leafHeaderB} />
      {/* the EBICSA logo (capsule + leaves), the version made for dark backgrounds. The box is narrower than the image
          because the artwork only fills the middle of its square canvas, so the title keeps its room */}
      <div className={styles.headerLogo}><ChatLogo size={56}/></div>
      <div className={styles.titleBlock}>
        <div className={styles.title}>Ask EBICSA</div>
        <div className={styles.subtitle}>your ICS advising assistant</div>
      </div>
      <div className={styles.headerButtons}>
        {sizeButton}
        <Button className={styles.headerBtn} variant="outline-light" aria-label="Minimize chat" onClick={() => setView('closed')}>
          <DashLg />
        </Button>
      </div>
      {/* the wavy bottom edge that cuts into the light chat area */}
      <svg className={styles.wave} aria-hidden="true" viewBox="0 0 360 24" preserveAspectRatio="none">
        <path d="M0 24V10c60-16 120 14 190 4s120-14 170-2v12z" />
      </svg>
    </>
  );

  // ---------- Issue 39: resizing the expanded panel ----------

  // sets the width AND remembers it for the next visit
  const commitWidth = (width: number) => {
    const clamped = clampWidth(width);
    setPanelWidth(clamped);
    window.localStorage.setItem(PANEL_WIDTH_KEY, String(clamped)); // localStorage only stores text
  };

  // double-click or Home key: back to the default width, and forget the saved one
  const resetWidth = () => {
    setPanelWidth(DEFAULT_PANEL_WIDTH);
    window.localStorage.removeItem(PANEL_WIDTH_KEY);
  };

  // pointer = mouse, finger, or pen. setPointerCapture keeps sending moves to the handle even if the pointer slides off it
  const handleResizeStart = (event: React.PointerEvent<HTMLDivElement>) => {
    event.currentTarget.setPointerCapture(event.pointerId);
    // clientX = pointer's distance from the window's left edge. Start from the width ON SCREEN, which can be less than the saved one
    dragStart.current = { x: event.clientX, width: shownWidth };
  };

  const handleResizeMove = (event: React.PointerEvent<HTMLDivElement>) => {
    if (!dragStart.current) return;                            // not dragging, just hovering: ignore
    const moved = event.clientX - dragStart.current.x;          // + = moved right, - = moved left
    // panel on the right: dragging its edge LEFT (toward the page) makes it wider. Panel on the left: dragging RIGHT does
    const width = side === 'right' ? dragStart.current.width - moved : dragStart.current.width + moved;
    setPanelWidth(clampWidth(width));                           // update the screen while dragging; save once at the end
  };

  const handleResizeEnd = () => {
    if (!dragStart.current) return;
    dragStart.current = null;
    commitWidth(panelWidth); // the drag is over: remember where it ended
  };

  // keyboard: the arrow pointing toward the page makes it wider, the other narrower, Home resets
  const handleResizeKey = (event: React.KeyboardEvent<HTMLDivElement>) => {
    const wider = side === 'right' ? 'ArrowLeft' : 'ArrowRight';
    const narrower = side === 'right' ? 'ArrowRight' : 'ArrowLeft';
    if (event.key === wider) commitWidth(shownWidth + RESIZE_STEP);
    else if (event.key === narrower) commitWidth(shownWidth - RESIZE_STEP);
    else if (event.key === 'Home') resetWidth();
    else return;            // any other key (Tab, letters...): leave it alone
    event.preventDefault(); // stop the arrow keys from also scrolling the page
  };

  // ---------- Issue 39: dragging the launcher ----------

  const handleLauncherDown = (event: React.PointerEvent<HTMLButtonElement>) => {
    suppressClick.current = false;                                // a fresh press: forget any earlier drag
    const box = event.currentTarget.getBoundingClientRect();     // the button's current position and size on screen
    event.currentTarget.setPointerCapture(event.pointerId);      // keep getting moves even if the pointer outruns the button
    launcherDrag.current = {
      startX: event.clientX, startY: event.clientY,
      grabX: event.clientX - box.left, grabY: event.clientY - box.top, // where inside the button it was grabbed, so it doesn't jump
      moved: false,
      x: box.left, y: box.top,                                    // starts where the button already is
    };
  };

  const handleLauncherMove = (event: React.PointerEvent<HTMLButtonElement>) => {
    const drag = launcherDrag.current;
    if (!drag) return;                                            // not pressed: just hovering
    // Math.hypot = straight-line distance. Tiny wobbles during a click don't count as a drag
    if (!drag.moved && Math.hypot(event.clientX - drag.startX, event.clientY - drag.startY) < DRAG_THRESHOLD) return;
    drag.moved = true;
    // follow the pointer, but never leave the window
    drag.x = Math.min(Math.max(event.clientX - drag.grabX, 0), window.innerWidth - LAUNCHER_SIZE);
    drag.y = Math.min(Math.max(event.clientY - drag.grabY, 0), window.innerHeight - LAUNCHER_SIZE);
    setDragPos({ x: drag.x, y: drag.y });                         // state = what's drawn; the ref = what release uses
  };

  const handleLauncherUp = () => {
    const drag = launcherDrag.current;
    launcherDrag.current = null;
    if (!drag?.moved) return;                                     // it was a click: onClick handles it
    suppressClick.current = true;                                 // the browser still fires a click on release: ignore that one
    // snap to whichever edge the button's center is closer to. Uses the REF's x/y, which is always up to date
    const newSide: Side = drag.x + LAUNCHER_SIZE / 2 < window.innerWidth / 2 ? 'left' : 'right';
    const spot = { side: newSide, bottom: clampBottom(window.innerHeight - drag.y - LAUNCHER_SIZE, window.innerHeight) };
    setLauncherSpot(spot);
    setDragPos(null);
    window.localStorage.setItem(LAUNCHER_KEY, JSON.stringify(spot)); // object -> text, since localStorage only stores text
  };

  const handleLauncherCancel = () => {                            // e.g. the phone took over the touch: drop the drag
    launcherDrag.current = null;
    setDragPos(null);
  };

  // where things go on screen, recomputed every render (so a window resize moves them back on screen)
  const launcherBottom = clampBottom(launcherSpot.bottom, viewportHeight);
  const launcherTop = viewportHeight - launcherBottom - LAUNCHER_SIZE;  // px from the top of the window
  const edge = side === 'left' ? { left: EDGE_GAP } : { right: EDGE_GAP };
  // while dragging, the button follows the pointer; otherwise it rests on its edge
  const launcherPosition: React.CSSProperties = dragPos ? { left: dragPos.x, top: dragPos.y } : { ...edge, bottom: launcherBottom };
  // the mini popup opens above the launcher when the launcher is in the bottom half of the window, below it otherwise
  const popupAbove = launcherTop + LAUNCHER_SIZE / 2 > viewportHeight / 2;
  const popupRoom = (popupAbove ? launcherTop : launcherBottom) - POPUP_GAP - EDGE_GAP; // px of space it can use
  const popupPosition: React.CSSProperties = {
    ...edge,
    ...(popupAbove ? { bottom: launcherBottom + LAUNCHER_SIZE + POPUP_GAP } : { top: launcherTop + LAUNCHER_SIZE + POPUP_GAP }),
    maxHeight: popupRoom, // never taller than the space it has, so it can't go off screen
    transformOrigin: `${popupAbove ? 'bottom' : 'top'} ${side}`, // the pop-in animation grows out of the launcher's corner
  };

  // Issue 39: signed-out visitors can't use the chat (/api/chat answers 401), so render nothing at all.
  // This MUST come after every useState/useEffect above: React needs the same hooks to run in the
  // same order on every render, so returning early ABOVE them would crash the widget once the student signs in
  if (status !== 'authenticated') return null;

  // The <> </> (a Fragment) groups the popup, panel, and launcher together, because a component
  // can only return one thing. Unlike a <div>, it adds nothing extra to the page's HTML/CSS styles
  return (
    <>
      {/*--- Mini Popup HERE ---*/}
      {/* stays on the page while closed (hidden by CSS) so it can animate in AND out; removed only while expanded.
          panelOpen = the "open" look; without it .panel is invisible and skipped by Tab and screen readers */}
      {view !== 'expanded' && (
        <Card
          className={`position-fixed ${styles.theme} ${styles.panel} ${view === 'mini' ? styles.panelOpen : ''}`}
          style={{ maxWidth: `calc(100vw - ${2 * EDGE_GAP}px)`, ...popupPosition }} // Issue 39: position follows the launcher
        >
          <Leaf className={styles.leafBodyA} />
          <Leaf className={styles.leafBodyB} />
          <Card.Header className={styles.header}>
            {headerContent(
              <Button className={styles.headerBtn} variant="outline-light" aria-label="Expand chat" onClick={() => setView('expanded')}>
                <ArrowsAngleExpand />
              </Button>
            )}
          </Card.Header>
          <Card.Body className={styles.messages} onScroll={handleConversationScroll}>
            {conversation(miniBottomRef)}
          </Card.Body>
          <Card.Footer className={styles.footer}>{inputBox}</Card.Footer>
        </Card>
      )}

      {/*--- Expanded Panel HERE ---*/}
      <Offcanvas
        show={view === 'expanded'}
        onHide={() => setView('closed')}
        placement={side === 'right' ? 'end' : 'start'} // Issue 39: 'end' = slides in from the right, 'start' = from the left
        className={`${styles.theme} ${styles.expanded}`}
        aria-label="Ask EBICSA chat" // the header title is a plain div now, so name the panel for screen readers here
        // Issue 39: Bootstrap reads the panel width from this CSS variable. "as React.CSSProperties" because
        // TypeScript's style type doesn't list custom --variables
        style={{ '--bs-offcanvas-width': `${shownWidth}px` } as React.CSSProperties}
        // runs once the slide-IN animation has finished. The auto-scroll effect fires while the panel is still sliding in,
        // when Bootstrap still has its contents hidden, so the browser ignores it; this scrolls to the newest message for real
        onEntered={() => expandedBottomRef.current?.scrollIntoView({ block: 'end' })}
        // Issue 39: runs once the slide-out animation has FINISHED. Only opens the mini popup if Shrink asked for it,
        // so closing with Minimize, the X, or Esc still just closes
        onExited={() => {
          if (miniAfterClose) {
            setMiniAfterClose(false);
            setView('mini');
          }
        }}
      >
        {/* Issue 39: drag handle on the panel's INNER edge (the side facing the page) */}
        <div
          role="separator"                // screen readers announce it as a divider
          aria-orientation="vertical"
          aria-label="Resize chat panel"
          aria-valuenow={shownWidth}
          // min/max = the same limits clampWidth enforces. Math.min keeps min <= max on a window narrower than 360px
          aria-valuemin={Math.min(MIN_PANEL_WIDTH, viewportWidth)}
          aria-valuemax={viewportWidth}
          tabIndex={0}                    // Tab can focus it, so arrow keys can resize without a mouse
          className={`${styles.resizeHandle} ${side === 'right' ? styles.handleOnLeft : styles.handleOnRight}`}
          onPointerDown={handleResizeStart}
          onPointerMove={handleResizeMove}
          onPointerUp={handleResizeEnd}
          onPointerCancel={handleResizeEnd} // e.g. the phone takes over the touch: still end the drag cleanly
          onDoubleClick={resetWidth}
          onKeyDown={handleResizeKey}
        />
        <Offcanvas.Header className={styles.header}>
          {headerContent(
            // Issue 39: Shrink closes the panel FIRST; onExited above opens the mini popup once the slide-out finishes
            <Button className={styles.headerBtn} variant="outline-light" aria-label="Shrink chat" onClick={() => { setMiniAfterClose(true); setView('closed'); }}>
              <ArrowsAngleContract />
            </Button>
          )}
        </Offcanvas.Header>
        {/* d-flex flex-column stacks messages and input vertically */}
        <Offcanvas.Body className="d-flex flex-column">
          <div className={styles.messagesExpanded} onScroll={handleConversationScroll}>{conversation(expandedBottomRef)}</div>
          <div className={styles.footerExpanded}>{inputBox}</div>
        </Offcanvas.Body>
      </Offcanvas>

      {/*--- Round Launcher Button HERE ---*/}
      {view !== 'expanded' && (
        <Button
          variant="success"
          // leaf-shaped gradient button; launcherLeft mirrors the leaf when it sits on the left edge
          className={`${styles.theme} ${styles.launcher} ${side === 'left' ? styles.launcherLeft : ''}`}
          style={{ width: LAUNCHER_SIZE, height: LAUNCHER_SIZE, ...launcherPosition }} // Issue 39: size + position (it's draggable)
          aria-label={view === 'closed' ? 'Open chat assistant' : 'Close chat assistant'} // screen reader label changes depending on the view
          onPointerDown={handleLauncherDown} // Issue 39: drag to move it
          onPointerMove={handleLauncherMove}
          onPointerUp={handleLauncherUp}
          onPointerCancel={handleLauncherCancel}
          onClick={() => {
            if (suppressClick.current) { suppressClick.current = false; return; } // Issue 39: that "click" was the end of a drag
            setView(view === 'closed' ? 'mini' : 'closed'); // ternary: if closed, open the mini popup; otherwise close it
          }}
        >
          {/* shows the logo when closed, and an X when the chat is open. Changing the key makes React treat it as a
              new element, which replays the small turn-in animation on each swap */}
          <span key={view === 'closed' ? 'open' : 'close'} className={styles.launcherIcon}>
            {view === 'closed' ? <ChatLogo size={44}/> : <XLg size={20} />}
          </span>
        </Button>
      )}
    </>
  );
};

export default ChatWidget;
