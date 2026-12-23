# Math board

A whiteboard for teaching math with a graphics tablet. It is a plain web page: no server, no accounts, no build step.

- `index.html` and `css/app.css`: the screen
- `js/main.js`: connects the pen, keyboard and buttons to the lesson
- `js/lesson.js`: pages, objects, undo and redo
- `js/store.js`, `js/session.js`: save lessons in the browser
- `js/lessons.js`, `js/backup.js`: the lesson list and backup files
- `js/draw.js`: draws pages and finds what the eraser touches
- `js/recognise.js`: the shape pen's geometry, checked by `node tests/recognise.mjs`
- `js/select.js`, `js/edit.js`: picking, moving, turning and resizing
- `js/marks.js`: where angle and equal-side marks go
- `js/typing.js`: typed text and math symbols
- `js/adding.js`: adds PDFs and pictures; `js/files.js` stores them; `js/pictures.js` paints them
- `js/pdfout.js`: saves pages as a PDF
- `js/solid.js`: the geometry of 3D solids, checked by `node tests/solid.mjs`; `js/round.js`: cylinder, cone and sphere, checked by `node tests/round.mjs`; `js/panel.js`: the 3D panel
- `js/axes.js`, `js/axesbox.js`: coordinate axes and typed points
- `js/formula.js`: reads typed formulas; `js/graphs.js`: works out their curves; both checked by `node tests/graphs.mjs`
- `js/instruments.js`, `js/kit.js`: the ruler, protractor and compass, checked by `node tests/instruments.mjs`
- `js/settings.js`: the user's own settings and themes
- `js/words.js`: every word on screen, in Georgian and English
- `js/vendor/`: free libraries, kept here so the app never depends on another site

Lessons and student names never belong in this repository.
