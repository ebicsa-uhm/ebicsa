// Server-side chat endpoint. The widget POSTs the conversation here; we ask Gemini and send back the reply
// This file runs ONLY on the server, so GEMINI_API_KEY is never sent to the browser
import { GoogleGenAI } from '@google/genai'
import type { AssistantReply, Message } from '@/components/chat/types'
import { MAX_HISTORY_MESSAGES, MAX_USER_CHARS } from '@/components/chat/limits'
import { extractCourseMentions, getCoursesByCodes, getPathwayCourses } from '@/lib/db/courses'; // Step 1: find codes in the question + load them from the DB (+ Issue 37: the pathway's courses)
import { buildCourseContext, buildCompletedContext, buildPathwayContext, buildCourseCards, buildGraduationContext, findPathway } from '@/lib/chat-course-context'; // course data + completed courses + degree pathway + graduation rules → text for Gemini
import { getMyProfile } from '@/lib/db/profile';                                     // Issue 37: the signed-in student's saved major (a pathway key like 'ba-ics')
import { getMyCompletedCourses } from '@/lib/db/completed-courses';                  // Issue 29: the signed-in student's completed courses
import { getCurrentUserId } from '@/lib/db/current-user'; // Issue 29 helper: the signed-in user's id, or null
import { recordChatMessage } from '@/lib/db/chat-usage'; // Issue 28: rate limit (10 messages/min)


//process.env reads variables from .env. this only works on the server which is why the call is here and not in the widget
const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY })

const MODEL = 'gemini-3.5-flash-lite'; //can replace the model we use here, stay with gemini-3.5-flash-lite for faster replies and cheapest usage for our API
// limits for what we accept from the browser and what we forward to Gemini
const MAX_ASSISTANT_CHARS = 4000;  // longest earlier AI reply we'll accept back from the widget
const MAX_INCOMING_MESSAGES = 100; // more than this isn't a real chat, so reject it

// small helper so every "bad input" answer looks the same
const badRequest = (reason: string) => Response.json({ error: reason }, { status: 400 });

// the only parts of a Message the server needs. Pick<Type, 'a' | 'b'> copies just those fields from Message
type IncomingMessage = Pick<Message, 'role' | 'text'>;

// a "type guard": returns true/false, and the `m is IncomingMessage` return type tells TypeScript
// "if this returned true, treat m as an IncomingMessage from now on"
const isValidMessage = (m: unknown): m is IncomingMessage => { //this return type allows TS to narrow the type for us. the same way that Array.isArray does below
  if (typeof m !== 'object' || m === null) return false;  // same object check as step 1
  if (!('role' in m) || !('text' in m)) return false;     // both keys must exist
  if (typeof m.text !== 'string') return false;           // text must be a string (not a number, array, etc.)

  if (m.role === 'user') {
    // user text can't be only spaces, and can't be over the cap
    return m.text.trim().length > 0 && m.text.length <= MAX_USER_CHARS;
  }
  if (m.role === 'assistant') {
    return m.text.length <= MAX_ASSISTANT_CHARS;
  }
  return false; // any other role ('system', 'admin', 123...) is rejected
};



