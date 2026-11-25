---
title: Writing
section: Product
---
Name each thing once, and use that name everywhere: the button, its tooltip, the menu, the toast and the help.

| Say | Not |
|---|---|
| Unsaved changes | Edited, Modified |
| Find | Search PDF text, Find in document, Find embedded text |
| Save as… | Save a new PDF, Save arranged pages, Export PDF |
| Export Markdown… | Export (for Markdown) |
| Convert… | Export, when it means a file conversion |
| Help | Help and keyboard shortcuts, CLI guide, Shortcuts |
| Paste lands before page 5 | Insert at 5 |
| Pages only | Pages only view |

## Messages

- **Say what happened and what to do.** "Couldn't save Field survey.pdf" as the title. Then what went wrong, in a sentence, and the way out. The code (`SOURCE_CHANGED`) goes last, in small mono type.
- **Toasts match what happened.** Use a green tick for done, amber for a warning, red for a failure. Today every toast shows a success tick.
- **An action keeps its name.** If the button says Save as, the toast says "Saved". If the button says Paste, the toast says "2 pages pasted".
- **Plurals:** "1 page", "2 pages". Never "1 pages".
- **Ask once, at the right time.** The long warning about bookmarks and signatures shows only when the PDF has them, not on every save.

{{asset screens/dialog-error}}

{{asset screens/dialog-password}}

A wrong password says so, keeps the field, and offers Cancel. Today the same dialog just comes back.

{{asset screens/dialog-unsaved}}
