# Math board

**The board has moved to https://mathboards.github.io/** and is developed in [MathBoards/mathboards.github.io](https://github.com/MathBoards/mathboards.github.io). This copy stays open, because lessons are stored per address: it offers to carry them over.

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
- `js/labels.js`: automatic letters and side lengths of a shape
- `js/functions.js`: the list under the Functions button
- `js/follow.js`: marks and letters that move with their shape
- `js/erase.js`: the eraser that takes only what it touches
- `js/pointer.js`: the pointer with the fading trace
- `js/typing.js`: typed text and math symbols
- `js/adding.js`: adds PDFs and pictures; `js/files.js` stores them; `js/pictures.js` paints them
- `js/pdfout.js`: saves pages as a PDF
- `js/solid.js`: the geometry of 3D solids, checked by `node tests/solid.mjs`; `js/round.js`: cylinder, cone and sphere, checked by `node tests/round.mjs`; `js/panel.js`: the 3D panel
- `js/axes.js`, `js/axesbox.js`: coordinate axes and typed points
- `js/formula.js`: reads typed formulas; `js/graphs.js`: works out their curves; both checked by `node tests/graphs.mjs`; `js/relations.js`: equations and inequalities with x and y, checked by `node tests/relations.mjs`
- `js/expression.js`: reads typed mathematics into a tree and writes it as TeX
- `js/ranges.js`: how far the axes of a picture in space go so that the whole surface is seen, and the pieces of a surface given by an equation F(x, y, z) = 0.
- `js/higher/`: the Higher math panel. `calculus.py`, `linear.py`, `analysis.py`, `several.py` and `equations.py` find exact answers with SymPy and check them a second way, `worker.js` runs them in a thread of their own, `engine.js` talks to it and turns TeX into outlines, `formulas.js` and `revolve.js` draw on the page; `matrices.js` is the linear algebra part of the panel and `analysis.js` draws sequences, series, ε and δ and the study of a function; `several.js` is the part for several variables, `space.js` draws surfaces, planes and arrows in 3D and `js/levels.js` finds level lines; `equations.js` is the part for differential equations and `js/flows.js` draws directions and solution curves; `js/zoom.js` looks closer at graphs; checked by `node tests/calculus.mjs`, `node tests/linear.mjs`, `node tests/analysis.mjs`, `node tests/several.mjs` and `node tests/equations.mjs`
- `js/vendor/engine/` (Pyodide, MPL-2.0; Python, PSF; SymPy and mpmath, BSD) and `js/vendor/mathjax/` (MathJax, Apache-2.0) are loaded only when Higher math is opened. `library.zip` is SymPy 1.14.0 and mpmath 1.4.1 without their tests, compiled
- `js/instruments.js`, `js/kit.js`: the ruler, protractor and compass, checked by `node tests/instruments.mjs`
- `js/settings.js`: the user's own settings and themes
- `js/words.js`: every word on screen, in Georgian and English
- `js/vendor/`: free libraries, kept here so the app never depends on another site

Lessons and student names never belong in this repository.

## The public site

- `index.html` is the board. Someone who has never used it in this browser is sent to `welcome/`; its button opens `?board`. Everyone else goes straight to the board. The address must not change, because lessons are stored per address. It is written in `site/home.js`; a copy at any other github.io address sends visitors here and offers to bring lessons along (`js/moving.js`).
- `welcome/` is the front page and `guide/` the short guide. Both languages are in the HTML as `lang="en"` and `lang="ka"` pairs, and `site/site.css` shows one of them. `404.html` is shown for a wrong address.
- `site/welcome.js` runs the two demos with the board's own code (`recognise.js`, `draw.js`, `solid.js`).
- `site/shots/` holds pictures of the board with made-up content. Never put real lessons, student names or worksheets in this repository: it is public.
- The heading font is Noto Serif and Noto Serif Georgian (SIL Open Font License, in `site/fonts/`).
