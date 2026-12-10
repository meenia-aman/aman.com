# Design and content migration

## Reference review

The review looked at the public landing pages, navigation, content indexes, and representative writing. Browser checks sampled heading fonts and navigation landmarks at 1,200 px and checked each homepage for horizontal overflow at 390 px. The narrower viewport exposed slight overflow on Brendan Gregg’s homepage. Accessibility observations cover navigation and structure. These interface patterns informed the site's original typography, colors, and layout.

| Reference | Design and information architecture | What informed this site |
| --- | --- | --- |
| [Anthony Fu](https://antfu.me/) | A quiet, text-forward profile with grouped links for projects, maintenance, talks, and writing. The narrow layout keeps the home page readable at small widths. | Separate personal projects from third-party contributions and make the repository context easy to find. |
| [Sindre Sorhus](https://sindresorhus.com/) | Compact navigation and a prominent search interface with an explicit keyboard model. Apps, guides, and open source have their own entry points. | A keyboard-operated search dialog, visible shortcuts, and filterable lists. |
| [Mitchell Hashimoto](https://mitchellh.com/) | Plain biographical prose and a compact set of About, Writing, and Misc links. Project context sits alongside outbound links. | A short home introduction and experience detail on an About page. |
| [Lee Robinson](https://leerob.com/) | Iowan-style serif headings and text lists provide quick access to notes and the longer blog archive. Compact lists fit a narrow viewport. | Keep notes and formal articles independently browsable. |
| [Dan Abramov](https://overreacted.io/) | A dense chronological index pairs recognizable titles with dates and one-line summaries. The writing is the dominant visual element. | Writing rows use a clear title, explanatory summary, and date. |
| [Simon Willison](https://simonwillison.net/) | A high-volume archive with Georgia headings organizes entries, links, notes, and guides around dates, search, and topic tags, with related collections linked directly. | Search across published content and filter the knowledge base by type and topic. |
| [Micah Lerner](https://www.micahlerner.com/) | ET Book typography and a restrained single-column archive treats paper reviews as dated articles with descriptive paper titles. | A dedicated paper-note type with an explicit link to the primary paper. |
| [Julia Evans](https://jvns.ca/) | A personal blog that offers recent, popular, and category-based access. Its skip link and visible headings make navigation easy to discover. | Landmarks, a skip link, and topic filters alongside the chronological index. |
| [Brendan Gregg](https://www.brendangregg.com/) | A documentation hub indexed by tool, performance method, and visual technique. The many persistent links help expert readers and add density on small screens. | Keep technical references cross-linked and keep the top-level menu short. |
| [Dan Luu](https://danluu.com/) | A low-chrome link index led by writing, with little visual competition for the article titles. | Let the document structure, spacing, and links carry long-form pages. |
| [Brittany Chiang](https://brittanychiang.com/) | Strong grouping for experience, projects, and skills, with accessible skip navigation and compact project metadata. | Put responsibilities, dates, and technologies together for each timeline entry. |
| [Josh W. Comeau](https://www.joshwcomeau.com/) | Wotfard typography and clear hierarchy for reading, topic menus, and interactive articles. | Make technical diagrams and examples part of the reader, with plain-text fallbacks. |
| [Jake Archibald](https://jakearchibald.com/) | An approachable text-first blog, dated excerpts, and straightforward pagination. | Put summaries and article navigation ahead of decorative media. |
| [Ankush Choubey](https://www.ankushchoubey.com/) | A compact personal introduction with software and personal writing linked as separate collections. | Lead with technical identity and show the content readers can explore today. |
| [Ben Kuhn](https://www.benkuhn.net/) | A spare essay index organized by subject and depth, with minimal navigation chrome. | Keep reading typography restrained and surface related material on detail pages. |

The site uses Manrope for headings, Inter for interface and reading text, and a system monospace for code and metadata. A muted violet accent ties the interface together. The homepage features a conceptual webhook delivery diagram, the existing portrait, and short project descriptions. The dashboard separates publication status from a project’s public status label.

## Content included

- **In progress.** Webhook Platform, based on Aman’s instruction and the verified public repository. The diagram describes the concept, and the project detail describes the open design questions. [Webhook Platform repository](https://github.com/meenia-aman/webhook-platform)
- **Projects.** LogicLab, ChatSphere, Bookify, and Low-Level Design in Java. Krypto and Polling System and Trend Analysis are archived. The open-source page separates public repositories from verified contribution records. [Legacy portfolio](https://aman-com.vercel.app/) · [GitHub profile](https://github.com/meenia-aman)
- **Engineering Portfolio.** A project page for Aman's previous portfolio, with a homepage preview, the live site, and the repository. [Previous site](https://aman-com.vercel.app/) · [Source](https://github.com/meenia-aman/aman-com)
- **Writing.** Four articles migrated from the local `aman-com/content` directory with their original publication dates and legacy blog redirects. The AWS article uses a documentation-only IP address and a text description in place of the original security group screenshot. The Nginx upstream note derives from Aman’s load-balancing article. [Legacy writing archive](https://aman-com.vercel.app/blog)
- **Background.** VJV IT Solutions, Sportzzbook, AviSoft, GCET Jammu, and Shiksha Niketan. The LinkedIn index corroborates the employer and college names. LeetCode corroborates a focus on data structures and algorithms. [LinkedIn profile](https://www.linkedin.com/in/aman-meenia-b32a00206/) · [LeetCode profile](https://leetcode.com/u/AmanMeenia0001/)
- **Public links.** GitHub, LinkedIn, X, LeetCode, and the public email from the legacy portfolio. The directly fetched X page exposed no readable posts, so the migration used the user’s description and the GitHub repository to describe the webhook project. [X profile](https://x.com/meenia_aman) · [GitHub profile](https://github.com/meenia-aman)

## Review before public launch

| Item | What needs confirmation |
| --- | --- |
| VJV IT Solutions | The old site lists January 2024 to “Present.” Confirm the current status and end date. The new site displays the start date. |
| AviSoft | The portfolio uses March–June 2024 based on Aman’s recollection of a four-month internship in his eighth semester. The legacy site lists July 2024 as the end date and the older indexed résumé lists August 2024. |
| Sportzzbook | The indexed résumé says “Present.” The newer local record ends in January 2025 and is used for the seed. |
| Concurrent roles | The legacy VJV dates overlap with the AviSoft and Sportzzbook internships. Confirm the exact dates and arrangements if they should be explained publicly. |
| Résumé and earlier tutorials | The indexed résumé has legacy profile URLs and date conflicts. The Resume page serves the same PDF as the previous site pending an updated résumé. Review the 2024 AWS and Nginx commands against your current deployment workflow before promoting those articles. |
| Legacy project links | The LogicLab custom domain did not respond during review. The old ChatSphere, Krypto, and polling source URLs returned 404. The seed keeps responsive project pages, the verified repositories, and the available demos. |
| Achievements and research | Profile counts and rankings change. Paper notes and contribution records can be added from the dashboard once their sources are confirmed. |

[Legacy portfolio](https://aman-com.vercel.app/) · [Older indexed résumé](https://aman-com.vercel.app/Aman-Meenia-Resume.pdf#page=1)

## Blog reader and Work

The current reader uses a lead illustration, serif headline, date and reading time, and a single reading column. The Work page surfaces roles, dates, responsibilities, and technologies from a dedicated database table. [Reference article](https://ramx.in/blog/fafo-learning) · [Reference Work page](https://ramx.in/work)
