---
title: Ask PDF
section: Product
---
{{asset screens/workspace-ask}}

- **The panel** is 360 px on the right. Its header holds the chat's name (a menu for switching, renaming and deleting chats), New chat and Close.
- **Page references** are chips ("p. 3") that jump to the page.
- **Proposed pages** arrive as a review card: a thumbnail of each new page, what it was written from, where it goes (a menu), **Read it first**, and **Add page** as the primary action. Nothing is added until the user says so.
- **The composer** sits under one line: the scope (Whole PDF or Selected pages) and the provider. Under the box, one plain sentence says what Send shares and with whom: "Send shares this PDF (31 pages, with unsaved changes) with Anthropic."
- **Setup lives in one place.** Provider, model, key and endpoint are in Settings, Ask PDF. Today there are two provider menus that don't stay in sync. In the panel, the provider is a chip that opens Settings at that section.

{{asset screens/dialog-settings-ai}}

The welcome text stays out of the panel, as the 0.1.0 changelog decided: an empty chat shows only the composer, with "Ask about Field survey.pdf…" as its placeholder.