// the assistant's rules, sent with every chat message/request from the user
const SYS_INSTRUCTIONS = [
  'You are EBICSA, a friendly academic advising assistant for Information and Computer Sciences (ICS) students at the University of Hawaiʻi at Mānoa.',
  'Keep answers short and clear.',
    // the chat bubble shows plain text, so Markdown symbols like ** and * would show up literally
  'Reply in plain text only: no Markdown (no *, **, #, or backticks). For a list, put each item on its own line starting with "- ".',
  // Issue 37 review: say exactly what each block is trusted for, so the rules don't contradict each other on pathway-only questions
  'Course facts come only from two blocks below. COURSE DATA has full details (titles, credits, prerequisites, sections, meeting times, instructors) for courses the student named. STUDENT\'S DEGREE PATHWAY has titles and prerequisites, but no sections, for every course in their pathway. Treat both as correct for the facts they contain.',
  'State sections, meeting times, locations, or instructors only from COURSE DATA. If a course is only in STUDENT\'S DEGREE PATHWAY, do not describe its sections; tell the student they can ask about that course to see this term\'s sections.',
  // replaces "you may use outside knowledge": a missing fact is NAMED, never filled in from memory
  'Never use outside knowledge for course facts. If a fact you need is missing (the course is under NOT IN DATABASE, its prerequisites say NOT IN OUR DATA, or it is in neither block), say exactly which fact you don\'t have, e.g. "I don\'t have the prerequisites for ICS 351", and suggest confirming it with the ICS department.',
  'If a course has no sections listed, say no sections are listed this term. Never invent meeting times.',
  'When listing sections, include the days, times, location, and instructor for each one.',
  // matches what extractCourseMentions does, so Gemini and our lookup agree on what "314" means
  'If the student gives only a course number like "314" and other such similar course numbers, treat it as an ICS course.',
  'If the student asks about a course without naming its code, ask which course code they mean and list out a few possible matches',
  // Issue 37 review: three outcomes instead of yes/no, so "unknown" is never treated as "eligible"
  'To decide whether the student can take a course, compare its prerequisites (from COURSE DATA or STUDENT\'S DEGREE PATHWAY) with STUDENT\'S COMPLETED COURSES and put it in exactly one group: eligible (every prerequisite is met, with a recorded grade that meets any minimum), missing a known prerequisite (name it), or needs confirmation (prerequisites are NOT IN OUR DATA, a needed grade is not recorded, or it requires consent, graduate standing, or seeing the department).',
  '"A or B" in a prerequisite means either one is enough; "A and B" or "A & B" means both are needed; "or concurrent" means it may be taken in the same term. When naming a missing prerequisite, keep its alternatives (say "ICS 311 or ECE 367", not just "ICS 311").',
  'A recorded grade below the minimum (for example a D when "C or better" is required) does not meet that prerequisite.',
  'Only name prerequisites that are written for that course in COURSE DATA or STUDENT\'S DEGREE PATHWAY, never ones you remember from elsewhere. If it says to see the department for additional prerequisites, tell the student to check with the ICS department.', // rocky's review: Gemini claimed ICS 241 for ICS 311, but our catalog doesn't list it
  'If a prerequisite needs a minimum grade (like "C or better") and the student\'s grade for it is "not recorded", say they have taken it but the grade still needs to be confirmed.', // Rocky's review: a ticked box doesn't prove a C or better
  'Never say the student has completed a course that is not in STUDENT\'S COMPLETED COURSES.',
  'If STUDENT\'S COMPLETED COURSES says none are recorded and the student asks about their progress or whether they can take a course, tell them to add their completed courses on their Profile page (account menu at the top right, then Profile).', // the context already says this, but Gemini only passes it on when a rule tells it to
  'If you are not sure about a degree requirement, say so and suggest confirming with an ICS advisor through STAR.',
  // Issue 37 review: statuses come from CODE (the [brackets]), and each kind of group is spelled out so "up to 2" never becomes "2 left"
  'To answer what the student has left, use the [status] shown next to each course in STUDENT\'S DEGREE PATHWAY; never decide a status yourself. List what is not completed, grouped the same way.',
  'Read each requirement group by its title and rule. No rule: every course in it is required. A rule like "X or Y": only those courses are alternatives; the rest of the group is still required. "One course in each pair": one per pair. "Pick N" or "(N)" in the title: at least N. "Up to N": an optional maximum, so never say the student still needs those; say they may take up to N. A group that is only text: repeat it and say you cannot track it from their profile.  When listing what is left, put "up to N" groups last, under the word "Optional", and say the student may take up to N of them.',
  'When suggesting what to take next, only suggest pathway courses marked not completed. List eligible courses first. You may mention needs-confirmation courses separately, saying what must be confirmed. Never suggest a course that is missing a known prerequisite.',
  'If STUDENT\'S DEGREE PATHWAY has a Scope line, call the result progress through the tracked pathway, not progress through the degree.',
  'Never say the student is ready to graduate or has finished their degree, even if nothing is left on the pathway, because the pathway does not cover every requirement. Suggest confirming their degree progress with an ICS advisor through STAR.',
  'If STUDENT\'S DEGREE PATHWAY says it is not set and the student asks about their degree, what they have left, or what to take next, tell them to choose their major on their Profile page (account menu at the top right, then Profile).',
  // Issue 57: the graduation block is for EXPLAINING; we store course codes, not gen-ed credit, so Gemini must not audit it
  'Use GRADUATION REQUIREMENTS to explain campus-wide and college requirements (credits, GPA, Foundations, Diversification, Focus such as WI, ETH, OC and HAP, and HSL) and how many of each are needed. You cannot see which of these the student has met: never say one is met or how many they have left, and point them to STAR for their degree audit.',
  'A "gen ed:" tag on a section in COURSE DATA means that section counts toward that requirement. Tags belong to sections, not whole courses, so name which sections have the tag. If no section of a course in COURSE DATA has the tag, say this term\'s sections do not list it.',
  'If the student asks why the Schedule Builder suggests a gen-ed course (for example one tagged HSL or WI), explain that it fills one of the GRADUATION REQUIREMENTS.',
].join('\n'); // join turns the array into one string with a newline between rules

