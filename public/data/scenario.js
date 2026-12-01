// Rounds of Deal Room: Seoul. "Bank K" and every person in it are fictional.
// Effects move three meters (trust, value, speed) in steps of 10. One choice per round is marked best.
// Regulatory and market facts are cited with dated public sources.

export const SOURCES = {
  bedrock: { label: 'AWS: Claude in-region inference in Seoul (Sep 2026)', url: 'https://aws.amazon.com/blogs/machine-learning/introducing-anthropic-models-on-amazon-bedrock-for-in-region-inference-in-seoul-and-singapore/' },
  sds: { label: 'Samsung SDS Insights: financial AI and network separation (Nov 2026, Korean)', url: 'https://www.samsungsds.com/kr/insights/financial-ai-security-network-separation.html' },
  fss: { label: 'Byline Network: FSS on lifting network separation (Oct 2026, Korean)', url: 'https://byline.network/2026/10/1026-6/' },
  bok: { label: 'Korea Times: Bank of Korea on AI use and productivity (Nov 2026)', url: 'https://www.koreatimes.co.kr/economy/20261117/ai-usage-spreads-rapidly-among-s-korean-workers-but-productivity-gains-remain-limited-report' },
  kmmlu: { label: 'KMMLU: Korean benchmark from original Korean exams (arXiv)', url: 'https://arxiv.org/abs/2402.11548' },
  aiact: { label: 'Cooley: South Korea’s AI Basic Act (Jan 2026)', url: 'https://www.cooley.com/news/insight/2026/2026-01-27-south-koreas-ai-basic-act-overview-and-key-takeaways' },
  sdsPartner: { label: 'Samsung SDS: first Korean Select-tier Claude partner (Sep 2026)', url: 'https://www.samsungsds.com/en/news/1295381_5252.html' },
};

export const STAGES = ['Discovery', 'Eval design', 'Security review', 'Proof of concept', 'Production', 'Final gate'];

