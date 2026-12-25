# Strata Homes

The homepage is the interactive American House construction tour. It includes the reversible building sequence, seven interior and porch stops, a model inspector and a simulated enquiry form.

## Local development

Use Node.js and run `npm ci` on a fresh checkout. Start the site with `npm run dev -- --host 127.0.0.1 --port 4387`. Open [the walkthrough](http://127.0.0.1:4387/), [the house inspector](http://127.0.0.1:4387/audit.html), [the model archive](http://127.0.0.1:4387/library.html) or [the furniture studio](http://127.0.0.1:4387/furniture.html).

Run `npm run build` before `npm test`. See [RUNNING.md](RUNNING.md) for additional verification and asset notes. The library contains seven house pages and 85 furniture models. Keep the source downloads in originals separate from the generated web assets. Review asset terms before publishing the archive.
