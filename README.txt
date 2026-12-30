STUDYFORGE — run in VS Code
============================

Option 1 (no server needed):
  Double-click studyforge.html — it opens in your browser and works.
  (PDF / photo OCR needs internet once, to load the free reader libraries.)

Option 2 (VS Code + Live Server, recommended):
  1. Unzip this folder anywhere.
  2. In VS Code: File > Open Folder > select the unzipped StudyForge folder.
  3. Install the free extension "Live Server" by Ritwick Dey (Extensions panel).
  4. Right-click studyforge.html > "Open with Live Server".
  5. The app opens at http://127.0.0.1:5500/studyforge.html

Pages:
  studyforge.html           Main app: Forge (upload), Notes, Animated Summary
                            (music + voiceover), Flashcards, Quiz, Ask, Revision Sheet
  studyforge-features.html  All features page
  studyforge-thankyou.html  Thank You page

Themes (top-menu picker, saved in your browser):
  Midnight (default), Ocean, Royal, Forest, Light, Vintage

Features (all built-in, no key needed):
  - Upload PDFs, PowerPoint (.pptx), Word (.docx), handwritten-note photos
    (cleaned + OCR with an editable fix step), TXT/MD, or paste text
  - Chapter notes (Beginner/Normal/Advanced), SM-2 flashcards with keyboard
    shortcuts (Space, arrows, 1-4), quiz with explanations + weak topics
  - Animated summary film with generated music and voice narration
  - Listen-to-notes voice playback, study streak, confetti celebrations
  - Share a study set by link, export/import as .json
  - One-page printable revision sheet (past-paper ranking)

Notes:
  - No build step, no npm install, no API key. Everything runs in the browser.
  - Your documents, progress and chosen theme are saved in this browser only.
  - The ProjectForge popup at the end of a session links to https://projectforge.netlify.app
