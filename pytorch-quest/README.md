# PyTorch Quest

A game-style course for learning PyTorch if you already know Python: 11 modules and 75 small, interactive tasks, from your first tensor to writing attention yourself and the tricks real training runs use.

- **Task types:** lessons, multiple choice, finish the code, put lines in order, predict the output, spot the bug, and match pairs.
- **Explain** on every task opens a deeper walkthrough. Dotted-underlined words and code open a short glossary entry.
- **Game layer:** XP, levels from Scalar to Researcher, combos, day streaks, badges, and a "training loss" curve that falls as you progress.
- **Learners:** progress is saved in the browser, per named learner. Several people can share one device, and nothing is sent to a server.

## Run it

It's a static site with no build step. Serve the folder over HTTP:

```bash
python3 -m http.server 8000   # then open http://localhost:8000/
```

Opening `index.html` directly from disk won't work, because the page has to fetch the curriculum.

## Files

- `index.html`: page and styles
- `app.js`: the platform engine
- `curriculum.md`: the whole course. Swap it for another file in the same format to teach something else; the format is described at the top of the file.