const MAX_SUGGESTIONS = 3; // at most 3 chips under a reply, so the chat doesn't get cluttered

// a JSON Schema: a description of the exact JSON structure we want back. Gemini is FORCED to follow this reply structure (see response_format below)
const REPLY_SCHEMA = {
  type: 'object', // the reply is one object { ... }
  properties: {   // the fields inside that object
    text: {
      type: 'string', // the chat bubble text
      description: 'The answer shown to the student, in plain text.', // descriptions act like extra instructions for Gemini
    },
    courseCodes: {
      type: 'array', items: { type: 'string' }, // a list of strings, e.g. ["ICS 314", "ICS 211"]
      maxItems: 5,                              // Gemini enforces maxItems (it ignores some other limits, so we re-check in code)
      description: 'Codes like "ICS 314" of courses from COURSE DATA or STUDENT\'S DEGREE PATHWAY that the answer talks about or recommends. Empty list if none.',
    },
    suggestions: {
      type: 'array', items: { type: 'string' },
      maxItems: MAX_SUGGESTIONS,
      description: 'Up to 3 short follow-up questions the STUDENT might ask next, written in the student\'s voice.',
    },
  },
  required: ['text', 'courseCodes', 'suggestions'], // all three must always be present (lists can be empty)
};

// what we expect after parsing Gemini's JSON
type GeminiReply = { text: string; courseCodes: string[]; suggestions: string[] };

// type guard (same idea as isValidMessage): "is this an array where every item is a string?"
const isStringArray = (value: unknown): value is string[] =>
  Array.isArray(value) && value.every((item) => typeof item === 'string');

