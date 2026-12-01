// message types for the chat widget

// one course shown as a visual card in the chat. Every field is copied from our Course table (prisma/schema.prisma)
export type Course = {
  code: string;              // e.g. 'ICS 314'
  title: string;             // e.g. 'Software Engineering I'
  credits: string;           // string, not number: the DB allows ranges like '1-3'
  prereqText: string | null; // e.g. 'ICS 211 (C or better)'; null = no prerequisites listed
  status: string;            // 'Core' | 'Undergraduate' | 'Graduate' | 'Noncredit'
  taken: boolean;            // true = it's in the student's CompletedCourse rows (Issue 28)
};

export type Message = {
  id: number;
  role: 'user' | 'assistant';
  text: string;
  courses?: Course[]; // ? makes the field optional, aka Course[] | undefined
  suggestions?: string[];
};

// what the assistant sends back. Everything in a Message except id and role, which the widget adds itself.
export type AssistantReply = {
  text: string;
  courses?: Course[]; // ? makes the field optional, aka Course[] | undefined
  suggestions?: string[];
};
