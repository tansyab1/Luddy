# Material for the Chrome Web Store

> **Draft. It needs the project owner's and legal review before anybody submits it.** Nothing was submitted. Texts for the first release: side panel only, without Gemini and without a search service. If the build changes, these texts must change with it.

## Name and short description

They come from the package (`public/_locales/en/messages.json`):

- Luddy
- Understand public LinkedIn posts and draft your own replies, with the AI you choose.

## Single purpose

Luddy helps users understand and respond to public LinkedIn conversations.

## Long description

Luddy is a side panel for people who want to answer LinkedIn posts thoughtfully.

Select the text of a post and choose "Use selection in Luddy", or paste it. Luddy can then

- suggest three comments or replies that you edit and post yourself,
- sum up the post and list what it claims.

You choose the AI: OpenAI or Anthropic with your own key, a server of your own, or a model on your computer through Ollama. Your provider may charge you.

Luddy never posts, sends or clicks for you. It has no server, and its makers receive no data. AI makes mistakes, so read every draft before you use it.

Know the risk: Luddy is not approved by or connected to LinkedIn. LinkedIn's rules restrict extensions, and using one can lead to limits on your account. For people aged 18 or older.

[OWNER: check whether research with the web search of OpenAI or Anthropic should be described. It is in the build, and it can cost the user money. The source for fact checks is an open decision]

## Permissions

The reason for each entry of the manifest. The build test compares this list with the manifest.

| Permission | Reason |
|---|---|
| `storage` | Keeps posts, drafts and results in memory until Chrome closes (`chrome.storage.session`). Settings and encrypted keys are in the extension's own database |
| `sidePanel` | The side panel is where Luddy works |
| `contextMenus` | One entry, "Use selection in Luddy", for selected text on LinkedIn only |
| `scripting` | Shows Luddy beside a post in in-page mode, after the user has chosen it and allowed the site. **The first release has no in-page mode and does not use this permission.** See the open question below |
| `https://*/*` | Optional, never asked for as a whole. Luddy asks for one address at a time: that of the AI provider which the user sets up. The pattern is wide because users can enter the address of their own server |
| `http://localhost/*` | Optional. Asked for when the user sets up a model on their own computer |
| `http://127.0.0.1/*` | Optional. As `localhost` |

Open question for the owner: the store asks for the narrowest permissions. The specification fixes four permissions for every build (NR-108), so the first release would ask for `scripting` without using it. Proposal: change the specification so that a build without in-page mode leaves it out.

## Remote code

No. All code is in the package. Answers of an AI are shown as text and never run.

## Data that the form asks about

| Question | Draft answer | Why |
|---|---|---|
| Personal communications, website content | Yes | Text of posts and comments that the user selects or pastes is sent to the AI that the user chose |
| Authentication information | Yes | API keys, kept on the device and sent only to their own provider |
| Personally identifiable information | Yes | Names can stand in selected or pasted text |
| Web history, location, health, financial data | No | Luddy does not collect them. A pasted text could still mention them |
| User activity | [OWNER: decide] | Counts by day stay on the device and are sent to nobody |

The three statements at the end of the form (no sale, no unrelated use, no use for credit) match the code as of 2026-12-24. Only the owner can make them.

## Still missing

- [OWNER: address of the published privacy policy]
- [OWNER: contact address and publisher name]
- [OWNER: screenshots. Make them from the made-up pages only, never from a real LinkedIn page]
- [OWNER: category, languages and countries]

Rules of the store: https://developer.chrome.com/docs/webstore/program-policies/policies