// returns the checked reply, or null if Gemini sent something unusable. null = "use the fallback message"
const parseGeminiReply = (raw: string | undefined): GeminiReply | null => {
  if (!raw) return null;            // no output at all (undefined or '')

  let data: unknown;                // unknown = "we haven't checked what this stuff is yet"
  try {
    data = JSON.parse(raw);         // JSON text -> JS object. THROWS if the text isn't valid JSON...
  } catch {
    return null;                    // ...so catch it here instead of crashing into the 500 error below
  }

  // the schema should guarantee this structure, but we never fully trust outside data, so check anyway
  if (typeof data !== 'object' || data === null) return null;          // must be an object
  if (!('text' in data) || typeof data.text !== 'string') return null; // must have a string "text"
  if (data.text.trim() === '') return null;                            // and it can't be blank

  // the lists are optional extras: if one is missing or broken, use an empty list instead of failing the whole reply
  const courseCodes = 'courseCodes' in data && isStringArray(data.courseCodes) ? data.courseCodes : []; // cond ? a : b = "if cond then a, else b"
  const suggestions = 'suggestions' in data && isStringArray(data.suggestions) ? data.suggestions : [];

  const cleanSuggestions = suggestions
    .map((s) => s.trim())                                        // remove stray spaces
    .filter((s) => s.length > 0 && s.length <= MAX_USER_CHARS);  // a chip gets SENT as a user message, so it must pass isValidMessage too

  return {
    text: data.text,
    courseCodes,                                                 // shorthand for courseCodes: courseCodes. Step 4 uses these for cards
    suggestions: [...new Set(cleanSuggestions)].slice(0, MAX_SUGGESTIONS), // Set removes duplicates (the widget uses each chip's text as its React key, which must be unique)
  };
};

