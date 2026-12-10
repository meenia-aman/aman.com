import type { EntryInput, Profile } from "../lib/content-model";
import articles from "./legacy-articles.json";

export const youtubeChannel = { label: "YouTube", url: "https://www.youtube.com/@AmanMeenia" };
export const youtubeBio = "I make YouTube videos about data structures and algorithms, system design, low-level design, and the projects I’m building.";

export const initialProfile: Profile = {
  name: "Aman Meenia",
  role: "Software Developer",
  intro: "I build full-stack applications and explore how backend systems work. This is where I share my projects, technical writing, and engineering notes.",
  location: "Jammu, India",
  portrait: "/aman-meenia.jpg",
  bio: [
    "- Build production React applications and integrate payment and authentication APIs.",
    "- Work on backends with Node.js and FastAPI across other projects.",
    "- Currently building a [webhook delivery platform](/projects/webhook-platform).",
    `- ${youtubeBio}`,
  ].join("\n"),
  interests: ["Backend engineering", "System design", "Web development", "Algorithms", "Developer tooling"],
  links: [
    { label: "GitHub", url: "https://github.com/meenia-aman" },
    { label: "LinkedIn", url: "https://www.linkedin.com/in/aman-meenia-b32a00206/" },
    { label: "Email", url: "mailto:amanmeenia09876@gmail.com" },
    youtubeChannel,
    { label: "LeetCode", url: "https://leetcode.com/u/AmanMeenia0001/" },
    { label: "X", url: "https://x.com/meenia_aman" },
  ],
};

const defaults = {
  articleCategory: "", technologies: [], takeaways: [], coverMediaId: null,
  body: "", status: "published", visual: "none", label: "", period: "",
  contentDate: null, tags: [], links: [], featured: false, sortOrder: 100,
} satisfies Partial<EntryInput>;

function content(entry: Pick<EntryInput, "kind" | "slug" | "title" | "summary"> & Partial<EntryInput>): EntryInput {
  return { ...defaults, ...entry };
}

export const previousPortfolio = {
  summary: "My previous developer portfolio, with selected projects, work experience, and technical articles.",
  body: "I built this portfolio to share my work experience, projects such as LogicLab and ChatSphere, and articles on topics like Nginx and AWS. The site uses Next.js and TypeScript, with articles written in MDX.\n\n[![Homepage of my previous developer portfolio](/previous-portfolio.webp)](https://aman-com.vercel.app/)",
  visual: "terminal",
  label: "Previous portfolio",
  tags: ["Next.js", "TypeScript", "Tailwind CSS", "MDX"],
  links: [
    { label: "Visit previous portfolio", url: "https://aman-com.vercel.app/" },
    { label: "View source on GitHub", url: "https://github.com/meenia-aman/aman-com" },
  ],
} satisfies Pick<EntryInput, "summary" | "body" | "visual" | "label" | "tags" | "links">;

