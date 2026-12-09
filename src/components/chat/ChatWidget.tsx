// This component will be the *widget* itself, we will implement the real circular launcher, mini popup, then expanded view
'use client';

import { Button, Card, Form, InputGroup, Offcanvas } from "react-bootstrap";
import ChatMessage from "./ChatMessage";
import type { Message } from "./types"; //import type means this is only used for type checking; not importing something like a component or function
import { useEffect, useRef, useState } from "react"; // useRef = handle to a real page element, useEffect = run code after the page updates
import { ArrowRight, ArrowsAngleContract, ArrowsAngleExpand, DashLg, XLg } from "react-bootstrap-icons";
import { getAssistantReply } from "./placeholderReplies";
import { MAX_USER_CHARS } from "./limits";
import { useSession } from "next-auth/react"; // Issue 39: tells the widget whether someone is signed in
import ChatLogo from "./ChatLogo"; // Issue 39: the EBICSA logo (placeholder until the real one is ready)
import styles from "./ChatWidget.module.css"; // Issue 39: panel width + resize handle styles


type ChatView = 'closed' | 'mini' | 'expanded'; // the only 3 views the widget can be in


const sampleMessages: Message[] = [
  { id: 1, role: 'assistant', text:"Aloha! Ask about a course or prerequisite whenever you're ready."},
]; //hmmm this is just an array version that simplifies the process of mapping messages

// makes a unique id for a new message (the current time in ms).
// outside the component so that the impure error doesn't pop up
const makeId = () => Date.now();

