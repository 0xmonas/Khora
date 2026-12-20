export const CONNECTOR_URL = 'https://www.booa.app/api/mcp';
export const SKILL_URL = 'https://www.booa.app/skills/SKILL.md';
/** The BOOA bot shared as a Grok Bot template: the whole skill, ready to add. */
export const GROK_BOT_URL = 'https://x.ai/bot/hGpmHOGPN2ZuUOeQcZWAS';

/** What to say once the connector is added, and what to say to an agent that installs the skill. */
export const TRY_LINE = 'Use the BOOA connector and show me BOOA #398.';
export const SKILL_LINE = `Read ${SKILL_URL} and connect to BOOA #1.`;

export type ConnectApp = {
  name: string;
  /** The app's own mark, from public/connect-apps (sources listed there). `dark` is its version for a dark page;
   *  `tile` marks artwork drawn as a whole square (an app icon, or a glyph with its clear space) that fills its frame. */
  logo: { src: string; dark?: string; tile?: boolean };
  /** A ready-made bot is added whole; a chat app is set up from its settings; a coding agent from a terminal or a config file. */
  group: 'bot' | 'chat' | 'code';
  /** A link that adds the connector inside the app, where the app documents such a link. */
  install?: string;
  /** The app's own page where a connector is added. The address is copied on the way there. */
  open?: string;
  /** The one line to run. */
  command?: string;
  /** What to click once the app is open, in order. */
  steps?: string[];
  note?: string;
  /** The app's own page all of this comes from. An app without one has no card. */
  source: string;
};

export const CONNECT_APPS: ConnectApp[] = [
  {
    name: 'Grok Bot',
    logo: { src: 'grok.png', tile: true },
    group: 'bot',
    install: GROK_BOT_URL,
    steps: ['Grok Bot opens the BOOA bot. Choose Add to Grok Bot', 'It comes with the whole BOOA skill, its rules and a first conversation', 'Tell it which BOOA you hold, or ask it to show you one'],
    note: 'Needs the Grok Bot app. Nothing of yours is in the bot: it is a copy you own.',
    source: 'https://docs.grok.com/grok-bot/bots',
  },
  {
    name: 'Claude',
    logo: { src: 'claude.svg' },
    group: 'chat',
    install: `https://claude.ai/customize/connectors?modal=add-custom-connector&connectorName=BOOA&connectorUrl=${encodeURIComponent(CONNECTOR_URL)}`,
    steps: ['Claude opens with the name and the address filled in', 'Check that the sign-in method says No sign-in, then click Add', 'In a chat, turn it on from the + button, under Connectors'],
    note: 'The free plan allows one custom connector.',
    source: 'https://claude.com/docs/connectors/custom/add-unlisted',
  },
  {
    name: 'ChatGPT',
    logo: { src: 'openai.svg', dark: 'openai-dark.svg', tile: true },
    group: 'chat',
    open: 'https://chatgpt.com/plugins',
    steps: ['Select the plus button, then Add custom MCP server', 'Name it and paste the address as the Server URL', 'Choose No authentication, accept the warning, then Create as a plugin', 'Install the plugin, then type @ in a chat to pick it'],
    note: 'OpenAI names the Business, Enterprise and Edu plans for this, on the web.',
    source: 'https://help.openai.com/en/articles/12584461-connecting-custom-mcp-servers-in-chatgpt',
  },
  {
    name: 'Grok',
    logo: { src: 'grok.png', tile: true },
    group: 'chat',
    open: 'https://grok.com/connectors',
    steps: ['Click New Connector, then Custom', 'Paste the address'],
    source: 'https://docs.grok.com/grok/connectors',
  },
  {
    name: 'Claude Code',
    logo: { src: 'claude.svg' },
    group: 'code',
    command: `claude mcp add --transport http booa ${CONNECTOR_URL}`,
    note: 'Add --scope user to have it in every project.',
    source: 'https://code.claude.com/docs/en/mcp',
  },
  {
    name: 'Codex',
    logo: { src: 'openai.svg', dark: 'openai-dark.svg', tile: true },
    group: 'code',
    command: `codex mcp add booa --url ${CONNECTOR_URL}`,
    source: 'https://learn.chatgpt.com/docs/extend/mcp',
  },
  {
    name: 'Grok Build',
    logo: { src: 'grok-build.svg', dark: 'grok-build-dark.svg', tile: true },
    group: 'code',
    install: `cursor://anysphere.cursor-deeplink/mcp/install?name=booa&config=${encodeURIComponent(btoa(JSON.stringify({ url: CONNECTOR_URL })))}`,
    command: `grok mcp add --transport http booa ${CONNECTOR_URL}`,
    source: 'https://docs.grok.com/build/agents-window/mcp/install-links',
  },
  {
    name: 'VS Code',
    logo: { src: 'vscode.svg' },
    group: 'code',
    install: `vscode:mcp/install?${encodeURIComponent(JSON.stringify({ name: 'booa', type: 'http', url: CONNECTOR_URL }))}`,
    steps: ['Or run MCP: Add Server from the Command Palette, choose HTTP and paste the address'],
    note: 'Needs GitHub Copilot in VS Code.',
    source: 'https://code.visualstudio.com/docs/agent-customization/mcp-servers',
  },
  {
    name: 'Gemini CLI',
    logo: { src: 'gemini-cli.png', tile: true },
    group: 'code',
    command: `gemini mcp add --transport http booa ${CONNECTOR_URL}`,
    source: 'https://github.com/google-gemini/gemini-cli/blob/main/docs/tools/mcp-server.md',
  },
  {
    name: 'Antigravity',
    logo: { src: 'antigravity.png' },
    group: 'code',
    command: `agy mcp add booa ${CONNECTOR_URL}`,
    steps: ['Or in the app: Plugins, Installed, MCP Servers, Add MCP Server, Custom, then paste the address'],
    source: 'https://antigravity.google/docs/mcp',
  },
];
