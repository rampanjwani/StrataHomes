# Strata Homes

The homepage is the interactive American House construction tour. It includes the reversible building sequence, seven interior and porch stops, a model inspector and a simulated enquiry form.

## Local development

Use Node.js and run `npm ci` on a fresh checkout. Start the site with `npm run dev -- --host 127.0.0.1 --port 4387`. Open [the walkthrough](http://127.0.0.1:4387/) or [the house inspector](http://127.0.0.1:4387/audit.html).

Run `npm run build` before `npm test`. See [RUNNING.md](RUNNING.md) for additional verification and asset notes. The local model archive is excluded from the site build.