export const initialEntries: EntryInput[] = [
  content({
    kind: "project", slug: "webhook-platform", title: "Webhook Platform",
    summary: "A backend platform for routing events and delivering webhooks reliably.",
    body: "I’m building a platform for accepting events and delivering them to subscribed endpoints. The project is an exploration of event routing and delivery reliability.\n\n## Design questions\n\n- How should the platform separate event intake from delivery attempts?\n- How should it retry transient failures?\n- What should an operator see when an endpoint can’t receive an event?\n\nFollow the repository for the current implementation.",
    visual: "webhook", label: "In development", tags: ["Python", "FastAPI", "PostgreSQL"], featured: true, sortOrder: 0,
    links: [{ label: "Source", url: "https://github.com/meenia-aman/webhook-platform" }],
  }),
  content({
    kind: "project", slug: "video-analyzer", title: "Video Analyzer",
    summary: "A local video coach that gives timestamped feedback on technical interviews, tutorials, and YouTube explainers.",
    body: `## Make the next take clearer.

Video Analyzer helps me see what I said, how I said it, and what to try in the next take. Each review turns moments worth replaying into concrete changes I can practice.

[See an example review](#heading-example-review) · [How it works](#heading-from-recording-to-review) · [Build plan](#heading-build-plan)

## Example review

**Database indexing tutorial · 00:18–00:32**

> “We’ll add an index on the orders table. It makes the query faster.”

**The fix arrives before the problem.**

A beginner can hear the solution without knowing which query is slow or why. Show the query that filters orders by customer before you introduce the index.

### Try in the next take

> “When I filter orders by customer, this query scans the whole table. Indexing \`customer_id\` gives the database a way to look up that customer’s orders directly.”

## What one review covers

Watching a whole recording again can leave me with a vague feeling that it dragged. I want three changes I can act on, each with a timestamp, a reason it matters to the viewer, and a concrete edit or rehearsal prompt.

### Communication

Find where I use jargon too early, skip a step, rush a section, or lean on filler words. Use pace and pauses to identify moments worth replaying.

### Video content

Check whether the opening says what the viewer will learn, the example earns its place, and the ending delivers on the opening. Suggest where to cut a tangent or show the example sooner.

### Practice

Rewrite the weakest section, record just that part again, and compare the new take against the original issue.

The first review mode is a solo coding walkthrough. Suspected technical errors appear as claims for me to verify.

## From recording to review

Voca runs transcription and speaker tagging locally and uses timestamps to show who spoke when. That inspired me to use the recording itself as evidence for coaching. [Voca case study](https://ramx.in/projects/voca)

1. **Start from the terminal.** I pass the path to a local video from the terminal. A local worker reads the recording directly from disk and processes it for review.
2. **Build a transcript with timestamps.** BetterWispr’s Parakeet adapter transcribes the recording locally, with FFmpeg available to normalize the audio. SQLite stores the transcript and timestamps so feedback and playback share the same timeline.
3. **Review against a rubric.** Python calculates pace, pauses, and other delivery metrics where the transcript timing supports them. A local Qwen model running through \`llama-server\` reviews the explanation and returns structured feedback. Each finding needs a source segment so I can replay it and judge the suggestion myself.
4. **Review in the browser.** The React interface shows the timestamped feedback and opens the related moments in the recording. I use the suggestions to revise a section, then compare the next take against the original issue.

## Build plan

1. Start with one solo coding walkthrough from the terminal and save a timestamped transcript alongside the original video.
2. Verify that the three highest-priority findings each open the right moment, explain what may confuse the viewer, and suggest a specific change.
3. Review a revised section against the original finding, then add criteria tailored to system design explanations, behavioral interviews, and tutorials.`,
    visual: "messages", tags: ["Python", "FastAPI", "React", "SQLite"], featured: true, sortOrder: 5,
  }),
  content({
    kind: "project", slug: "logiclab", title: "LogicLab",
    summary: "A full-stack platform for practicing data structures and algorithms with browser-based code execution.",
    body: [
      "- Built a Next.js and TypeScript platform for solving DSA problems, reviewing submissions, and tracking progress by difficulty.",
      "- Used Judge0 for code execution and integrated NextAuth for sign-in.",
      "- Containerized the application with Docker and deployed it to AWS behind Nginx.",
    ].join("\n"),
    visual: "code", tags: ["Next.js", "TypeScript", "Judge0", "MongoDB", "Redis", "NextAuth", "Docker", "AWS", "Nginx"], featured: true, sortOrder: 10,
    links: [{ label: "Source", url: "https://github.com/meenia-aman/logiclab" }, { label: "Demo", url: "https://youtu.be/jajtNAR9hoY" }],
  }),
  content({
    kind: "project", slug: "chatsphere", title: "ChatSphere",
    summary: "A real-time chat application with WebSocket messaging and PostgreSQL-backed conversations.",
    body: [
      "- Built a chat application that sends and receives messages over WebSockets.",
      "- Integrated NextAuth for sign-in and used Prisma to access PostgreSQL.",
      "- Used Redis Pub/Sub to relay messages and shadcn/ui for interface components.",
    ].join("\n"),
    visual: "messages", tags: ["Next.js", "WebSocket", "PostgreSQL", "Prisma", "NextAuth", "Redis", "shadcn/ui"], featured: true, sortOrder: 20,
    links: [{ label: "Website", url: "https://chatsphere-com-g2se.vercel.app" }],
  }),
  content({ kind: "project", slug: "engineering-portfolio", title: "Engineering Portfolio", ...previousPortfolio, sortOrder: 30 }),
  content({
    kind: "project", slug: "lld-java", title: "Low-Level Design in Java",
    summary: "A public repository for practicing low-level design and implementing example systems in Java.",
    visual: "layers", tags: ["Java", "System design"], sortOrder: 40,
    links: [{ label: "Source", url: "https://github.com/meenia-aman/lld-java" }],
  }),
  content({
    kind: "project", slug: "krypto", title: "Krypto", status: "archived",
    summary: "A responsive frontend for a cryptocurrency platform.",
    tags: ["React", "TypeScript", "Tailwind CSS"], sortOrder: 50,
    links: [{ label: "Website", url: "https://krypto-neon.vercel.app/" }],
  }),
  content({
    kind: "project", slug: "bookify", title: "Bookify",
    summary: "A full-stack online bookstore for browsing and purchasing books.",
    body: [
      "- Built a bookstore where users can browse, purchase, and manage books.",
      "- Used JWT authentication and React Context to manage application state.",
      "- Integrated Razorpay for checkout.",
    ].join("\n"),
    tags: ["React", "Node.js", "Express", "MongoDB", "JWT", "Razorpay"], sortOrder: 60,
    links: [{ label: "Source", url: "https://github.com/meenia-aman/bookstore" }, { label: "Demo", url: "https://youtu.be/QczbMU5eWbA" }],
  }),
  content({
    kind: "project", slug: "polling-system", title: "Polling System and Trend Analysis", status: "archived",
    summary: "A polling and trend analysis project built with Next.js and PostgreSQL.",
    tags: ["Next.js", "PostgreSQL", "Prisma"], sortOrder: 70,
    links: [{ label: "Demo", url: "https://youtu.be/k8hZVyfyCEg" }],
  }),
  ...articles.map((article) => content({ ...article, kind: "article" })),
  content({
    kind: "note", slug: "nginx-upstreams", title: "Nginx upstreams",
    summary: "A reference for grouping backend servers and forwarding traffic to them with Nginx.",
    body: "An Nginx `upstream` block names a group of backend servers. A matching `proxy_pass` directive forwards requests to that group. This lets a client use a single entry point while Nginx distributes requests across multiple application instances.\n\nFor a runnable Docker example, see [Nginx as a Load Balancer](/writing/nginx-as-a-load-balancer).",
    contentDate: "2024-11-17", tags: ["Nginx", "Infrastructure"], label: "From the archive",
  }),
  content({
    kind: "experience", slug: "vjv-it-solutions", title: "VJV IT Solutions", label: "Software Developer",
    summary: "Worked on event registration and attendee matchmaking, and on a backend for finding healthcare resources.",
    body: [
      "- Built frontend flows for event registration, attendee profiles, and interest-based matchmaking.",
      "- Implemented matching for short networking sessions at in-person events.",
      "- Developed a Node.js, Express, and MongoDB backend for registration and provider search on a post-hospital assistance platform.",
      "- Worked with FastAPI and PostgreSQL and used Alembic for database migrations.",
    ].join("\n"),
    period: "Started Jan 2024", sortOrder: 10,
    tags: ["FastAPI", "Node.js", "Next.js", "React", "TypeScript", "shadcn/ui", "Tailwind CSS", "Redis", "PostgreSQL", "Alembic", "MongoDB", "Express"],
    links: [{ label: "Company", url: "https://vjvtech.com/" }],
  }),
  content({
    kind: "experience", slug: "sportzzbook", title: "Sportzzbook", label: "Software Developer Intern",
    summary: "Built the Sportzzbook website with Next.js, TypeScript, and Tailwind CSS, then worked on feed and chat performance in the React Native app.",
    body: [
      "- Built the Next.js website for a sports community connecting athletes, coaches, and academies, using TypeScript and Tailwind CSS.",
      "- Prioritized rendering the first four feed posts and fetched comments when users opened the comment section.",
      "- Used `FlatList`, `React.memo`, and stable message keys to reduce re-renders when older chat messages loaded.",
      "- Helped replace per-conversation WebSocket connections with a shared connection for chat messages, unread counts, and in-app notifications.",
    ].join("\n"),
    period: "Oct 2024 – Jan 2025", sortOrder: 20, tags: ["Next.js", "TypeScript", "Tailwind CSS", "React Native", "WebSocket"],
    links: [
      { label: "Visit Sportzzbook", url: "https://sportzzbook.com/" },
      { label: "Download on the App Store", url: "https://apps.apple.com/in/app/sportzzbook/id6780379666" },
      { label: "Get it on Google Play", url: "https://play.google.com/store/apps/details?id=com.sportzzbook.app" },
    ],
  }),
  content({
    kind: "experience", slug: "avisoft", title: "AviSoft", label: "Full Stack Developer Intern",
    summary: "Migrated a client site from AngularJS to Next.js and built responsive components with DaisyUI.",
    body: [
      "I completed this four-month internship during the eighth semester of my B.Tech.",
      "",
      "- Migrated a client website from AngularJS to Next.js.",
      "- Built responsive UI components with DaisyUI.",
      "- Implemented server-side rendering for the migrated site to improve loading and search visibility.",
    ].join("\n"),
    period: "Mar 2024 – Jun 2024", sortOrder: 30, tags: ["Next.js", "AngularJS", "DaisyUI"],
    links: [{ label: "Company", url: "https://avisoft.io/" }],
  }),
  content({
    kind: "education", slug: "gcet-jammu", title: "Government College of Engineering and Technology Jammu",
    label: "B.Tech in Computer Science", summary: "Graduated with a CGPA of 8.5/10.",
    period: "Sep 2020 – Jul 2024", sortOrder: 10,
    links: [{ label: "College", url: "https://gcetjammu.org.in/" }],
  }),
  content({
    kind: "education", slug: "shiksha-niketan", title: "Shiksha Niketan Higher Secondary School",
    label: "Higher Secondary Education", summary: "Higher secondary education in Jammu.",
    period: "Apr 2018 – May 2020", sortOrder: 20,
  }),
];
