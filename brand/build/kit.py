"""Manifests for what other generators don't list: the screens, the UI stylesheet, the fonts.
    python kit.py"""
from screens import SCREENS
from ps import ROOT, Manifest

NAMES = {
    "workspace-light": ("Workspace", "Two pages selected (orange cards), two pages copied from Appendix B waiting in the paste slot, one primary action."),
    "workspace-dark": ("Workspace, dark", "The same moment in dark mode: the desk goes near-black, the PDF page stays white, the ink card turns steel."),
    "workspace-drag": ("Dragging pages", "Moving two pages: they fade in place, a stacked card follows the pointer, the slot shows where they land."),
    "workspace-ask": ("Ask PDF", "An answer with page references, then a proposed summary page to review before it is added."),
    "workspace-find": ("Find", "Matches by page, with a count per page, the current match in orange and the rest in blue."),
    "workspace-highlight": ("Highlighting", "The highlight bar: one instruction, five printable colours, Done."),
    "home-light": ("Home", "Recent PDFs with their first page, one primary action, the two conversions, the sample, and the command line."),
    "home-dark": ("Home, dark", "Home in dark mode."),
    "pages-only-light": ("Pages only", "Two pages side by side, one floating bar with page, zoom and layout, and a busy chip while saving."),
    "pages-only-dark": ("Pages only, dark", "Pages only in dark mode."),
    "dialog-unsaved": ("Unsaved changes", "Says what will be lost, offers Save as as the main action."),
    "dialog-password": ("Wrong password", "Names the file, says the password didn't work, keeps Cancel."),
    "dialog-error": ("An error", "A title that names what failed, what happened, what to do next; the code in small type."),
    "dialog-convert": ("Convert a file", "The two directions as cards, the file, and where the new file goes."),
    "dialog-convert-done": ("Converted", "The new file, where it is, and a warning for scanned pages."),
    "dialog-move": ("Move pages", "One number, Start and End shortcuts, and how positions are counted."),
    "dialog-settings-general": ("Settings, general", "Appearance (System by default), how PDFs open, reading layout, default PDF app."),
    "dialog-settings-ai": ("Settings, Ask PDF", "The one place to choose a provider, model and key."),
    "workspace-drop": ("Dropping images", "Dropped images: what will happen, where they go, and that Undo takes them out."),
    "workspace-empty": ("No pages left", "After deleting every page: Undo and Paste, and a toast with Undo."),
    "workspace-narrow": ("The smallest window", "880 x 620: labels fold into icons, nothing wraps."),
}


def main():
    m = Manifest("kit")
    for s in SCREENS:
        n = s["name"]
        title, desc = NAMES[n]
        m.add("screens", f"screens/{n}.png", n, title, desc, ["screen", "light" if "dark" not in n else "dark"])
    m.add("ui-kit", "ui/pagesplice.css", "pagesplice-css", "pagesplice.css", "The interface components the screens are built from, on tokens.css. Plain CSS: lift rules into app.css.", ["css", "ui"])
    for f, name, desc in [("Alexandria[wght].ttf", "Alexandria, variable", "Titles. As in Chartaab."),
                          ("IBMPlexSans[wdth,wght].ttf", "IBM Plex Sans, variable", "The interface. Width and weight axes."),
                          ("IBMPlexSans-Italic[wdth,wght].ttf", "IBM Plex Sans Italic, variable", "Italic for the interface and print."),
                          ("IBMPlexMono-Regular.ttf", "IBM Plex Mono Regular", "Paths, commands, page ranges, code."),
                          ("IBMPlexMono-Medium.ttf", "IBM Plex Mono Medium", ""), ("IBMPlexMono-SemiBold.ttf", "IBM Plex Mono SemiBold", ""),
                          ("IBMPlexMono-Italic.ttf", "IBM Plex Mono Italic", "")]:
        slug = f.split(".")[0].lower().replace("[", "-").replace("]", "").replace(",", "-")
        m.add("fonts", f"fonts-src/{f}", slug, name, desc + " SIL Open Font License.", ["font"])
    m.save()


if __name__ == "__main__":
    main()
