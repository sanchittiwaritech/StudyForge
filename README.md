# StudyForge

StudyForge is a browser-based study workspace that turns uploaded or pasted material into notes, flashcards, quizzes, animated summaries, and revision sheets.

## Run locally

From the project folder, start a local server:

```sh
python3 -m http.server 8000
```

Open [StudyForge](http://localhost:8000/studyforge.html) in your browser. The [features page](studyforge-features.html) provides an overview of the available tools.

There is no build step or API key. The main page can also be opened directly from the folder. PDF and image text recognition load reader libraries from a CDN and require an internet connection.

## Features

- Import PDF, PowerPoint, Word, text, and handwritten-note images, or paste text.
- Create chapter notes, flashcards, quizzes, animated summaries, and printable revision sheets.
- Review flashcards with keyboard shortcuts and track study progress.
- Export or import study sets as JSON and share a study set by link.
- Choose a theme and use browser voice playback for notes.

## Project files

- `studyforge.html` is the main application.
- `studyforge-features.html` and `studyforge-thankyou.html` are supporting pages.
- `studyforge.css` contains the styles.
- `studyforge.js`, `studyforge-liquid.js`, and `studyforge-fx.js` provide application behavior and visual effects.
- `studyforge.webmanifest` and `icons/` contain web app metadata and icons.

Study documents, progress, and theme preferences are stored in the browser.
