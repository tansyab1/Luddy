# Changelog

The form follows https://keepachangelog.com and the versions follow https://semver.org.

## Unreleased

No version of Luddy has been released. Version 0.1.0 in `package.json` is the one in development.

### Added

- Side panel: three drafts for a comment or a reply from selected or pasted text, with changes such as "shorter", and editing before you copy.
- Research: a summary and the claims of a post, and sources for the claims where the build and the chosen AI offer a search.
- Your own AI: OpenAI, Anthropic, a server that speaks OpenAI's format, or a model on this computer through Ollama. Google Gemini and the search service Tavily are optional parts of a build.
- In-page mode as an optional part of a build. It is not in the first release.
- Voice profile, encrypted on the device.
- Consent before anything is read, and a page to see and delete all stored data.
- A release check that makes no package without the project owner's decisions.

### Security

- Chrome no longer saves text typed into Luddy's fields to restore a tab. Profiles that were used with older test builds may still hold such text: delete those profiles.
- Hidden characters are removed from text before it is shown or sent. Some that scripts need for spelling stay.