export const ROUNDS = [
  {
    stage: 0,
    who: 'Head of Retail Credit, Bank K',
    quote: '“Everyone is talking about AI. I want it everywhere in credit. Where do we start?”',
    situation: 'Your account executive has a first meeting with the business sponsor. You have 45 minutes and no data yet.',
    choices: [
      { text: 'Run a broad ideation workshop and leave with a list of 30 use cases.', fx: { trust: 0, value: 1, speed: -2 },
        why: 'Breadth feels productive but nobody owns a list of 30. Without a baseline there is nothing to prove later.' },
      { text: 'Pick one workflow with an owner and a measured baseline: analysts drafting loan-review memos, about 90 minutes each.', fx: { trust: 1, value: 2, speed: 1 }, best: true,
        why: 'One workload, one owner, one baseline. Everything after this (eval, security review, ROI) has something concrete to attach to.' },
      { text: 'Skip the business and demo Claude Code to IT, because coding is the fastest win.', fx: { trust: 0, value: -1, speed: 1 },
        why: 'A fast demo to the wrong buyer. The sponsor asked about credit; going around them costs you the room.' },
    ],
  },
  {
    stage: 1,
    who: 'Head of Retail Credit',
    quote: '“How will we know it actually works on our agreements?”',
    situation: 'Before any build, you need a definition of success that both the business and risk will accept.',
    choices: [
      { text: 'Run a two-week pilot and survey analysts on whether they like it.', fx: { trust: -1, value: 0, speed: 1 },
        why: 'Satisfaction is not accuracy. A credit committee will not sign off on a feeling.' },
      { text: 'Build a 150-case Korean gold set from real agreements, with a four-part rubric and a 90% pass threshold signed by the sponsor.', fx: { trust: 2, value: 1, speed: -1 }, best: true, sets: { threshold: 90 },
        why: 'A threshold agreed in advance turns the proof of concept into a yes-or-no decision. It costs a week of expert time and saves months of debate.' },
      { text: 'Point to Claude’s scores on public Korean benchmarks such as KMMLU.', fx: { trust: -1, value: -1, speed: 1 }, src: 'kmmlu',
        why: 'Public benchmarks show general Korean ability, built from national exams. They say nothing about this bank’s documents, clauses or tone.' },
    ],
  },
  {
    stage: 2,
    who: 'CISO, Bank K',
    quote: '“Our data cannot leave Korea, and we are under network separation. Convince me.”',
    situation: 'The security review is where most Korean financial deals stall.',
    choices: [
      { text: 'Propose Claude with in-region inference in Seoul through the bank’s own cloud account, identifiers masked before the model call, every call logged.', fx: { trust: 2, value: 0, speed: 1 }, best: true, src: 'bedrock',
        why: 'Since 30 Sep 2026 Claude’s latest models run with in-region inference in AWS Seoul, so requests and data stay in Korea. Masking and logging answer the next two questions before they are asked.' },
      { text: 'Use the SaaS exception to network separation and send full agreements, including personal credit data, to a SaaS tool.', fx: { trust: -3, value: 1, speed: 1 }, src: 'sds',
        why: 'The SaaS exception in force since 20 Apr 2026 excludes unique identifiers and personal credit information. This would fail the review and damage trust.' },
      { text: 'Wait until regulators fully remove network separation.', fx: { trust: 0, value: -1, speed: -3 }, src: 'fss',
        why: 'The FSS said in Oct 2026 it is considering full removal for firms with proven AI security capability. Considering is not a date; the deal goes cold.' },
    ],
  },
  {
    stage: 3,
    who: 'Credit analytics lead',
    quote: '“First eval run: 78%. Two answers invented a guarantor, and scanned HWP attachments came out garbled.”',
    situation: 'The threshold is 90%. The steering committee meets in three weeks.',
    choices: [
      { text: 'Switch to a larger model and rerun.', fx: { trust: 0, value: 0, speed: -1 },
        why: 'A bigger model will not fix garbled input or a prompt that never says what to do when the document is silent.' },
      { text: 'Fix ingestion (HWP to text, OCR quality check), instruct the model to say when the document is silent, add grounding cases, rerun weekly.', fx: { trust: 1, value: 2, speed: 0 }, best: true,
        why: 'Most failures in Korean document work come from ingestion and missing instructions, not model capability. Fixing the cause moves the number.' },
      { text: 'Lower the threshold to 75% to hit the committee date.', fx: { trust: -2, value: 0, speed: 1 },
        why: 'Moving the goalposts after the first run tells risk the threshold was never real.' },
    ],
  },
  {
    stage: 4,
    who: 'Compliance officer',
    quote: '“How does this fit the AI Basic Act and the FSC’s AI guideline?”',
    situation: 'The proof of concept is on track. Now the production design.',
    choices: [
      { text: 'Analysts approve every memo; AI drafts are labelled; logs kept; monthly review of outcome KPIs with the sponsor; champions in each team.', fx: { trust: 2, value: 1, speed: 0 }, best: true, src: 'sds',
        why: 'The FSC’s revised AI guideline (Jun 2026) keeps final decisions and accountability with staff. Measuring outcomes, not logins, addresses the Bank of Korea finding that usage has not yet shown up as productivity.' },
      { text: 'Fully automate memo approval to maximise time saved.', fx: { trust: -3, value: 1, speed: 1 },
        why: 'Removing the human decision conflicts with the FSC guideline and would end the deal at compliance.' },
      { text: 'Launch to all 2,000 credit staff on day one with no enablement.', fx: { trust: 0, value: -1, speed: 1 }, src: 'bok',
        why: 'Korean workers already use AI widely, yet the BOK finds time saved has not become productivity. A big-bang launch without champions repeats that pattern.' },
    ],
  },
];

export const DEBRIEF_NEXT =
  'After the final gate, a real architect plans the second workload and hands documented patterns to system-integrator partners who deliver at scale, as Korean groups increasingly buy through their IT affiliates.';