// Issue 39: which edge of the screen the chat sits on. Step 5 lets the launcher choose; for now it's always 'right'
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
  // Issue 39: the side the chat is on. "as Side" keeps TypeScript from treating it as only ever 'right' (Step 5 makes it change)
  const side = 'right' as Side;
  // Issue 39: the expanded panel's width in px. Passing the FUNCTION loadPanelWidth (no ()) means React calls it once, on the first render
  const [panelWidth, setPanelWidth] = useState(loadPanelWidth);
  // Issue 39: where a resize drag started. A ref, not state: it changes on every drag but shouldn't redraw anything by itself
  const dragStart = useRef<{ x: number; width: number } | null>(null);


  // points at an invisible div at the very bottom of the conversation, so we can scroll to it
  const bottomRef = useRef<HTMLDivElement>(null);

  // after React draws a new message / typing bubble / chips, or switches views, scroll to the bottom marker
  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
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
    <div className="d-flex flex-wrap gap-2 mt-1 mb-2">
      {lastMessage.suggestions.map((suggestion) => (
        <Button key={suggestion} variant="outline-success" size="sm" className="rounded-pill" onClick={() => sendMessage(suggestion)}>
          {suggestion}
        </Button>
      ))}
    </div>
  );

  //adding up existing messages & "typing..." bubble while waiting for reply, then the little suggestion blobs after
  const conversation = (
    <>
      {messageList}
      {isTyping && <ChatMessage role="assistant" text="EBICSA is typing..."></ChatMessage>}
      {suggestionChips}
      <div ref={bottomRef}/>  {/* invisible marker at the bottom; we scroll this into view */}
    </>
  );


  // this is the input box & send button, stored in a var so both the mini popup and expanded view can use it
  const inputBox = (
    <Form onSubmit ={handleSubmit}>
      <InputGroup> {/* puts the text box and button together into one rounded bar lie the mockup */}
        <Form.Control 
          placeholder="Ask about a course or prerequisite..." 
          aria-label="Message the chat assistant" 
          value={draft} 
          maxLength={MAX_USER_CHARS} // the browser itself stops typing/pasting past this many characters
          onChange={(event) => setDraft(event.target.value)} // onChange={. . .} means that on every keystroke, draft is updated to what's in the box. event.target is the input element, and .value is its current text
        />
        <Button type="submit" variant="success" aria-label="Send message" disabled={draft.trim() === '' || isTyping}> {/* the disabled={} greys out button when box is empty AND when assistant is typing a response*/}
          <ArrowRight/>
        </Button>
      </InputGroup>
      {/* only show the counter once they're 80% of the way to the limit, so it doesn't clutter normal use */}
      {draft.length > MAX_USER_CHARS * 0.8 && (
        <Form.Text className={draft.length >= MAX_USER_CHARS ? 'text-danger' : 'text-muted'}>
          {draft.length}/{MAX_USER_CHARS} characters
        </Form.Text>
      )}

    </Form>
  );

  // Issue 39: signed-out visitors can't use the chat (/api/chat answers 401), so render nothing at all.
  // This MUST come after every useState/useEffect above: React needs the same hooks to run in the
  // same order on every render, so returning early ABOVE them would crash the widget once the student signs in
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
    dragStart.current = { x: event.clientX, width: panelWidth }; // clientX = pointer's distance from the window's left edge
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
    if (event.key === wider) commitWidth(panelWidth + RESIZE_STEP);
    else if (event.key === narrower) commitWidth(panelWidth - RESIZE_STEP);
    else if (event.key === 'Home') resetWidth();
    else return;            // any other key (Tab, letters...): leave it alone
    event.preventDefault(); // stop the arrow keys from also scrolling the page
  };

  if (status !== 'authenticated') return null;

  // The <> </> (a Fragment) groups the popup, panel, and launcher together, because a component
  // can only return one thing. Unlike a <div>, it adds nothing extra to the page's HTML/CSS styles
  return (
    <>
      {/*--- Mini Popup HERE ---*/}
      {view === 'mini' && ( // && means: only render the Card if view is 'mini'; otherwise render nothing
        // position-fixed = stays in place while scrolling, shadow = drop shadow
        // right/bottom are inline styles (not Bootstrap's bottom-0 end-0) so the card sits ABOVE the round launcher
        // zIndex 1050 keeps it on top of the page content
        <Card className="position-fixed shadow" style={{ width: '22rem', right: '1rem', bottom: '5.5rem', zIndex: 1050 }}>
          {/* bg-success = Bootstrap green
              d-flex justify-content-between = title on the left, buttons pushed to the right
              align-items-center = vertically centers them */}
          <Card.Header className="bg-success text-white d-flex justify-content-between align-items-center">
            {/* Issue 39: logo to the left of the title; d-flex + gap-2 puts them side by side with a small space */}
            <div className="d-flex align-items-center gap-2">
              <ChatLogo size={32}/>
              <div>
                <div className="fw-bold">Ask EBICSA</div>
                <small>your ICS advising assistant</small>
              </div>
            </div>
            {/* gap-1 = small space between the two header buttons */}
            <div className="d-flex gap-1">
              {/* variant="outline-light" = white outlined button
                  aria-label = text a screen reader says, since the button only has an icon
                  onClick uses () => so setView runs WHEN clicked; onClick={setView('expanded')} would run immediately and loop forever */}
              <Button variant="outline-light" size="sm" aria-label="Expand chat" onClick={() => setView('expanded')}>
                <ArrowsAngleExpand/>
              </Button>
              <Button variant="outline-light" size="sm" aria-label="Minimize chat" onClick={() => setView('closed')}>
                <DashLg/>
              </Button>
            </div>
          </Card.Header>
          {/* maxHeight caps the message area; overflowY: 'auto' adds a scrollbar instead of the card growing off screen lol */}
          <Card.Body style={{ maxHeight: '20rem', overflowY: 'auto' }}>
            {conversation}
          </Card.Body>
          <Card.Footer className="bg-white">{inputBox}</Card.Footer>
        </Card>
      )}

      {/*--- Expanded Panel HERE ---*/}
      <Offcanvas
        show={view === 'expanded'}
        onHide={() => setView('closed')}
        placement={side === 'right' ? 'end' : 'start'} // Issue 39: 'end' = slides in from the right, 'start' = from the left
        className={styles.panel}
        // Issue 39: Bootstrap reads the panel width from this CSS variable. "as React.CSSProperties" because
        // TypeScript's style type doesn't list custom --variables
        style={{ '--bs-offcanvas-width': `${panelWidth}px` } as React.CSSProperties}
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
          aria-valuenow={panelWidth}
          aria-valuemin={MIN_PANEL_WIDTH}
          tabIndex={0}                    // Tab can focus it, so arrow keys can resize without a mouse
          className={`${styles.resizeHandle} ${side === 'right' ? styles.handleOnLeft : styles.handleOnRight}`}
          onPointerDown={handleResizeStart}
          onPointerMove={handleResizeMove}
          onPointerUp={handleResizeEnd}
          onPointerCancel={handleResizeEnd} // e.g. the phone takes over the touch: still end the drag cleanly
          onDoubleClick={resetWidth}
          onKeyDown={handleResizeKey}
        />
        <Offcanvas.Header className="bg-success text-white d-flex justify-content-between align-items-center">
          <div className="d-flex align-items-center gap-2">
            <ChatLogo size={36}/>
            <div>
              <Offcanvas.Title className="fw-bold">Ask EBICSA</Offcanvas.Title>
              <small>your ICS advising assistant</small>
            </div>
          </div>
          <div className="d-flex gap-1">
            <Button variant="outline-light" size="sm" aria-label="Shrink chat" onClick={() => { setMiniAfterClose(true); setView('closed'); }}>
              <ArrowsAngleContract/>
            </Button>
            <Button variant="outline-light" size="sm" aria-label="Minimize chat" onClick={() => setView('closed')}>
              <DashLg/>
            </Button>
          </div>
        </Offcanvas.Header>
        {/* d-flex flex-column stacks messages and input vertically */}
        <Offcanvas.Body className="d-flex flex-column">
          <div className="flex-grow-1 overflow-auto">{conversation}</div>
          <div className="pt-3 border-top">{inputBox}</div>
        </Offcanvas.Body>
      </Offcanvas>

      {/*--- Round Launcher Button HERE ---*/}
      {view !== 'expanded' && (
        <Button
          variant="success" // solid Bootstrap green button
          className="position-fixed bottom-0 end-0 m-3 rounded-circle shadow d-flex align-items-center justify-content-center" // pinned bottom-right, m-3 = space from the edges, rounded-circle = round, d-flex + align/justify center = icon centered
          style={{width: '3.5rem', height: '3.5rem', zIndex: 1060}} // equal width/height makes a perfect circle; zIndex 1060 keeps it above the dimmed backdrop of the expanded panel
          aria-label={view === 'closed' ? 'Open chat assistant' : 'Close chat assistant'} // screen reader label changes depending on the view
          onClick={() => setView(view === 'closed' ? 'mini' : 'closed')} // ternary: if closed, open the mini popup; otherwise close it
        >
          {/* shows the chat icon when closed, and an X when the chat is open */}
          {view === 'closed' ? <ChatLogo size={30}/> : <XLg size={20} />}
        </Button>
      )}
    </>
  );
};

export default ChatWidget;