//next.js calls this function for POST requests to /api/chat
export async function POST(request: Request) {
  try {
    // Issue 28: only signed-in students can chat. Gemini calls cost money, and the rate limit needs to know WHO is asking
    const userId = await getCurrentUserId(); // a number if signed in, null if not
    if (userId === null) {
      return Response.json({ error: 'Please sign in to use the chat' }, { status: 401 }); // 401 = "Unauthorized": log in first
    }

    // Issue 28: rate limit. Checked BEFORE reading the body or calling Gemini, so a spammer doesnt mess w us
    const withinLimit = await recordChatMessage(userId); // TypeScript knows userId is a number here, since the null case returned above
    if (!withinLimit) {
      return Response.json({ error: 'Too many messages. Please wait a minute.' }, { status: 429 }); // 429 = "Too Many Requests"
    }

    // .catch(() => null): if the body isn't valid JSON, use null instead of crashing into the 500 catch below
    const body: unknown = await request.json().catch(() => null);

    // check the shape before touching it: must be an object that has a "history" array
    if (typeof body !== 'object' || body === null || !('history' in body) || !Array.isArray(body.history)) {
      return badRequest('Request must include a history array');
    }
    if (body.history.length === 0 || body.history.length > MAX_INCOMING_MESSAGES) {
      return badRequest('history has too few or too many messages');
    }
    const history: unknown[] = body.history; // unknown[] = "an array, but we haven't checked what's inside yet"

    // .every(fxn) is true only if fxn returns true for EVERY item. Because isValidMessage is a type 'guard',
    // after this check TypeScript knows history is IncomingMessage[]
    if (!history.every(isValidMessage)) {
      return badRequest('Each message needs a role of user or assistant and text within the length limit');
    }

    // .at(-1) gets the last item. ?. means "if it's undefined, stop and give undefined instead of crashing"
    if (history.at(-1)?.role !== 'user') {
      return badRequest('The last message must be from the user');
    }



    // keep only the most recent messages. A negative number in slice counts from the END,
    // so slice(-20) = "the last 20" (or the whole array if there are fewer than 20)
    const recent = history.slice(-MAX_HISTORY_MESSAGES);

    // the cut at the start might end up on an assistant message which will trigger lines above, so start at the first USER message in what's left
    // (this also still skips the "Aloha!" greeting). Above guarantees the last message is from the user,
    // so findIndex always finds one and can never return -1 anymore
    const firstUser = recent.findIndex((m) => m.role === 'user');

    // all of the student's recent messages, NEWEST first, so a follow-up like "when does it meet?" still finds
    // "ICS 311" from the previous question, and if there are more than 5 codes, the newest ones win the cap
    const userText = recent
      .filter((m) => m.role === 'user')   // only the student's messages (not Gemini's replies)
      .map((m) => m.text)                 // just the text
      .reverse()                          // newest first
      .join('\n');                        // one big string for the regex to search

    // Issue 57: the chat's most recent reply, so a follow-up like "any sections?" finds a course the CHAT named (e.g. ICS 313)
    // findLast = like find, but searches from the END; ?.text ?? '' = "no reply yet -> empty text"
    const lastReply = recent.findLast((m) => m.role === 'assistant')?.text ?? '';
    const mentions = extractCourseMentions(userText, lastReply);                    // student's codes first, then full codes from the last reply    
    const courses = await getCoursesByCodes(mentions.map((mention) => mention.code)); // DB rows for the ones we have; .map pulls out just the codes
    const courseContext = buildCourseContext(mentions, courses);                     // course details + "NOT IN DATABASE: MATH 241"
    const completed = await getMyCompletedCourses();                       // [{ courseCode: 'ICS 111', grade, term, source }, ...]
    const completedCodes = completed.map((row) => row.courseCode);         // keep only the codes: ['ICS 111', 'ICS 141']
    const completedContext = buildCompletedContext(completed);             // codes + grades → text for Gemini (completedCodes is still used for the cards below)
    // Issue 37: read the major on EVERY message (no caching), so changing it on the Profile page changes the very next answer
    const profile = await getMyProfile();                                  // { name, major, expectedGrad }; major is a key like 'ba-ics', or null
    const pathway = findPathway(profile.major);                            // the matching DEGREE_PATHWAYS entry, or undefined
    const pathwayCourses = await getPathwayCourses(pathway?.courses ?? []); // ?. + ?? = "no pathway -> empty list", which skips the DB query
    const pathwayContext = buildPathwayContext(pathway, pathwayCourses, completed); // + completed: so each pathway course shows its status
    const graduationContext = buildGraduationContext(pathway);            // Issue 57: gen eds, HSL, credits; B.S. pathways also get the science/math rules

    const steps = recent.slice(firstUser).map((m) => m.role === 'user' ? { type: 'user_input' as const, content: [{ type: 'text' as const, text: m.text }] } 
      : { type: 'model_output' as const, content: [{ type: 'text' as const, text: m.text }] },
    );
    const interaction = await ai.interactions.create({ // the REAL API call
      model: MODEL,
      system_instruction: `${SYS_INSTRUCTIONS}\n\n${completedContext}\n\n${pathwayContext}\n\n${graduationContext}\n\n${courseContext}`, // rules + who this student is + their degree pathway + graduation rules + this question's course data
      input: steps, // the whole conversation, so follow ups related to chat history make sense
      store: false, // we send the whole conversation each time, so Google doesn't need to store it
      response_format: { type: 'text', mime_type: 'application/json', schema: REPLY_SCHEMA }, // "answer as JSON matching REPLY_SCHEMA", not free text that gemini will generate
  });

    const parsed = parseGeminiReply(interaction.output_text); // output_text is now a JSON string, so parse + check it
    if (!parsed) {
      const fallback: AssistantReply = { text: "Sorry, I couldn't quite come up with an answer. Please try rephrasing your question." };
      return Response.json(fallback);
    }

    // course cards (Issue 37 review): look codes up in BOTH the mentioned courses and the pathway courses,
    // so a pathway recommendation on a new msg of "what should I take next?" still gets a card
    const cards = buildCourseCards(parsed.courseCodes, [...courses, ...pathwayCourses], completedCodes); // [...a, ...b] = one array with both lists

    // normal case: send the reply back to the widget as json
    const reply: AssistantReply = {
      text: parsed.text.slice(0, MAX_ASSISTANT_CHARS), // same cap as before, so the student's NEXT message isn't rejected
      suggestions: parsed.suggestions,                 // the widget already turns these into clickable chips
      courses: cards, // ChatMessage only draws cards when this list isn't empty
    };
    return Response.json(reply);
  } catch (error) {
    // anything that failed above (bad key, rate limit, network) goes here
    console.error('Chat route error:', error); // shows in the terminal running npm run dev
    return Response.json({ error: 'Chat failed' }, { status: 500 }); // 500 makes response.ok false, so the widget shows its error bubble
  }
}

